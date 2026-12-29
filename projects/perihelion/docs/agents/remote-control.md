# Remote Control

The game (`npm run unreal:game`, a run [that draws](../../AGENTS.md#the-gpu)) serves Remote Control on `127.0.0.1:30010` (HTTP) and `127.0.0.1:30020` (WebSocket). How to drive the stage is in its [docs](../../apps/docs/README.md), and what a change to the API has to keep in [`docs/remote-control.md`](../remote-control.md).

- **From a shell**, `npm run unreal:remote -- <command>` (`-- --help` lists the commands), or a request of your own:

  ```sh
  curl -X PUT http://127.0.0.1:30010/remote/object/call -H 'Content-Type: application/json' \
    --data '{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"GetState","parameters":{}}'
  ```

- **From code**, through `@microeinhundert/perihelion-remote-control` (`packages/remote-control/`).
- **A stage of another version is refused**, naming both: build the stage again and restart it.
- **A change to the guard's ranges** (`Source/Perihelion/Private/Stage/CommandRanges.cpp`) or the constants they name changes the client's schemas with it: the client's `packages/remote-control/tests/files/command-ranges.test.ts` reads the C++ and names each field where the two differ.
- **Only a run that draws serves it.** The engine starts no Remote Control server where the program can never render (`FApp::CanEverRender()`), so `unreal:test`, `unreal:generate` and a `-game -nullrhi` command answer on neither port, and a session is recorded by a run that draws.
