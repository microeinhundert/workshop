# Remote Control and MCP listen on localhost only

- Status: accepted
- Date: 2026-12-20
- Issue: #2341 (spec #2317)

## Context

The show is programmed in the browser: an Effect app in this repository, where Spotify is signed in and tracks are chosen, drives the stage over Unreal's Remote Control API (HTTP on 30010, WebSocket on 30020). Agents work on the editor through Epic's Unreal MCP plugin, a Streamable HTTP server at `/mcp`. Both can call into the engine, and Remote Control can by default call any function of any object.

## Decision

- **Localhost.** Both Remote Control servers start with the editor and the game and bind `127.0.0.1` (the HTTP server through `[HTTPServer.Listeners]`, the WebSocket server through its own setting); the Effect app reaches the stage from the same machine. The MCP server listens on port 8111, the port the repository's MCP configuration names as `http://127.0.0.1:8111/mcp`.
- **An allow-list.** Remote Control calls only functions of `APerihelionStage` and its subclasses (`/Script/Perihelion.PerihelionStage`); any other remote function call, console commands and remote Python are refused (`Config/DefaultRemoteControl.ini`). The stage's API is the set of `UFUNCTION`s that actor exposes.
- **One port constant.** The MCP port is defined once in the workspace's command line (`EDITOR_MCP_PORT`), which starts the editor with it and waits for the server on it.

## Considered options

- **Remote Control open to the network**, so a phone or a second machine could drive the stage. Rejected for now: its only guard is a shared passphrase, checked only with `bRestrictServerAccess` and never for a local client, and the show runs on one machine. A later need is a new decision.
- **Calls on any object** (`bAllowAnyRemoteFunctionCall`). Rejected: any page in the browser could then call any engine function on the host.

## Consequences

- The `game` command passes `-RCWebControlEnable`, since a packaged or `-game` run does not start the servers on its own.
- A new remote operation is a public `UFUNCTION(BlueprintCallable)` on the stage actor; the allow-list needs no change. Property reads and writes (`PUT /remote/object/property`) are not function calls and reach any object by its path, `<map package>.<map>:PersistentLevel.<actor>.<component>` (`/Game/Maps/Stage.Stage:PersistentLevel.SpotCentre.LightComponent0`): the Generator's fixed actor names keep those paths stable.
- `AllowedOrigin` keeps the plugin's default until the Effect app has an origin; the app's issue sets it to that origin.
- Measured on the host with `lsof -nP -iTCP -sTCP:LISTEN` (issue #2339): the editor listens on `127.0.0.1` 30010, 30020 and 8111 only; a `-game` run also opens the MCP plugin's default port, `127.0.0.1:8000`, while it starts.
- Every engine run passes `-notraceserver`, since the engine would otherwise start Insights' trace server on every interface (1981, 1989), and `[Zen.AutoLaunch] RemoteNetworkService=None` keeps the derived data cache server on the loopback address (8558). One listener remains that the project cannot close: the trace control port `*:1985`, which the launcher build compiles in (`TRACE_PRIVATE_ALLOW_TCP_CONTROL`) and binds to every interface; a firewall rule is the only guard against it.
- Data sent through the MCP plugin is Licensed Technology under the Unreal Engine EULA, which the project's `AGENTS.md` repeats where agents read it.
