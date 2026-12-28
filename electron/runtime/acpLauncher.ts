// A small launch shim for the pinned Hermes release. The stock ACP factory
// expands ["hermes-acp"] even when the profile's CLI tools are disabled.
// Keep the real ACP server, session store, AIAgent and model transports, but
// supply a constrained factory. No user-controlled data is interpolated here.
export const acpLauncher = String.raw`
import asyncio, json, logging, os, socket, sys
from importlib.metadata import version
from urllib.parse import urlsplit

os.umask(0o077)
logging.disable(logging.CRITICAL)
sys.path.insert(0, sys.argv[1])
cfg = json.loads(sys.stdin.buffer.readline())
frame = cfg.pop("desktopFrame", None)
disposable = cfg.pop("disposableObservation", False) or frame is not None
effort = cfg.get("reasoningEffort")
if effort is not None and (
    cfg["apiMode"] != "codex_responses" or not (
        (cfg["provider"] == "openai" and cfg["endpoint"] == "https://api.openai.com/v1" and cfg["model"] == "gpt-6.3-astra") or
        (cfg["provider"] == "openai-codex" and cfg["endpoint"].rstrip("/") == "https://chatgpt.com/backend-api/codex")
    ) or
    effort not in ("low", "medium", "high", "xhigh", "max")
):
    raise RuntimeError("Unsupported reasoning configuration")
url = urlsplit(cfg["endpoint"])
port = url.port or (443 if url.scheme == "https" else 80)
allowed = {item[4][0] for item in socket.getaddrinfo(url.hostname, port, type=socket.SOCK_STREAM)}

# Defense in depth for accidental auxiliary calls / subprocess creation.
# CPython auditing isn't an OS sandbox for untrusted Python extensions.
def restrict(event, args):
    if event == "socket.getaddrinfo" and args[0] != url.hostname:
        raise PermissionError("Unexpected provider host")
    if event == "socket.connect":
        address = args[1]
        if not isinstance(address, tuple) or address[0] not in allowed or address[1] != port:
            raise PermissionError("Unexpected provider destination")
    if event in {"subprocess.Popen", "os.system", "os.exec", "os.spawn", "os.posix_spawn", "os.fork"}:
        raise PermissionError("Child processes are disabled")

sys.addaudithook(restrict)
if version("agent-client-protocol") != "0.9.0":
    raise RuntimeError("Unexpected ACP SDK")
import acp
from acp_adapter.server import HermesACPAgent
from acp_adapter.session import SessionManager
from run_agent import AIAgent

def scrub(value):
    if isinstance(value, str):
        return value.replace(cfg["apiKey"], "[redacted]")
    if isinstance(value, dict):
        return {key: scrub(item) for key, item in value.items()}
    if isinstance(value, list):
        return [scrub(item) for item in value]
    return value

def failure_reason(detail):
    detail = str(detail).lower()
    for code, hints in [
        ("credentials", ("401", "403", "unauthorized", "authentication", "invalid api key")),
        ("quota", ("429", "rate limit", "quota")),
        ("context", ("context length", "context window", "too many tokens")),
        ("model", ("404", "model not found", "unknown model")),
        ("connectivity", ("timeout", "timed out", "connection")),
    ]:
        if any(hint in detail for hint in hints):
            return code
    return "provider"

class ConversationAgent(AIAgent):
    failure = None
    attached = False

    def _observation_request(self, request):
        # The ordinary ACP image pathway puts the image in history and can
        # materialize files for text models. Attach to a fresh wire payload
        # after Hermes middleware, never to its message objects or logs.
        if frame is None:
            return request
        responses = self.api_mode == "codex_responses" and self.provider == "openai-codex"
        chat = self.api_mode == "chat_completions" and self.provider == "custom"
        if self.attached or not (responses or chat) or request.get("model") != cfg["model"]:
            raise RuntimeError("Unsupported image route or repeat attempt")
        field = "input" if responses else "messages"
        items = request.get(field)
        if not isinstance(items, list) or not items or items[-1].get("role") != "user":
            raise RuntimeError("Missing observation request")
        content = items[-1]["content"]
        kind = "input_text" if responses else "text"
        if isinstance(content, str):
            content = [{"type": kind, "text": content}]
        if not isinstance(content, list) or not content or any(p.get("type") != kind for p in content):
            raise RuntimeError("Unexpected observation content")
        url = "data:image/jpeg;base64," + frame
        part = ({"type": "input_image", "image_url": url} if responses else
                {"type": "image_url", "image_url": {"url": url}})
        user = {**items[-1], "content": [*content, part]}
        body = {**request, field: [*items[:-1], user]}
        if responses:
            body["store"] = False
        self.attached = True
        return body

    def _interruptible_api_call(self, api_kwargs):
        return super()._interruptible_api_call(self._observation_request(api_kwargs))

    def _interruptible_streaming_api_call(self, api_kwargs, *, on_first_delta=None):
        # The pinned Codex stream delegates to _interruptible_api_call.
        if self.api_mode != "codex_responses":
            api_kwargs = self._observation_request(api_kwargs)
        return super()._interruptible_streaming_api_call(api_kwargs, on_first_delta=on_first_delta)

    def _save_session_log(self, *args, **kwargs):
        if not disposable:
            return super()._save_session_log(*args, **kwargs)

    def _dump_api_request_debug(self, *args, **kwargs):
        # Provider failures may include raw prompts and credentials.
        return None

    def _execute_tool_calls(self, *args, **kwargs):
        raise PermissionError("Native tool execution is disabled")

    def run_conversation(self, *args, **kwargs):
        try:
            result = super().run_conversation(*args, **kwargs)
            if result.get("error") or result.get("failed") or result.get("partial"):
                raise RuntimeError(result.get("error") or result.get("final_response"))
            if frame is not None and not self.attached:
                raise RuntimeError("Observation was not sent")
            return scrub(result)
        except Exception as exc:
            # Stock ACP formats exceptions as assistant text, including raw
            # HTTP error bodies. Never send those to the renderer or history.
            self.failure = failure_reason(exc)
            return {}

class WorkerSessions(SessionManager):
    def _make_agent(self, *, session_id, cwd, **saved_settings):
        # Never recover credentials or a model route from a conversation.
        db = self._get_db()
        if db is None:
            raise RuntimeError("Session store unavailable")
        # Use SessionManager as the single persistence path. Only sanitized,
        # successful turns reach its transcript, including on session/load.
        agent = ConversationAgent(
            platform="acp", quiet_mode=True, enabled_toolsets=[], max_iterations=2,
            session_id=session_id, skip_context_files=True, skip_memory=True,
            model=cfg["model"], provider=cfg["provider"], api_mode=cfg["apiMode"],
            base_url=cfg["endpoint"], api_key=cfg["apiKey"],
            reasoning_config={"effort": effort} if effort is not None else None,
            ephemeral_system_prompt=cfg["instructions"])
        if agent.tools or agent.valid_tool_names or agent.enabled_toolsets != [] or agent._fallback_chain:
            raise RuntimeError("Worker policy mismatch")
        if agent.provider != cfg["provider"] or agent.api_mode != cfg["apiMode"]:
            raise RuntimeError("Provider mismatch")
        agent.session_cwd = cwd
        agent._print_fn = lambda *a, **kw: None
        return agent

    def _persist(self, state):
        if disposable:
            return
        db = self._get_db()
        # Upstream treats a failed history read as []. Never rewrite a
        # populated transcript with that fallback during session/load.
        if not state.history and db.get_session(state.session_id):
            raise RuntimeError("Session history unavailable")
        super()._persist(state)
        row = db.get_session(state.session_id)
        if not row or row.get("message_count") != len(state.history):
            raise RuntimeError("Session save failed")
        # Suppress the optional title-generation request to a second model.
        if not db.get_session_title(state.session_id):
            db.set_session_title(state.session_id, "RunOrgs " + state.session_id)

class WorkerServer(HermesACPAgent):
    async def prompt(self, prompt, session_id, **kwargs):
        response = await super().prompt(prompt, session_id, **kwargs)
        state = self.session_manager.get_session(session_id)
        if state and state.agent.failure:
            raise acp.RequestError.internal_error({"reason": state.agent.failure})
        return response

    def _build_model_state(self, state):
        # No model-picker discovery. Route was selected in the daemon.
        return None

# A private one-line handshake precedes the ACP stream. Do not read another
# line until the daemon sees readiness, to avoid buffering the initialize RPC.
print("runorgs-acp-ready", flush=True)
asyncio.run(acp.run_agent(WorkerServer(session_manager=WorkerSessions()), use_unstable_protocol=True))
`
