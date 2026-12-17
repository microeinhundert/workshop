import { answering } from '@microeinhundert/effect-kit';
import { Effect, Path } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { runCheck } from '#src/features/check/api/playwright-check.ts';
import { checkRun } from '#src/features/check/model/check-run.ts';
import { PositiveIntSchema } from '#src/features/config/model/browser-tests-options.ts';

/**
 * `check <url>`: opens each page of a URL in Chromium, at each viewport width, and fails on what the page reports (an
 * error it throws or logs, a request that fails, a 4xx or 5xx response), on what axe finds, and, with `--baselines`,
 * on a screenshot that differs from its baseline.
 */
export const checkCommand = Command.make(
  'check',
  {
    baselines: Flag.String('baselines').pipe(Flag.optional, Flag.withDescription('Compare full-page screenshots with the baselines in this folder; a missing one is written and fails')),
    headers: Flag.KeyValuePair('header').pipe(Flag.optional, Flag.withDescription('An HTTP header every request sends, as name=value; repeatable')),
    ignoredProblems: Flag.String('ignore').pipe(Flag.atLeast(0), Flag.withDescription('Leave out the page problems that contain this text; repeatable')),
    output: Flag.String('output').pipe(Flag.optional, Flag.withDescription('The folder of the report and the failure artifacts (default: browser-tests-results)')),
    pages: Flag.String('page').pipe(Flag.atLeast(0), Flag.withDescription('A path of the URL to check; repeatable (default: /)')),
    readyUrl: Flag.String('ready-url').pipe(Flag.optional, Flag.withDescription('The URL that answers once the started server is ready (default: the URL)')),
    shouldSkipAccessibility: Flag.Boolean('skip-accessibility').pipe(Flag.withDefault(false), Flag.withDescription('Do not check the pages with axe')),
    shouldUpdateBaselines: Flag.Boolean('update-baselines').pipe(Flag.withDefault(false), Flag.withDescription('Write the screenshots that differ from their baselines instead of failing')),
    start: Flag.String('start').pipe(Flag.optional, Flag.withDescription('A command that serves the URL, run in the working directory until the checks end')),
    url: Argument.String('url').pipe(Argument.withDescription('The URL the pages are paths of, such as http://localhost:8787')),
    viewports: Flag.Int('viewport').pipe(Flag.withSchema(PositiveIntSchema), Flag.atLeast(0), Flag.withDescription('A viewport width in pixels; repeatable (default: 390, 768 and 1280)')),
  },
  Effect.fnUntraced(function* ({ shouldSkipAccessibility, shouldUpdateBaselines, ...request }) {
    const path = yield* Path.Path;
    const workingDirectory = path.resolve('.');

    const run = checkRun(
      {
        ...request,
        shouldCheckAccessibility: !shouldSkipAccessibility,
      },
      workingDirectory,
      (relative) => {
        return path.resolve(workingDirectory, relative);
      },
    );

    yield* runCheck(run, shouldUpdateBaselines).pipe(answering);
  }),
).pipe(Command.withDescription('Check the pages of a URL in Chromium; the exit code is Playwright’s'));
