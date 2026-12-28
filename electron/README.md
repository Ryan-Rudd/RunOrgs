# Native runtime

[Project home](../README.md) · [Desktop guide](../docs/README.md) · [Security](../SECURITY.md)

## Where an edit goes

An edit to a spreadsheet cell starts in one window. The main process commits the patch to SQLite, then publishes the change to the other windows. The browser preview has its own storage path.

```mermaid
flowchart TD
  UI["Conversation or computer window"] --> Store["Workspace store"]
  Store -->|Desktop| IPC["Isolated preload · typed requests"]
  IPC --> Main["Main process · validate sender and patch"]
  Main -->|Transaction| DB[("Local SQLite")]
  DB -->|After commit| Sibling["Other open windows"]
  Store -->|Browser preview| Preview[("IndexedDB")]
  Preview -->|BroadcastChannel| Tabs["Other preview tabs"]
```

## Process boundaries

The renderer owns views and business interactions. It calls the typed `window.desktop` surface defined in [bridge.ts](bridge.ts). The preload runs in an isolated, sandboxed context. It forwards named operations and strips event objects before calling renderer listeners. The main process checks the sender's frame and URL, validates edits, writes SQLite transactions and owns all credential handling. The bridge has no shell, general HTTP request, filesystem path, arbitrary IPC or plaintext credential reader.

Packaged windows use `app://runorgs/index.html`. [content.ts](content.ts) serves only files under the built `dist` directory. Development can use the fixed loopback Vite address in the example environment file. Navigation and new windows are blocked. A user can confirm opening a web link in the system browser. Microphone access is limited to audio from the main document.

Organization and computer windows have stable IDs in their URL fragments. One main process owns the database. Renderer edits are batched and sent as Immer patches. The main process checks the previous organization order against the committed state before applying numerical paths. It sends updates to sibling windows after commit. Removing a company or computer closes its associated window. Navigation in a detached window remains local. This is a single-owner application. Concurrent edits to the same field can overwrite one another.

## Local storage and migrations

Find the current database path under Settings → Storage. Unpackaged development builds accept an absolute `RUNORGS_DATA` directory for an isolated profile. Use a different directory for test runs. The desktop profile contains several independent stores.

- `workspace.sqlite` contains workspace data and window state. SQLite can also create `-wal` and `-shm` siblings while the database is open.
- `credentials/` contains individually encrypted blobs when the platform supports secure storage. Their keys depend on the current OS account and application. Workspace exports exclude the blobs.
- Browser preview data lives in the browser's IndexedDB. It does not share the desktop database.

[repository.ts](repository.ts) maps typed workspace records into [SQLite tables](migrations.ts). Organization records have independent child tables. Composite keys constrain child records to their tenant and foreign keys cascade owned deletions. Tables retain list positions and creation/update times. Each row uses JSON for the entity's extensible fields. Examples include file contents, spreadsheet cells, settings and workflow-specific metadata. The in-progress onboarding draft is a single unpublished record. Folder, budget, credential type and computer event views expose subsets of the underlying records. The original usage table remains reserved. The execution service stores reported usage in its separate ledger.

1. Before upgrading, export your workspace. For a full local backup, quit the desktop app, then copy the profile directory with all SQLite sidecars. Protect backups and exports as private business data. The workspace database and exports are unencrypted.
2. Launch the new app. The repository opens SQLite with foreign keys, write-ahead logging, and secure deletion enabled. On first access it compares `PRAGMA user_version` with the migrations in [migrations.ts](migrations.ts), runs pending migrations in order, and commits each version number with its SQL transaction.
3. If migration fails, the current transaction rolls back. A newer schema is refused. Preserve the profile and inspect the startup diagnostic before retrying. To roll back application versions, use a copy of the matching pre-upgrade profile.
4. To develop a migration, preserve the previous schema definitions, append a migration and update both the mapping and [validator](validate.ts). Add a test that opens a database created by the preceding release. Do not manually change the version number to skip a migration.

## Provider connection checks and credentials

A provider test reads the model catalog only. Live Hermes execution separately sends prompts and authorized context to the selected provider. See [service boundaries](../docs/architecture.md). Hosted presets use fixed provider endpoints. The catalog adapters cover [OpenAI](https://platform.openai.com/docs/api-reference/models/list), [Anthropic](https://platform.claude.com/docs/en/api/models/list), [Google Gemini](https://ai.google.dev/api/models), [OpenRouter](https://openrouter.ai/docs/api_reference/models) and [Ollama](https://docs.ollama.com/api/tags). Discovery returns the IDs from the first catalog response. Servers with paginated lists may require manual model entry.

For an OpenAI-compatible server, enter its trusted base URL, including any version prefix. An empty path defaults to `/v1`. For Ollama the default is `http://127.0.0.1:11434`. Custom and Ollama servers require a native confirmation. Review the hostname before continuing, especially if you supplied a key. Non-loopback endpoints require HTTPS. Redirects are refused. API keys travel in request headers. The UI receives sanitized diagnostics and model IDs.

[credentials.ts](credentials.ts) uses Electron safeStorage. When encryption is unavailable or Linux reports an unsafe fallback, new values stay in main-process memory and expire on quit. References remain in the workspace. Re-enter those secrets after restart. Provider references are restricted to their named provider. Vault values can only be displayed in an explicit native confirmation flow, using Touch ID where supported. The renderer receives a boolean result. Protect the OS user session and use full-disk encryption for local business data.

## Verification

From the repository root, use Node 24 with dependencies installed.

```sh
npx vitest run electron --reporter=verbose --silent=false
npm run desktop
node electron/check.mjs
```

The Vitest suite exercises migrations, restarts, cross-company isolation, policy and approval workflows, provider adapters with mock responses, session-only credentials, and a 50,000-message SQLite fixture with timing output. The last command launches Electron twice with a disposable profile and a minimal HTML fixture. It checks the application protocol, sandboxed bridge, live sibling windows, stale route closure and persistence. It needs a graphical session. Run the full application tests separately for visual and end-to-end coverage.
