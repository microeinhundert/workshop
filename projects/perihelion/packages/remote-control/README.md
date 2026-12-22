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

| Operation                                    | What it does                                                                                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `api`                                        | Reads the API's version and the stage's own WebSocket messages, from a stage of any version.                                                   |
| `setTransport({ isPlaying, rate, seconds })` | Moves the transport to a moment of the Score (0 to 90 seconds), held or playing at a rate from 0 to 8 (1 plays it at 128 BPM).                 |
| `setView({ pitch, view, yaw, zoom })`        | Shows the stage from one of the eight Views, turned and tilted in degrees (tilt -75 to 70) and zoomed (1 to 7).                                |
| `nextAct`                                    | Jumps the transport to the start of the next Act.                                                                                              |
| `setShow(parameters)`                        | Programs the show's state beside the Rig: the clock (Act, tempo, beat …), the palette, the answer Cue, the screens and wall, effects, baffles. |
| `setFixtures({ fixtures })`                  | Programs moving heads, each entry by `id` (0 to 497), or by `group` with or without `index`, with any of a head's channels (below).            |
| `setTrusses({ rails, flown })`               | Programs where the Rails (0 to 6) and Flown battens (0 to 19) hang: height in metres and tilt in degrees; a Flown batten's travel 0 to 1.      |
| `setLasers({ lasers })`                      | Programs the projectors by `index` (0 to 25), `bank` or gap column (`gap` 0 to 9 in the bank `gaps`), with any of a laser's channels (below).  |
| `release({ channels })`                      | Releases the channels listed, or every channel where none is, so playback plays them again.                                                    |
| `state`                                      | Reads the transport, the tempo, beat and Act, the View, and where each channel's values come from (`playback` or `programmer`).                |
| `stateChanges`                               | A `Stream` of the state, the latest at once and then at most ten a second while it changes; one subscription per connection (WebSocket).       |
| `readProperty(property)`                     | Reads one property of the stage actor, `Seconds`, `View` or `ControlSource`, typed as `state` holds it (`'floor'`, `'programmer'`).            |
| `info`                                       | Lists the routes Remote Control serves.                                                                                                        |

A head's channels are its position (`pan`, `tilt`, `moveSpeed`), its light (`dimmer`, `shutter`, `shutterMode`, `strobeRate`), its colour (`color` as a shorthand, or `cyan`, `magenta`, `yellow`, `cto` and `colorWheel`), its beam (`zoom`, `focusDistance`, `iris`, `lightFrost`, `heavyFrost`), its gobos (`rotatingGobo`, `rotatingGoboAngle`, `rotatingGoboSpeed`, `staticGobo`, `staticGoboSpeed`, `animationWheel`, `animationWheelSpeed`), its prism (`prism`, `prismAngle`, `prismSpeed`) and its four framing blades (`framing`, each with `insertion` and `angle`, and `framingRotation`). The Rig's ten groups hold 498 heads (`FIXTURE_GROUP_SIZES`), the last 114 on the gap columns; an `id` wins over a `group`, and an `index` needs a `group` (or an `id`) and stays below the group's size.

A laser's channels are its figure (`pattern`, a `line` or a `circle`) and how many `beams` it is drawn as (0 scans it whole, a sheet or a tunnel), its place in the scan field (`pan`, `tilt`), its size (`width`, `height`) and turn (`roll`), the share of it lit at once (`fill`) and its movement (`phase`), all in degrees but the share, and its light (`color`, `level`).

Every field the programmer may leave out is a plain optional field; the client writes it in the form the stage reads (`{"Dimmer": {"Dimmer": 1}}`, since Remote Control ignores a bare value of an optional field without an error) and leaves out a field not given.

Ranges are branded schemas (`Level`, `PanDegrees`, `FixtureId`, `ShowSeconds` …), whose `make` checks a value against the range the stage's guard takes, both ends included; colours are `{ red, green, blue }`, linear from 0 to 1, written with an alpha of 1, which the stage reads and ignores.

`@microeinhundert/perihelion-remote-control/stage-terms` holds what a program needs that names the stage's moments and Views without driving it: `StageView` and `UnrealView` (the names the stage's own command line takes), `ShowSeconds`, `SHOW_LENGTH`, `ACT_COUNT`, and the range checks `between` and `atLeast`. It is an entry of its own so that such a program loads none of the client, and a client that does not load, as in the middle of an edit, does not stop it.

`@microeinhundert/perihelion-remote-control/stage-reference` holds what a reference of the API is made from: `STAGE_FUNCTIONS`, every function of the stage actor with what it does and the schemas of its command and its answer, and `requireStageFields`, the fields of one of them, each with its name in the client and in a request, what it is, its range and what the stage takes without it. It is an entry of its own so that a program that drives the stage loads none of it.

The names follow the stage's C++ structs, whose wire form the tests check against the requests and answers the project's [`docs/remote-control.md`](../../docs/remote-control.md) quotes from a running stage. A test reads the ranges from the guard's table (`CommandRanges.cpp`, a colour's channels included) and compares them with the schemas; what the guard bounds outside the table (an integer's type limits, how many framing blades a command lists, a head's index within its group) it does not compare.

Each operation fails with one of:

- `RemoteControlUnreachable`: nothing answered at `127.0.0.1:30010` (or `30020`) within ten seconds, or the WebSocket connection closed. Start the stage with `npm run unreal:game`.
- `RemoteCommandInvalid`: a value was out of range (a moment past 90 seconds, a dimmer of 2), or an entry named its heads or projectors in a way the stage would not read as written (an `index` past its group, a laser `index` beside a `bank`); nothing was sent.
- `RemoteCommandRefused`: the stage's guard answered 403 to a command, naming the field (`field`, such as `Command.Fixtures[1].Index`, read from the answer's own `field` key, never from the reason's words, and checked against the key the guard's C++ writes) and its reason (`message`); a 403 without the key is a `RemoteCallRefused`; a stage built from other C++ than the client knows can still refuse what the client checked.
- `RemoteCallRefused`: Remote Control answered any other status than 200, such as 400 for a function the stage actor does not have, or 403 to a read or call the guard does not allow; its message carries the status and Unreal's reason. The client follows no redirect and fails on one the same way, naming its status and target, and it tells `fetch` not to follow one, so a command is not carried to another host. An HTTP client the context gives that follows redirects itself (one built with `HttpClient.followRedirects`) does so before the client sees the answer: following one is the caller's choice, never the default.
- `RemoteAnswerUnreadable`: the answer, or a pushed state, was not the JSON the operation expects.
- `StageVersionUnsupported`: the stage speaks another version of its API (`stageVersion`) than this client is built for (`clientVersion`, `STAGE_API_VERSION`); no command was sent. Build the stage again and restart it, or update the client.

### The version of the stage's API

The client is built for one version, `STAGE_API_VERSION`, and takes no other, a higher one neither: the stage raises its version with every change a client would see, whether it adds, removes or renames, so no number says that a stage only adds to what the client knows.

- It asks (`GetApi`) before the first operation that needs it, and never per call: once for the operations of a `StageRemote`, and once for `stateChanges` before its first subscription. A WebSocket connection that does both asks twice, which costs it one short request. A question that failed is asked again by the next operation.
- `api` and `info` ask nothing first, so a program can say which stage it met.
- Over HTTP a client that already asked does not notice a stage that is restarted in another version; build a new layer to ask again. Over WebSocket the connection ends with the stage.

## Limits

- The stage actor's functions (every operation but `info`; `readProperty` asks for the version first) answer only once the stage actor `PerihelionStage` is in the map.
- The stage's guard refuses every property write and every read of another property or object, so the client offers neither.
- `stateChanges` needs the WebSocket connection: HTTP carries no pushes.
- Remote Control listens on the loopback address only, so the client reaches a stage on the same Mac.

## Development

`npm run test`, `npm run lint`, `npm run typecheck` and `npm run fmt:check` need no engine: the tests run the client against scripted answers and a WebSocket server of their own. `@microeinhundert/perihelion-remote-control/testing` shares with a consumer's tests the requests and answers quoted from a running stage (`sessionQuotes`, `stageCallOf`, `readJson`) and `stageStandIn`, a server that pushes the stage's state as the stage does. [`AGENTS.md`](../../AGENTS.md) of the project says how to work on the project.
