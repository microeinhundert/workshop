import { ToolFailed } from '@microeinhundert/effect-kit';
import { Array, Console, Effect, FileSystem, Function, Option, Path, Schema, Struct } from 'effect';
import { Command, Flag } from 'effect/cli';

import { captureFolder, captureState, SCREENSHOTS_FOLDER, selectedStates } from '#src/app/cli/capture-command.ts';
import { portFlag } from '#src/app/cli/port-flag.ts';
import { BrowsersFolder } from '#src/features/browser/api/browsers-folder.ts';
import { BASELINE_FOLDER_VARIABLE, PAGES_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import type { CAPTURE_STATES } from '#src/features/capture/model/capture-states.ts';
import { type CapturedPage, CapturedVisitSchema } from '#src/features/capture/model/captured-page.ts';
import { requireNoRebuild } from '#src/features/capture/model/site-rebuild.ts';
import { parseSelection, selectedPages, type StateSelection } from '#src/features/capture/model/state-selection.ts';
import { verificationProblems } from '#src/features/capture/model/verification.ts';
import { standInServerLayer } from '#src/features/stand-in/lib/stand-in-server.ts';
import { commandFailed } from '#src/shared/model/tool-failures.ts';

/**
 * What `verify` is started with: the dev server's port, the capture folder it checks against, if not the default,
 * the states `--state` names, if any.
 */
interface VerifyCommandOptions {
  readonly port: Option.Option<number>;
  readonly references: Option.Option<string>;
  readonly state: readonly string[];
}

/**
 * Options of {@link checkedCapture}: the screenshots folder, the port, the states to capture and what was selected of
 * them.
 */
interface CheckedCaptureOptions {
  readonly port: Option.Option<number>;
  readonly screenshots: string;
  readonly selections: readonly StateSelection[];
  readonly states: typeof CAPTURE_STATES;
}

/**
 * Captures the states with their specs checking the pages against the screenshots in the screenshots folder, and
 * returns what the specs measured and checked. A state of which only pages were selected is told which.
 */
const checkedCapture = Effect.fnUntraced(function* ({ port, screenshots, selections, states }: CheckedCaptureOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const outputs = yield* fileSystem.makeTempDirectoryScoped();

  const captured = yield* Effect.forEach(
    states,
    (state) => {
      return captureState(state, {
        outputs,
        port,
        variables: {
          [BASELINE_FOLDER_VARIABLE]: screenshots,
          ...Option.match(selectedPages(selections, state.name), {
            onNone: Function.constant({}),
            onSome: (pages) => {
              return {
                [PAGES_VARIABLE]: Array.join(pages, ','),
              };
            },
          }),
        },
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatten(captured);
});

/**
 * Fails when a page a selection names was not captured: no spec recorded a page of that name.
 */
const requireSelectedPages = (pages: readonly CapturedPage[], selections: readonly StateSelection[]) => {
  const recorded = Array.filter(pages, Schema.is(CapturedVisitSchema));

  const missing = Array.filter(selections, ({ folder, page }) => {
    return Option.exists(page, (name) => {
      return !Array.some(recorded, (visit) => {
        return visit.name === `${folder}/${name}`;
      });
    });
  });

  if (Array.isReadonlyArrayEmpty(missing)) {
    return Effect.void;
  }

  return Effect.fail(
    ToolFailed.make({
      message: `No such page: ${Array.join(
        Array.map(missing, ({ folder, page }) => {
          return `${folder}/${Option.getOrElse(page, Function.constant(''))}`;
        }),
        ', ',
      )}.`,
      output: 'A page is the name its spec records: library/viewer-failed.',
    }),
  );
};

/**
 * Fails with everything that does not hold of the capture, else says that every page does.
 */
const judge = Effect.fnUntraced(function* (pages: readonly CapturedPage[]) {
  const problems: readonly string[] = verificationProblems(pages);

  if (Array.isReadonlyArrayNonEmpty(problems)) {
    return yield* ToolFailed.make({
      message: 'The Site does not hold to its screenshots or axe:',
      output: Array.join(problems, '\n'),
    });
  }

  return yield* Console.log('Every page matches its screenshots and passes axe.');
});

/**
 * Captures the selected states against the references and checks the capture is whole and every selected page is in
 * it; returns what it recorded and checked.
 */
const verifiedCapture = Effect.fnUntraced(function* (folder: string, selections: readonly StateSelection[], port: Option.Option<number>) {
  const path = yield* Path.Path;
  const states = yield* selectedStates(Array.map(selections, Struct.get('folder')));

  const pages = yield* checkedCapture({
    port,
    screenshots: path.join(folder, SCREENSHOTS_FOLDER),
    selections,
    states,
  });

  yield* requireNoRebuild(pages);
  yield* requireSelectedPages(pages, selections);

  return pages;
});

/**
 * Captures every state, or the ones `--state` names, against the capture folder: compares every page and state at every
 * capture width with its screenshot and recorded text and runs axe on it, then fails with everything that does not
 * hold. Writes nothing into the capture folder.
 */
const verify = Effect.fn('verify')(
  function* ({ port, references, state }: VerifyCommandOptions) {
    const folder = yield* captureFolder(references);
    const selections = Array.map(state, parseSelection);
    const pages = yield* verifiedCapture(folder, selections, port);

    yield* judge(pages);
  },
  Effect.scoped,
  Effect.catchTag(['BadArgument', 'IllegalArgumentError', 'PlatformError', 'SchemaError'], commandFailed('verify')),
);

/**
 * `verify`: every page and state of the Site against its screenshots and WCAG 2.2 AA.
 */
export const verifyCommand = Command.make(
  'verify',
  {
    port: portFlag,
    references: Flag.String('references').pipe(Flag.withDescription("Folder of the browser references to check against: screenshots/ (default: the Site's tests/browser)"), Flag.optional),
    state: Flag.String('state').pipe(Flag.withDescription('Verify only this state, or only <state>/<page> of it; repeat the flag for several (default: every state)'), Flag.atLeast(0)),
  },
  verify,
).pipe(Command.withDescription('Check every page and state of the Site against its screenshots and axe'), Command.provide(BrowsersFolder.layerNoDeps), Command.provide(standInServerLayer));
