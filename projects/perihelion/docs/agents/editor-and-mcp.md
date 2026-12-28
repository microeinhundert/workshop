# The editor and its MCP server

`<Engine>` and `<Stage>` are the folders [`AGENTS.md`](../../AGENTS.md) names.

`npm run unreal:editor` opens the stage in the editor with Epic's Unreal MCP plugin serving its tools on `http://127.0.0.1:8111/mcp` (ADR 0037); the first start compiles shaders for minutes, and the server answers about 70 s after a start with warm caches. `npm run unreal:mcp` waits for the server and lists its toolsets.

- **Through the session's MCP server first.** When the session has the `unreal-editor` MCP server attached, use its four tools: `list_toolsets`, `describe_toolsets` (`{"toolset_names": ["<toolset>"]}`) and `describe_tools` (`{"tool_names": ["<toolset>.<tool>"]}`) to find a tool, then `call_tool` to run it, with the toolset and the bare tool name apart (a dotted `tool_name` without `toolset_name` is not found). Otherwise call a tool with `npm run unreal:mcp -- --call <tool> --arguments '<json object>'`, which runs the engine's own client (`mcp_smoke.py live`) and prints what the call answered (each text cut at 500 characters by the client, an image as `image`).
- **The toolsets to start from** (142 in all; some descriptions are in the editor's language):
  - Level and actors: `{"toolset_name": "EditorToolset.LevelToolset", "tool_name": "GetCurrentLevel", "arguments": {}}` answers `/Game/Maps/Stage`; `FindActors` with `{"filter": {"name": "Spot"}}` answers each actor with its `actorPath`.
  - Console: `Engine.ConsoleSubsystem`'s `GetCVarValue` (`{"name": "r.RayTracing"}`) and `RunConsoleCommand` (`{"command": "stat unit"}`); `Engine.LogSubsystem`'s `GetLogEntries` reads the log back.
  - Viewport: `SceneCaptureToolset`'s `CaptureActiveEditorView` with `{"mode": "Lit", "options": {"width": 1280, "height": 720}}` answers a PNG; `options` also takes `screenPercentage` and `visualizationSubMode` (such as a Nanite view).
  - Python: `PythonScriptingTools`'s `read_me` first, then `execute_python` with `{"script": {"language": "Python", "content": "unreal.SystemLibrary.get_engine_version()"}}`, which answers the value of the last expression; `print` goes to `LogPython`.
- **Retry while it starts.** During startup the tools answer "Not run: the Unreal Editor is running a slow task"; wait and call again.
- **Look, measure and try, never keep.** What a tool changes in the editor stays out of the repository: a change meant to last goes into the C++ (ADR 0034).
- **The EULA.** Data sent through the plugin is Licensed Technology under the Unreal Engine EULA; send it nothing that may not become that.
