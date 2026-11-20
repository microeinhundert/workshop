import { Console, Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { siteDevServer } from '#src/site/site-dev-server.ts';
import { standInOrigin, standInServerLayer } from '#src/site/stand-in-server.ts';

/**
 * Port the Site's dev server listens on unless the caller picks another.
 */
const DEFAULT_PORT = 5173;

/**
 * The page the mock sign-in sends a person to: the connection page, where a key is entered.
 */
const SIGN_IN_PATH = '/signin-with-chatgpt?return_to=/connect';

/**
 * Starts the Site against the stand-in and keeps both running until the command is interrupted.
 */
const serve = Effect.fn('serve')(function* ({ port }: { readonly port: number }) {
  const site = yield* siteDevServer({ port, standInOrigin: yield* standInOrigin });

  yield* Console.log(`Studio is running with a fake BFL. Sign in at ${site.origin}${SIGN_IN_PATH} and connect any key.`);
  yield* Console.log('Press Ctrl+C to stop.');

  return yield* Effect.never;
}, Effect.scoped);

/**
 * `serve`: the Site's dev server with the mock sign-in and a fake BFL that always succeeds with a canned image.
 */
export const serveCommand = Command.make(
  'serve',
  {
    port: Flag.Int('port').pipe(Flag.withDescription("Port of the Site's dev server"), Flag.withDefault(DEFAULT_PORT)),
  },
  serve,
).pipe(Command.withDescription('Run the Site locally against a fake BFL, without spending credits'), Command.provide(standInServerLayer));
