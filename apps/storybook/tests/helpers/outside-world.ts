import { NodeSocketServer } from '@effect/platform-node';
import { Array, Context, Effect, Layer, pipe, Predicate, Ref, String } from 'effect';
import { NetAddress } from 'effect/net';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import type { Socket } from 'effect/socket';

/**
 * What programs started in it have asked of other machines.
 */
interface AskedOutside {
  /**
   * The first line of each request so far, such as `CONNECT storybook.js.org:443 HTTP/1.1`.
   */
  readonly requests: Effect.Effect<readonly string[]>;
}

/**
 * Stands where the network would be: it hears what a program asks of another machine and lets nothing out.
 */
export class OutsideWorld extends Context.Service<OutsideWorld, AskedOutside>()('@microeinhundert/storybook/tests/helpers/outside-world/OutsideWorld') {}

/**
 * The first line of what a program sends.
 */
const firstLine = Effect.fn('firstLine')(function* (socket: Socket.Socket) {
  const reader = yield* socket.reader;
  const [sent] = yield* reader.pull;

  return pipe(Predicate.isString(sent) ? sent : new TextDecoder().decode(sent), String.split('\r\n'), Array.headNonEmpty);
}, Effect.scoped);

/**
 * A server of this machine that adds to `requests` the first line
 * of whatever is sent to it, and hangs up. It gives its address.
 */
const noting = Effect.fn('noting')(function* (requests: Ref.Ref<readonly string[]>) {
  const server = yield* NodeSocketServer.make({
    host: '127.0.0.1',
    port: 0,
  });

  yield* server
    .run((socket) => {
      return Effect.flatMap(firstLine(socket), (line) => {
        return Ref.update(requests, Array.append(line));
      });
    })
    .pipe(Effect.forkScoped);

  return yield* Effect.fromResult(NetAddress.formatUrl(server.address));
});

/**
 * Starts every program so that Node sends what it asks of other machines to a server here, as to a proxy.
 */
export const outsideWorldLayer = Layer.effectContext(
  Effect.gen(function* () {
    const requests = yield* Ref.make<readonly string[]>([]);
    const proxy = yield* noting(requests);
    const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    const enclosed = ChildProcessSpawner.make((command) => {
      return childProcessSpawner.spawn(
        ChildProcess.setEnv(command, {
          HTTP_PROXY: proxy,
          HTTPS_PROXY: proxy,
          NO_PROXY: 'localhost,127.0.0.1',
          NODE_USE_ENV_PROXY: '1',
        }),
      );
    });

    return Context.make(ChildProcessSpawner.ChildProcessSpawner, enclosed).pipe(
      Context.add(
        OutsideWorld,
        OutsideWorld.of({
          requests: Ref.get(requests),
        }),
      ),
    );
  }),
);
