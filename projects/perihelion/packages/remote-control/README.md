# @microeinhundert/perihelion-remote-control

This package is the typed client of the Perihelion stage's Remote Control. It drives and reads the running stage over HTTP or WebSocket, in the words and units of a lighting desk. The package is private.

## Usage

Start the stage first (`npm run unreal:game` in [`apps/stage/`](../../apps/stage/README.md)). Then build `StageRemote` on one of the two connections and call it in an Effect:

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

`webSocketRemoteControlLayer(STAGE_ENDPOINT)` sends the same requests over WebSocket. Give it a `Socket.WebSocketConstructor`. Use it for a browser that sends commands on every tick, and for `stateChanges`, which follows the state of the stage:

```ts
const watchTheStage = stateChanges.pipe(Stream.runForEach(Console.log));
```

- `stateChanges` gives the whole state each time. The stage sends the whole state once and then only the fields that changed. The client puts them together.
- `screenPresets` stays the same array until a preset changes.
- The client connects once. If the stage closes the connection, every request and stream that runs fails with `RemoteControlUnreachable`. The same happens if the layer is released while a stream still reads. To connect again, build a new layer.

## Documentation

The guides and the API reference are in [`apps/docs/`](../../apps/docs/README.md), which the docs site serves at `/perihelion/`. Start with the page [From TypeScript](<../../apps/docs/content/docs/(guides)/clients/client.mdx>). They say what each operation does, the range of every field, and what to do when an operation fails.

The reference is generated from the schemas of this package. Describe a field there. The reference prints:

- the `description` and the `default` of the field;
- the range and the steps of a number, and whether it is whole;
- the number of elements of a list, and the words of a set;
- what a channel accepts besides a single value.

If the docs find a schema of an unknown kind, their build fails ([what keeps the docs true to the stage](../../apps/docs/AGENTS.md#what-keeps-the-docs-true-to-the-stage)).

## Reference

`@microeinhundert/perihelion-remote-control/stage-json` contains the entries and presets of the commands in the JSON that the stage reads. Use it for a file that the stage reads. A program that drives the stage does not need it, because `StageRemote` writes this JSON itself. For this reason the main entry does not contain it.

Two more entries load less than the main one. They also work while the client does not load, for example during an edit:

- `@microeinhundert/perihelion-remote-control/stage-terms`: the moments, the Views and the announcements of the stage, for a program that names them and does not drive the stage.
- `@microeinhundert/perihelion-remote-control/stage-reference`: `STAGE_FUNCTIONS` and `requireStageFields`, from which the API reference is made.

### Failures

[From TypeScript](<../../apps/docs/content/docs/(guides)/clients/client.mdx>) lists the failures of an operation. Three of them need more explanation:

- **`RemoteCommandInvalid`** also comes from the client itself. It refuses an entry whose lights the stage would read in a different way, such as a laser `index` beside a `bank`. It cannot check what only the stage knows:
  - how many presets the desk contains;
  - what a stored preset draws with the overrides of a use;
  - how many pictures a drawing needs. The client counts a drawing as one.
- **`RemoteCommandRefused`** can still come after the client checked a command, if the stage was built from other C++ than the client knows. Its `field` is the `field` key of the answer. A 403 without that key is a `RemoteCallRefused`.
- **`RemoteCallRefused`** is any other status than 200, also a redirect. The client follows no redirect, so that no command goes to another host. If you provide an HTTP client that follows redirects itself (`HttpClient.followRedirects`), the client cannot prevent that.

### Spans

Every operation is a span of the program's `Tracer`, so a program that reports to Sentry through `@microeinhundert/sentry` sees each one in its traces. The client installs no tracer and also works without one. No span contains the content of a command or an answer.

The client sends no trace header to the stage. With such a header, a browser first asks Remote Control for permission, and the call then fails.

### The version of the stage's API

The client works only with one version, `STAGE_API_VERSION`. It refuses every other version, also a higher one. The stage raises its version for every change that a client can see. Thus the number does not say if the stage only added something.

- `api` and `info` do not check the version first. A program can use them to find the version of the stage.
- **Over HTTP**, the client asks for the version once. If the stage restarts in another version, the client does not see it. Build a new layer to ask again.
- **Over WebSocket**, the connection ends with the stage.

## Limits

- The functions of the stage actor answer only after the actor `PerihelionStage` is in the map. These are all operations except `info`. `readProperty` also needs the actor, because it asks for the version first.
- `stateChanges` needs the WebSocket connection. HTTP cannot send changes.
- Remote Control listens only on the loopback address. The client can reach only a stage on the same computer.

## Development

`@microeinhundert/perihelion-remote-control/testing` contains helpers for the tests of a consumer:

- `sessionQuotes`, `stageCallOf` and `readJson` give requests and answers from a real session with the stage.
- `stageStandIn` is a server that sends the state as the stage does.

The tests of the client read the C++ of the stage and need no engine. Contributors read the [`AGENTS.md`](../../AGENTS.md) of the project.
