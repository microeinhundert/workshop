# Remote Control

The game (`npm run unreal:game`) serves Remote Control on `127.0.0.1:30010` (HTTP) and `127.0.0.1:30020` (WebSocket); `curl http://127.0.0.1:30010/remote/info` lists its routes. The Director drives the stage by calling the stage actor's functions (`PerihelionStage`, `/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage`), each with one struct as `Command`; the project's docs ([`apps/docs/`](../../apps/docs/README.md)) hold their guides and their reference, which is generated from the client's schemas, and [`docs/remote-control.md`](../remote-control.md) what the guard lets through, why a request has its form and the recorded requests and answers:

```sh
curl -X PUT http://127.0.0.1:30010/remote/object/call -H 'Content-Type: application/json' \
  --data '{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"GetState","parameters":{}}'
```

Remote Control calls the stage actor's own functions (`GetApi` names the API's version) and reads its state, and answers 403 to anything else, to a property write and to a command with a field it does not take or a number outside its range, naming the field (ADR 0037, `Source/Perihelion/Private/Stage/RemoteControlGuard.h`).

- **Only a run that draws serves it.** Remote Control does not start under `-nullrhi`, so a session can only be recorded by a run that draws. The engine's module returns before it starts a server where the program can never render (`FApp::CanEverRender()`, [the research note](../research/unreal-5.9-on-apple-silicon.md)), so `unreal:test`, `unreal:generate` and a direct `-game -nullrhi` command answer on neither port.
- **Through the client.** `npm run unreal:remote -- <command>` (`-- <command> --help` lists a flag for every field):
  - `get-api` prints the API's version and the stage's own WebSocket messages, `get-state` prints the stage's state as JSON, and `watch` prints it each time the stage pushes it; every command but `get-api` and `info` refuses a stage whose API has another version than the client's, naming both: build the stage again and restart it;
  - `set-view --view crane`, `set-transport --time 16.25` and `next-act` move the View and the transport;
  - `set-show`, `set-fixtures --group rails --dimmer 1 --rotating-gobo 2`, `set-trusses`, `set-lasers`, `set-strobes`, `set-pixel-lines` and `set-screens` program the desk, `set-color-presets` and `remove-color-presets` keep its colour presets, `set-screen-presets` and `remove-screen-presets` its pictures for the LED panels, `set-screen-drawings` and `remove-screen-drawings` its drawings, `set-flashes --soften` softens the flashes and `set-flashes --warned` answers the flash warning, and `release` hands a channel back to playback;
  - `get-property --property Seconds` reads the stage actor's state (`Seconds`, `View`, `ControlSource`, the only reads the guard allows; there is no property write), and `info` lists the routes.

  Code reaches the same through `@microeinhundert/perihelion-remote-control` (`packages/remote-control/`), whose `src/shared/model/stage-object.ts` names the actor (`PerihelionStage`) and its object path and whose `src/shared/api/*-wire.ts` translate its commands and the stage's state to and from the C++ structs' wire form.
  - A change to the guard's ranges (`Source/Perihelion/Private/Stage/CommandRanges.cpp`) or the constants they name changes the client's schemas with it: the client's `tests/files/command-ranges.test.ts` reads the C++ and fails, naming each field, where the two differ.
