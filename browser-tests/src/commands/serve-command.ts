import { Console, Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { type BflBehaviour, BflBehaviourSchema } from '#src/bfl/bfl-behaviour.ts';
import { BflScript } from '#src/bfl/bfl-script.ts';
import { portFlag } from '#src/commands/port-flag.ts';
import { siteDevServer } from '#src/site/site-dev-server.ts';
import { standInOrigin, standInServerLayer } from '#src/site/stand-in-server.ts';

/**
 * The page the mock sign-in sends a person to: the connection page, where a key is entered.
 */
const SIGN_IN_PATH = '/signin-with-chatgpt?return_to=/connect';

/**
 * What `serve` is started with: the dev server's port and how the fake BFL treats generations.
 */
interface ServeOptions {
  readonly bflBehaviour: BflBehaviour;
  readonly port: number;
}

/**
 * Starts the Site against the stand-in and keeps both running until the command is interrupted.
 */
const serve = Effect.fn('serve')(function* ({ bflBehaviour, port }: ServeOptions) {
  const script = yield* BflScript;
  const standIn = yield* standInOrigin;
  yield* script.select(bflBehaviour);
  const site = yield* siteDevServer({ port, standInOrigin: standIn });

  yield* Console.log(`Studio is running with a fake BFL (${bflBehaviour}). Sign in at ${site.origin}${SIGN_IN_PATH} and connect any key.`);
  yield* Console.log('Press Ctrl+C to stop.');

  return yield* Effect.never;
}, Effect.scoped);

/**
 * `serve`: the Site's dev server with the mock sign-in and a fake BFL that treats generations as the chosen
 * behaviour says.
 */
export const serveCommand = Command.make(
  'serve',
  {
    bflBehaviour: Flag.Literals('bfl-behaviour', BflBehaviourSchema.literals).pipe(Flag.withDescription('How the fake BFL treats generations'), Flag.withDefault('success')),
    port: portFlag,
  },
  serve,
).pipe(Command.withDescription('Run the Site locally against a fake BFL, without spending credits'), Command.provide(standInServerLayer));
