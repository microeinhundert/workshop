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

A schema of a kind the reader does not name fails the docs' build ([what keeps the docs true to the stage](../../apps/docs/AGENTS.md#what-keeps-the-docs-true-to-the-stage)).

## Reference

Two entries stand apart, so that a program loads no more than it needs, and a client that does not load, as in the middle of an edit, does not stop it:

- `@microeinhundert/perihelion-remote-control/stage-terms`: the stage's moments and Views, for a program that names them without driving the stage.
- `@microeinhundert/perihelion-remote-control/stage-reference`: what a reference of the API is made from, `STAGE_FUNCTIONS` and `requireStageFields`.

The failures an operation has are on the page [From TypeScript](<../../apps/docs/content/docs/(guides)/clients/client.mdx>). Three hold more than it says:

- `RemoteCommandInvalid` is also how the client refuses an entry that names its lights in a way the stage would not read as written, such as a laser `index` beside a `bank`. What only the stage knows it cannot check: how many presets the desk holds, what a stored preset draws under a use's overrides, and how many pictures a drawing takes, which it counts as one.
- `RemoteCommandRefused` can still come after the client checked a command, from a stage built from other C++ than the client knows. Its `field` is the answer's own `field` key, never read out of the reason; a 403 without the key is a `RemoteCallRefused`.
- `RemoteCallRefused` is any other status than 200, a redirect included: the client follows none, so that no command is carried to another host. An HTTP client the context gives that follows redirects itself (`HttpClient.followRedirects`) does so before the client sees the answer: that is the caller's choice.

### Spans

Every operation is a span of the program's `Tracer`, so a program that reports to Sentry through `@microeinhundert/sentry` sees each in its traces. The client installs no tracer and works the same without one, also in a browser. No span holds what a command says or what the stage answered, and the client sends the stage no header of the trace: a browser would ask Remote Control first whether it may, and the call would fail there.

### The version of the stage's API

The client is built for one version, `STAGE_API_VERSION`, and takes no other, a higher one neither: the stage raises its version with every change a client would see, whether it adds, removes or renames, so no number says that a stage only adds to what the client knows.

- `api` and `info` ask for no version first, so a program can say which stage it met.
- Over HTTP a client that already asked does not notice a stage that is restarted in another version; build a new layer to ask again. Over WebSocket the connection ends with the stage.

## Limits

- The stage actor's functions (every operation but `info`; `readProperty` asks for the version first) answer only once the stage actor `PerihelionStage` is in the map.
- `stateChanges` needs the WebSocket connection: HTTP carries no pushes.
- Remote Control listens on the loopback address only, so the client reaches a stage on the same Mac.

## Development

`@microeinhundert/perihelion-remote-control/testing` shares with a consumer's tests the requests and answers quoted from a running stage (`sessionQuotes`, `stageCallOf`, `readJson`) and `stageStandIn`, a server that pushes the stage's state as the stage does. The client's own tests read the stage's C++ and need no engine. [`AGENTS.md`](../../AGENTS.md) of the project says how to work on it.
