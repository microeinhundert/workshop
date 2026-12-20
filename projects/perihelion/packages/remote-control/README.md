# @microeinhundert/perihelion-remote-control

The typed client of the Perihelion stage's Remote Control: it moves, cues and reads the running stage (`npm run unreal:game` in [`apps/stage/`](../../apps/stage/README.md)) over HTTP or WebSocket, in the stage plan's metres and axes. The stage's command line (`npm run unreal:remote`) and the browser app use it. It is private.

## Usage

Build `StageRemote` on one of the two connections and call it inside an Effect:

```ts
import { httpRemoteControlLayer, STAGE_ENDPOINT, StageRemote } from '@microeinhundert/perihelion-remote-control';
import { Effect, Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';

const stage = StageRemote.layerNoDeps.pipe(Layer.provide(httpRemoteControlLayer(STAGE_ENDPOINT)), Layer.provide(FetchHttpClient.layer));

const holdTheCrane = Effect.gen(function* () {
  const stageRemote = yield* StageRemote;

  yield* stageRemote.setView({ pitch: 0, view: 'crane', yaw: 0, zoom: 1 });
  yield* stageRemote.setTransport({ isPlaying: false, rate: 1, seconds: 16.25 });

  return yield* stageRemote.state;
});
```

`webSocketRemoteControlLayer(STAGE_ENDPOINT)`, given a `Socket.WebSocketConstructor`, sends the same requests over the WebSocket server, which suits a browser sending a frame of fixtures every tick.

## Reference

| Operation                                    | What it does                                                                                               |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `setTransport({ isPlaying, rate, seconds })` | Moves the Show to a moment of the Score (0 to 90 seconds), held or playing at a rate.                      |
| `setControl({ source })`                     | Gives control of the Show to the Score (`score`) or to Remote Control (`remote`).                          |
| `setShow(parameters)`                        | Sets the Show's parameters for a frame: Act, beat, Cue look, colours, pyro, sparks, wings.                 |
| `setFixtures({ fixtures })`                  | Sets the aim, colour, power, beam length and width of the fixtures it lists, each by its index (0 to 383). |
| `setLasers({ apertures })`                   | Sets the colour and level of the laser apertures it lists, each by its index (0 to 5).                     |
| `setView({ pitch, view, yaw, zoom })`        | Shows the stage from one of the eight Views, turned, tilted and zoomed (1 to 7).                           |
| `cue`                                        | Jumps to the next Act.                                                                                     |
| `state`                                      | Reads the moment, beat, Act, whether it plays, what has control and the View.                              |
| `readProperty` / `writeProperty`             | Reads or writes a property of any object by its object path, such as a light's `Intensity`.                |
| `info`                                       | Lists the routes Remote Control serves.                                                                    |

Positions are `{ alongX, alongY, alongZ }` in metres on the stage plan's axes (across the stage to the audience's right, up, toward the audience), colours `{ red, green, blue }`; the client turns them into Unreal's names (`X`, `Y`, `Z`, `R`, `G`, `B`, `A`) on the wire. The Views are `floor`, `in-crowd`, `crane`, `booth`, `solo`, `stage`, `hall` and `front-row`.

Each operation fails with one of:

- `RemoteControlUnreachable`: nothing answered at `127.0.0.1:30010` (or `30020`) within ten seconds. Start the stage with `npm run unreal:game`.
- `RemoteCallRefused`: Remote Control answered with a status other than 200, such as 400 for a function the stage actor does not have; its message carries the status and Unreal's reason.
- `RemoteAnswerUnreadable`: the answer was not the JSON the operation expects.
- `RemoteCommandInvalid`: a value was out of range (a moment past 90 seconds, a zoom of 9); nothing was sent.

## Limits

- The stage actor's functions (every operation but `readProperty`, `writeProperty` and `info`) answer only once the stage actor `PerihelionStage` is in the map.
- Remote Control listens on the loopback address only, so the client reaches a stage on the same Mac.

## Development

`npm run test`, `npm run lint`, `npm run typecheck` and `npm run fmt:check` need no engine: the tests run the client against scripted answers and a WebSocket server of their own. [`AGENTS.md`](../../AGENTS.md) of the project says how to work on the project.
