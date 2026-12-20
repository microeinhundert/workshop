# @microeinhundert/perihelion-remote-control

The typed client of the Perihelion stage's Remote Control: it drives and reads the running stage (`npm run unreal:game` in [`apps/stage/`](../../apps/stage/README.md)) over HTTP or WebSocket, in a lighting desk's words and units. The stage's command line (`npm run unreal:remote`) and the browser app use it. It is private.

## Usage

Build `StageRemote` on one of the two connections and call it inside an Effect:

```ts
import { ActIndex, httpRemoteControlLayer, Level, PanDegrees, STAGE_ENDPOINT, StageRemote } from '@microeinhundert/perihelion-remote-control';
import { Effect, Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';

const stage = StageRemote.layerNoDeps.pipe(Layer.provide(httpRemoteControlLayer(STAGE_ENDPOINT)), Layer.provide(FetchHttpClient.layer));

const blackoutTheRails = Effect.gen(function* () {
  const stageRemote = yield* StageRemote;

  yield* stageRemote.setShow({ clock: { act: ActIndex.make(4) } });
  yield* stageRemote.setFixtures({ fixtures: [{ group: 'rails', parameters: { dimmer: Level.make(0), pan: PanDegrees.make(30) } }] });
  yield* stageRemote.release({ channels: ['fixtures'] });

  return yield* stageRemote.state;
});
```

`webSocketRemoteControlLayer(STAGE_ENDPOINT)`, given a `Socket.WebSocketConstructor`, sends the same requests over the WebSocket server, which suits a browser programming every tick, and also provides the stage's state as the connection follows it, which `stateChanges` reads. The connection is dialled once: when the stage closes it, or its layer is released while a stream still reads, every request and stream still running fails with `RemoteControlUnreachable`, and a new layer connects again.

```ts
const watchTheStage = stateChanges.pipe(Stream.runForEach(Console.log));
```

## Reference

The stage plays like a lighting desk: playback plays the built-in Score from the transport's moment, and what the programmer sets on a channel (`show`, `fixtures`, `trusses`, `lasers`) holds field by field over playback until it is released.

| Operation                                    | What it does                                                                                                                             |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `setTransport({ isPlaying, rate, seconds })` | Moves the transport to a moment of the Score (0 up to 90 seconds), held or playing at a rate (1 plays it at 128 BPM).                    |
| `setView({ pitch, view, yaw, zoom })`        | Shows the stage from one of the eight Views, turned and tilted in degrees (tilt -75 to 70) and zoomed (1 to 7).                          |
| `nextAct`                                    | Jumps the transport to the start of the next Act.                                                                                        |
| `setShow(parameters)`                        | Programs the show's state beside the Rig: the clock (Act, tempo, beat …), the palette, the answer Cue, the screens, effects, baffles.    |
| `setFixtures({ fixtures })`                  | Programs moving heads, each entry by `id` (0 to 383), or by `group` with or without `index`: pan, tilt, zoom in degrees, dimmer, colour. |
| `setTrusses({ rails, flown })`               | Programs where the Rails (0 to 6) and Flown battens (0 to 19) hang: height in metres, tilt in degrees, travel 0 to 1.                    |
| `setLasers({ lasers })`                      | Programs the projectors (0 to 5): pattern, phase, colour, level and the answer Cue's look on them.                                       |
| `release({ channels })`                      | Releases the channels listed, or every channel where none is, so playback plays them again.                                              |
| `state`                                      | Reads the transport, the tempo, beat and Act, the View, and where each channel's values come from (`playback` or `programmer`).          |
| `stateChanges`                               | A `Stream` of the state, the latest at once and then at most ten a second while it changes; one subscription per connection (WebSocket). |
| `readProperty` / `writeProperty`             | Reads or writes a property of any object by its object path, such as a light's `Intensity`.                                              |
| `info`                                       | Lists the routes Remote Control serves.                                                                                                  |

Every field the programmer may leave out is a plain optional field; the client writes it in the form the stage reads (`{"Dimmer": {"Dimmer": 1}}`, since Remote Control ignores a bare value of an optional field without an error) and leaves out a field not given. Ranges are branded schemas (`Level`, `PanDegrees`, `FixtureId`, `ShowSeconds` …), whose `make` checks a value; colours are `{ red, green, blue }`, linear from 0 to 1. The names follow the stage's C++ structs, whose wire form the tests check against the requests and answers the project's `docs/remote-control.md` quotes from a running stage.

Each operation fails with one of:

- `RemoteControlUnreachable`: nothing answered at `127.0.0.1:30010` (or `30020`) within ten seconds, or the WebSocket connection closed. Start the stage with `npm run unreal:game`.
- `RemoteCallRefused`: Remote Control answered with a status other than 200, such as 400 for a function the stage actor does not have; its message carries the status and Unreal's reason.
- `RemoteAnswerUnreadable`: the answer, or a pushed state, was not the JSON the operation expects.
- `RemoteCommandInvalid`: a value was out of range (a moment past 90 seconds, a dimmer of 2); nothing was sent.

## Limits

- The stage actor's functions (every operation but `readProperty`, `writeProperty` and `info`) answer only once the stage actor `PerihelionStage` is in the map.
- `stateChanges` needs the WebSocket connection: HTTP carries no pushes.
- Remote Control listens on the loopback address only, so the client reaches a stage on the same Mac.

## Development

`npm run test`, `npm run lint`, `npm run typecheck` and `npm run fmt:check` need no engine: the tests run the client against scripted answers and a WebSocket server of their own. `@microeinhundert/perihelion-remote-control/testing` shares with a consumer's tests the requests and answers quoted from a running stage (`sessionQuotes`, `stageCallOf`, `readJson`) and `stageStandIn`, a server that pushes the stage's state as the stage does. [`AGENTS.md`](../../AGENTS.md) of the project says how to work on the project.
