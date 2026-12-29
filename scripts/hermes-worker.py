"""Single-use Hermes bridge. The parent controls HOME, cwd and the entire environment."""
import json
import os
from pathlib import Path
import sys


def guard(event, args):
    # Defense in depth for the trusted Python distribution. Not an OS sandbox.
    if event == "socket.connect" and args[1] != ("127.0.0.1", 11434):
        raise PermissionError("Local Ollama only")
    if event == "socket.getaddrinfo" and args[0] != "127.0.0.1":
        raise PermissionError("No external lookups")
    if event in ("subprocess.Popen", "os.system", "os.exec", "os.posix_spawn"):
        raise PermissionError("No child processes")
    if event == "open" and isinstance(args[0], (str, bytes)):
        if os.path.basename(os.fsdecode(args[0])) in (".env", "auth.json"):
            raise PermissionError("Personal credentials are unavailable")


def emit(**event):
    print("RUNORGS " + json.dumps(event, ensure_ascii=True), flush=True)


def run():
    sys.addaudithook(guard)
    data = json.load(sys.stdin)
    home = Path(os.environ["HERMES_HOME"])
    home.mkdir(exist_ok=True, mode=0o700)
    (home / "SOUL.md").write_text(data["identity"], encoding="utf-8")
    (home / "config.yaml").write_text(
        "model:\n  ollama_num_ctx: 8192\nagent:\n  environment_probe: false\n",
        encoding="utf-8",
    )
    from run_agent import AIAgent

    # Bound the scheduler to one no-tool turn per result. Never reuse chat history between leads.
    for i, prompt in enumerate(data["prompts"]):
        agent = AIAgent(
            provider="custom", api_mode="chat_completions",
            base_url="http://127.0.0.1:11434/v1", api_key="local-only",
            model=data["model"], max_iterations=1, max_tokens=512,
            enabled_toolsets=[], skip_context_files=True, load_soul_identity=True, skip_memory=True,
            quiet_mode=True, fallback_model={}, save_trajectories=False,
            request_overrides={"temperature": 0},
            session_id=data["session"] + "-" + str(i),
        )
        if agent.tools or agent.valid_tool_names or getattr(agent, "_fallback_chain", []):
            emit(error="tools")
            return
        result = agent.run_conversation(
            user_message=prompt, system_message=data["system"], conversation_history=[],
        )
        if result.get("failed") or result.get("interrupted") or not result.get("completed"):
            emit(error="generation")
            return
        if any(m.get("role") == "tool" or m.get("tool_calls") for m in result["messages"]):
            emit(error="tools")
            return
        emit(index=i, body=result["final_response"])


if __name__ == "__main__":
    os.umask(0o077)
    try:
        run()
    except ImportError:
        emit(error="install")
    except ValueError as exc:
        emit(error="context" if "context window" in str(exc) else "configuration")
    except Exception:
        emit(error="runtime")
