import { Effect, FileSystem, Option, Schema } from 'effect';

import { openedLauncher } from '#tests/helpers/opened-launcher.ts';
import { sentryServer } from '#tests/helpers/sentry-server.ts';
import { builtLauncher } from '#tests/helpers/served-builds.ts';
import { HeldState } from '#tests/stand-in/stand-in-services.ts';

/**
 * The folder of the Launcher with stand-ins.
 */
const STAND_IN = 'tests/stand-in';

/**
 * Variables of the environment a Launcher is opened in.
 */
type Variables = { readonly [Name in string]: string };

/**
 * Writes the state the stand-in is held in.
 */
const encodeSnapshot = Schema.encodeEffect(HeldState);

/**
 * The variables of a build that reports to the address.
 */
export const reportingTo = (address: string): Variables => {
  return {
    PERIHELION_SENTRY_DSN: address,
  };
};

/**
 * The variable that holds the stand-in in the state, none where it plays its part.
 */
const holding = Effect.fnUntraced(function* (state: typeof HeldState.Type) {
  const held = yield* encodeSnapshot(state);

  return {
    STAND_IN_STATE: held,
  };
});

/**
 * Opens the stand-in, held in the state where there is one: gives its page, its folder and what the stand-in for Sentry
 * was sent. Without the variables of its address it is a build that can report to nobody.
 */
export const openedAsking = Effect.fnUntraced(function* (state: Option.Option<typeof HeldState.Type>, variablesFor: (address: string) => Variables) {
  const build = yield* builtLauncher(STAND_IN);
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const { address, sent } = yield* sentryServer;
  const held = yield* Effect.transposeOption(Option.map(state, holding));

  const { page } = yield* openedLauncher(build, {
    STAND_IN_FOLDER: folder,
    ...Option.getOrUndefined(held),
    ...variablesFor(address),
  });

  return {
    choice: fileSystem.readFileString(`${folder}/reports.json`),
    fileSystem,
    folder,
    page,
    sent,
  };
});
