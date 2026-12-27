# @microeinhundert/perihelion-remote-control

The typed client of the Perihelion stage's Remote Control: it drives and reads the running stage (`npm run unreal:game` in [`apps/stage/`](../../apps/stage/README.md)) over HTTP or WebSocket, in a lighting desk's words and units. The stage's command line (`npm run unreal:remote`) and the Launcher use it. It is private.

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

`stateChanges` gives the whole state each time. The stage pushes it whole once and then only the fields that changed, which the client puts in place of those it has; `screenPresets` stays the same array until a preset changes.

## Documentation

What each operation does, every field with its range, and what to do when one fails: the guides and the API reference of [`apps/docs/`](../../apps/docs/README.md), served at `/perihelion/`, from the page [From TypeScript](<../../apps/docs/content/docs/(guides)/clients/client.mdx>) on. The reference is generated from this package's schemas, so say there what a field is: it prints a field's `description`, its `default`, the range and the steps of a number and whether it is whole, how many elements a list has, the words of a set, and what a channel takes beside a single value.

The reader names what it prints: a finite number, a yes or no, a text with its pattern and its length, a word or a set of words, a colour, a list, a group of named fields, a number that is 0 or in a range, a channel (a union of a value and the fields that spread values or run a phaser), and a choice between groups of named fields (a `oneOf` union, such as a use of the screens with a preset or with layers of its own). A schema of any other kind fails the docs' build until the reader names it (another union, a record, a big integer, a symbol, a value of any kind), and so does anything else a field's schema says: a check of another kind (a `Schema.makeFilter` on a single value) or a value written in another form.

The build passes over two things: a check of a whole command, entry or group of fields (an `index` without a `group`, a `bank` beside an `index`), which the fields' descriptions say in words, and a check whose `toJsonSchema` annotation answers a bare `{}`, which says that it constrains nothing.

## Reference

Every field the programmer may leave out is a plain optional field; the client writes it in the form the stage reads (`{"Intensity": {"Intensity": 1}}`, since Remote Control ignores a bare value of an optional field without an error) and leaves out a field not given.

A channel of a head, a laser or a layer of a picture takes a value by itself (`dimmer: Level.make(1)`), or `{ values, phaser, swing }`: values spread over the places of the entry's `selection`, or steps the stage runs through in time with the beat. The client writes the one value as the list of one the stage reads (`{"Dimmer": {"Values": [1]}}`).

Ranges are branded schemas (`Level`, `PanDegrees`, `FixtureId`, `ShowSeconds` …), whose `make` checks a value against the range the stage's guard takes, both ends included; a colour is `{ red, green, blue }`, linear from 0 to 1, or `{ preset }`, the name of the colour preset it follows.

`@microeinhundert/perihelion-remote-control/stage-terms` holds what a program needs that names the stage's moments and Views without driving it: `StageView` and `UnrealView` (the names the stage's own command line takes), `ShowSeconds`, `SHOW_LENGTH`, and the range checks `between` and `atLeast`. It is an entry of its own so that such a program loads none of the client, and a client that does not load, as in the middle of an edit, does not stop it.

`@microeinhundert/perihelion-remote-control/stage-reference` holds what a reference of the API is made from: `STAGE_FUNCTIONS`, every function of the stage actor with what it does and the schemas of its command and its answer, and `requireStageFields`, the fields of one of them, each with its name in the client and in a request, what it is, its range and what the stage takes without it. It is an entry of its own so that a program that drives the stage loads none of it.

The names follow the stage's C++ structs, whose wire form the tests check against the requests and answers the project's [`docs/remote-control.md`](../../docs/remote-control.md) quotes from a running stage. A test reads the ranges from the guard's table (`CommandRanges.cpp`, a colour's channels included) and compares them with the schemas; what the guard bounds outside the table (an integer's type limits, how many framing blades a command lists, a head's index within its group) it does not compare. Another (`command-defaults.test.ts`) reads the values the C++ gives a command's fields and compares them with the schemas' `default`s; the `index` of a laser has none, since the guard refuses an entry that names no projector. A third (`screen-tables.test.ts`) compares what the layers and effects of a picture leave out with the C++ tables of each generator and each kind of effect.

`GENERATOR_DEFAULTS` holds what each generator takes for the parameters a layer leaves out, which differ from one generator to the next: a layer needs only its name and its generator to look right.

The failures an operation has are on the page [From TypeScript](<../../apps/docs/content/docs/(guides)/clients/client.mdx>). Three hold more than it says:

- `RemoteCommandInvalid` is also how the client refuses an entry that names its lights in a way the stage would not read as written (an `index` past its group, a laser `index` beside a `bank`, a strobe `index` beside a `row`, a stretch of a pixel line that holds the middle of no tube), a command with a field the stage does not know, a picture of the screens whose layers do not each have a name of their own or draw more than 24 pictures, a layer of the generator `drawing` that names no drawing or of another generator that names one, an element of a drawing changed twice in one layer, and two drawings of one name in a command. What a preset the stage holds draws under a use's overrides, and how many pictures a drawing takes, the client does not know: it counts a drawing as one, and the stage refuses the rest.
- `RemoteCommandRefused` has its `field` (such as `Command.Fixtures[1].Index`) from the answer's own `field` key, never from the reason's words, checked against the key the guard's C++ writes; a 403 without the key is a `RemoteCallRefused`. A stage built from other C++ than the client knows can still refuse what the client checked.
- `RemoteCallRefused` is any other status than 200, such as 400 for a function the stage actor does not have, or 403 to a read or call the guard does not allow. The client follows no redirect and fails on one the same way, naming its status and target, and it tells `fetch` not to follow one, so a command is not carried to another host. An HTTP client the context gives that follows redirects itself (one built with `HttpClient.followRedirects`) does so before the client sees the answer: following one is the caller's choice, never the default.

`setShow`, `setFixtures`, `setStrobes`, `setPixelLines`, `setScreens`, `setColourPresets`, `setScreenPresets` and `setScreenDrawings` answer a `StageAnswer`: `flashForecast` says whether the stage's limit on flicker leaves out a flash of the room in the five seconds ahead, `none-held-back` or `some-held-back`. While a picture on the LED panels moves it says `looking`, and `state` and `stateChanges` tell what the stage finds. The command is taken all the same.

`setColourPresets` stores colours under names and `removeColourPresets` removes them; `state` lists them (`colorPresets`). The client takes any name of the right form, and the stage refuses one it does not hold, and `Key` and `Accent` where they would be stored or removed.

`setScreens` shows pictures on the LED panels, each a use with a `preset` or `layers` of its own: a type error where it has both or neither. `setScreenPresets` stores pictures under names and `removeScreenPresets` removes them; `state` lists them (`screenPresets`), what the panels are programmed to show (`screens`, each with how far it has crossed in) and whether the stage holds their light back, as too bright or for the limit on flicker (`areScreensHeldBack`).

`setScreenDrawings` stores SVGs under names, up to four a call, for the layers of the generator `drawing` to show and for the `mask` of any layer, and `removeScreenDrawings` removes them; `state` lists them with the `id`s of their elements (`screenDrawings`), without their text. The stage reads each file first, so the answer can take about a second, and up to seven where others wait before it, and only then may a layer name the drawing. Over WebSocket the client sends this one call as `stage.setScreenDrawings` instead of `http`. A file it cannot show is refused with its line and element (`RemoteCommandRefused`); the client checks only how long it is.

`setFlashes` softens the flashes and answers the stage's flash warning, each where it is given; `state` reads both back (`areFlashesSoftened`, `isFlashWarningGiven`).

### Spans

Every operation is a span of the program's `Tracer`, so a program that reports to Sentry through `@microeinhundert/sentry` sees each in its traces. The client installs no tracer and works the same without one, also in a browser.

- An operation (`StageRemote.setView`, …) has the operation `rpc` (`sentry.op`), the function of the stage actor it calls (`stage.function`) or the property it reads (`stage.property`), and its outcome.
- What it sends is a span below it, `http.client` or `websocket.client`, with the kind of the connection (`stage.connection`), the name of a message without an answer (`stage.message`) and its outcome.
- An outcome (`stage.outcome`) is `Success`, the tag of the failure, `Interrupted` or `Defect`.

No span holds what a command says or what the stage answered. The client sends the stage no header of the trace over HTTP: a browser would ask Remote Control first whether it may, and the call would fail there, and the stage reads none.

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
