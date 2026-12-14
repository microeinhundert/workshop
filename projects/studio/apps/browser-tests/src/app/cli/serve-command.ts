import { signInPathTo } from '@microeinhundert/studio-sites-vite-plugin';
import { Array, Console, Effect, Option } from 'effect';
import { Command, Flag } from 'effect/cli';

import { servePortFlag } from '#src/app/cli/port-flag.ts';
import { BflScript } from '#src/features/bfl/lib/bfl-script.ts';
import { type BflBehaviour, BflBehaviourSchema } from '#src/features/bfl/model/bfl-behaviour.ts';
import { type Scenario, ScenarioJsonSchema } from '#src/features/scenarios/model/scenario.ts';
import { seedSite } from '#src/features/seeding/api/seed-site.ts';
import { siteDevServer } from '#src/features/site/api/site-dev-server.ts';
import { emptySiteState, sharedSiteCache, sharedSiteState } from '#src/features/site/api/site-state.ts';
import { standInOrigin, standInServerLayer } from '#src/features/stand-in/lib/stand-in-server.ts';
import { commandFailed } from '#src/shared/model/tool-failures.ts';

/**
 * Where a person signs in to the dev server: the mock sign-in, which returns to the connection page, where a key is
 * entered.
 */
const SIGN_IN_PATH = signInPathTo('/connect');

/**
 * What `serve` is started with: the dev server's port, whether it runs the DevTools, how the fake BFL treats
 * generations and the scenario the app starts from.
 */
interface ServeCommandOptions {
  readonly bflBehaviour: BflBehaviour;
  readonly devTools: boolean;
  readonly port: number;
  readonly scenario: Scenario;
}

/**
 * Empties the Site's local storage when a scenario is to be seeded, since builders start from an empty Site; without
 * a scenario the storage of earlier runs stays.
 */
const preparingState = (scenario: Scenario) => {
  return Effect.when(emptySiteState, Effect.succeed(Array.isReadonlyArrayNonEmpty(scenario)));
};

/**
 * Starts the Site against the stand-in, seeds the scenario, and keeps both running until the command is
 * interrupted. The chosen BFL behaviour applies to what the user does after the seeding.
 */
const serve = Effect.fn('serve')(
  function* ({ bflBehaviour, devTools, port, scenario }: ServeCommandOptions) {
    const bflScript = yield* BflScript;
    const standIn = yield* standInOrigin;

    yield* preparingState(scenario);

    const site = yield* siteDevServer({
      cacheFolder: yield* sharedSiteCache,
      devTools,
      fixedClock: false,
      port,
      repick: Option.none(),
      standInOrigin: standIn,
      stateFolder: yield* sharedSiteState,
    });

    yield* seedSite(
      {
        siteOrigin: site.origin,
        standInOrigin: standIn,
      },
      scenario,
    );
    yield* bflScript.select(bflBehaviour);

    yield* Console.log(`Studio is running with a fake BFL (${bflBehaviour}). Sign in at ${site.origin}${SIGN_IN_PATH} and connect any key.`);
    yield* Console.log('Press Ctrl+C to stop.');

    return yield* Effect.never;
  },
  Effect.scoped,
  Effect.catchTag(['BadArgument', 'IllegalArgumentError', 'PlatformError'], commandFailed('serve')),
);

/**
 * `serve`: the Site's dev server with the mock sign-in, seeded with the chosen scenario, and a fake BFL that treats
 * generations as the chosen behaviour says.
 */
export const serveCommand = Command.make(
  'serve',
  {
    bflBehaviour: Flag.Literals('bfl-behaviour', BflBehaviourSchema.literals).pipe(Flag.withDescription('How the fake BFL treats generations'), Flag.withDefault('success')),
    devTools: Flag.Boolean('dev-tools').pipe(Flag.withDescription("Run the Site's Effect UI DevTools, whose MCP server holds 127.0.0.1:4774; --no-dev-tools starts the Site without them, beside another dev server that holds the port"), Flag.withDefault(true)),
    port: servePortFlag,
    scenario: Flag.String('scenario').pipe(
      Flag.withDescription('Builders that seed the app, as JSON, for example [{"builder":"completed-generations","count":2}]; seeding empties the local storage first'),
      Flag.withSchema(ScenarioJsonSchema),
      Flag.withDefault([]),
    ),
  },
  serve,
).pipe(Command.withDescription('Run the Site locally against a fake BFL, without spending credits'), Command.provide(standInServerLayer));
