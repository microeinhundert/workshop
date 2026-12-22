# Remote Control and MCP listen on localhost only

- Status: accepted
- Date: 2026-12-20
- Issue: #2341 (spec #2317)

## Context

The show is programmed in the browser: an Effect app in this repository, where Spotify is signed in and tracks are chosen, drives the stage over Unreal's Remote Control API (HTTP on 30010, WebSocket on 30020). Agents work on the editor through Epic's Unreal MCP plugin, a Streamable HTTP server at `/mcp`. Both can call into the engine, and Remote Control can by default call any function of any object.

## Decision

- **Localhost.** Both Remote Control servers start with the editor and the game and bind `127.0.0.1` (the HTTP server through `[HTTPServer.Listeners]`, the WebSocket server through its own setting); the Effect app reaches the stage from the same machine. The MCP server listens on port 8111, the port the repository's MCP configuration names as `http://127.0.0.1:8111/mcp`.
- **An allow-list.** Remote Control calls the stage actor's own nine functions, each named in `Config/DefaultRemoteControl.ini` (`/Script/Perihelion.PerihelionStage`, no subclasses); console commands and remote Python are refused. The plugin also keeps a built-in list of functions any client may call, filled in its settings' constructor with functions of `AActor` and `USceneComponent` such as `K2_DestroyActor` and `K2_SetWorldTransform` (`RemoteControlCommon/Private/RemoteControlSettings.cpp`), which a class-wide entry would let through on the stage too: the runtime module empties it at the engine's start, so the project's list is the only one.
- **A guard in front.** A request preprocessor on Remote Control's router (`RemoteControlGuard`, in the runtime module) passes `/remote/info`, calls of the stage actor's own functions and reads of a property, and answers 403 to every other route, to every property write and to a call whose parameters hold an unknown field, an optional as a bare value, a value of the wrong kind, a number that is not finite or one outside the range its field declares (`CommandRanges`), naming the field. It also unbinds the WebSocket messages that reach objects without the router (`object.call`, `preset.property.modify`, the presets' and actors' subscriptions, the transactions), so the WebSocket's `http` message and batches pass the same guard.
- **A loopback origin.** `bRestrictServerAccess` is on and `AllowedOrigin` is `http://127.0.0.1:5173`, the Director's dev server at Vite's default port until it settles on its own: a browser's request, its CORS preflight included, passes only from that page, and any other website open in the browser is answered 401, so it cannot drive the stage; a request without an origin (curl, the Node client) passes. The engine also sends the value as `Access-Control-Allow-Origin`, which a browser takes only as one exact origin, so the setting names one rather than a pattern. On a server bound to `127.0.0.1` the setting changes nothing else, since a request from `127.0.0.1` passes the address and passphrase checks.
- **One port constant.** The MCP port is defined once in the workspace's command line (`EDITOR_MCP_PORT`), which starts the editor with it and waits for the server on it.

## Considered options

- **Remote Control open to the network**, so a phone or a second machine could drive the stage. Rejected for now: its only guard is a shared passphrase, checked only with `bRestrictServerAccess` and never for a local client, and the show runs on one machine. A later need is a new decision.
- **Calls on any object** (`bAllowAnyRemoteFunctionCall`). Rejected: any page in the browser could then call any engine function on the host.

## Consequences

- The `game` command passes `-RCWebControlEnable`, since a packaged or `-game` run does not start the servers on its own.
- A new remote operation is a public `UFUNCTION(BlueprintCallable)` on the stage actor, a line in the ini's list and a range in `CommandRanges` for each of its numbers; the guard's specs fail until all three agree. Properties are read, never written, through Remote Control, and a read (`PUT /remote/object/property` with `READ_ACCESS`) reaches only the stage actor's own state, the properties it declares read-only, one named at a time (#2405).
- The Director is served on `http://127.0.0.1:5173`; a page on `localhost` or another port is a different origin and is refused, and the Director's issue changes `AllowedOrigin` with its port.
- Measured on the host with `lsof -nP -iTCP -sTCP:LISTEN` (issue #2339): the editor listens on `127.0.0.1` 30010, 30020 and 8111 only; a `-game` run also opens the MCP plugin's default port, `127.0.0.1:8000`, while it starts.
- Every engine run passes `-notraceserver`, since the engine would otherwise start Insights' trace server on every interface (1981, 1989), and `[Zen.AutoLaunch] RemoteNetworkService=None` keeps the derived data cache server on the loopback address (8558). One listener remains that the project cannot close: the trace control port `*:1985`, which the launcher build compiles in (`TRACE_PRIVATE_ALLOW_TCP_CONTROL`) and binds to every interface; a firewall rule is the only guard against it.
- Accepted with what it exposes (#2353): the trace control port takes three commands without any authentication (`SendTo <host>`, `Stop`, `ToggleChannels`, `Runtime/TraceLog/Private/Trace/Control.cpp`), so a machine on the network can have the running engine stream its trace (timings, the events of the channels it turns on, the names of what loads) to a host of its choosing, or stop it; it reaches no object, function, property or file of the stage. A source build without `TRACE_PRIVATE_ALLOW_TCP_CONTROL` would close it; the project runs the launcher build.
- The build tool's accelerator would listen on every interface (`0.0.0.0:1345`) while a build runs, for remote helpers; `unreal:build` passes `-UBADisableRemote`, which keeps that server from starting (the actions still run through the accelerator on the Mac), and a direct build command passes it too.
- Data sent through the MCP plugin is Licensed Technology under the Unreal Engine EULA, which the project's `AGENTS.md` repeats where agents read it.
