import { Array, Function, Option, pipe, Schema, Struct, Tuple } from 'effect';

import { DEFAULT_OUTPUT } from '#src/features/config/model/browser-tests-config.ts';
import { type BrowserTestsOptions, BrowserTestsOptionsSchema, type StartCommand } from '#src/features/config/model/browser-tests-options.ts';

/**
 * The environment variable that carries a run of `browser-tests check` to the Playwright run it starts, as JSON.
 */
export const CHECK_RUN_VARIABLE = 'BROWSER_TESTS_CHECK';

/**
 * The page `check` checks where the command line names none: the tested URL itself.
 */
export const DEFAULT_PAGES = Tuple.make('/');

/**
 * A run of `browser-tests check`: the options of its Playwright run and the pages it checks, as paths of the tested
 * URL.
 */
export const CheckRunSchema = Schema.Struct({
  options: BrowserTestsOptionsSchema,
  pages: Schema.NonEmptyArray(Schema.String),
});

/**
 * A run of `browser-tests check`.
 */
export type CheckRun = typeof CheckRunSchema.Type;

/**
 * A run of `check` as the JSON of {@link CHECK_RUN_VARIABLE}.
 */
export const encodeCheckRun = Schema.encodeEffect(Schema.fromJsonString(CheckRunSchema));

/**
 * A run of `check` read back from the JSON of {@link CHECK_RUN_VARIABLE}.
 */
export const decodeCheckRun = Schema.decodeEffect(Schema.fromJsonString(CheckRunSchema));

/**
 * What the command line of `check` asks for: the URL, the pages and what it leaves out of the defaults, with its paths
 * as given (relative to the working directory).
 */
export interface CheckRequest {
  readonly baselines: Option.Option<string>;
  readonly headers: Option.Option<{
    readonly [name: string]: string;
  }>;
  readonly ignoredProblems: readonly string[];
  readonly output: Option.Option<string>;
  readonly pages: readonly string[];
  readonly readyUrl: Option.Option<string>;
  readonly shouldCheckAccessibility: boolean;
  readonly start: Option.Option<string>;
  readonly url: string;
  readonly viewports: readonly number[];
}

/**
 * Turns `resolve`, which makes a path the command line gave absolute, into the path of the run.
 */
type Resolve = (path: string) => string;

/**
 * The options of a run that checks no accessibility.
 */
const WITHOUT_ACCESSIBILITY: Pick<BrowserTestsOptions, 'accessibility'> = {
  accessibility: false,
};

/**
 * The options with axe left out, where the request skips accessibility.
 */
const withAccessibility = (request: CheckRequest) => {
  return (options: BrowserTestsOptions): BrowserTestsOptions => {
    if (request.shouldCheckAccessibility) {
      return options;
    }

    return Struct.assign(options, WITHOUT_ACCESSIBILITY);
  };
};

/**
 * The options with the headers of every request, where the request names any.
 */
export const withHeaders = (request: Pick<CheckRequest, 'headers'>) => {
  return (options: BrowserTestsOptions): BrowserTestsOptions => {
    return Option.match(request.headers, {
      onNone: Function.constant(options),
      onSome: (headers) => {
        return Struct.assign(options, {
          headers,
        });
      },
    });
  };
};

/**
 * The options with screenshots compared against the baselines folder, where the request names one.
 */
const withScreenshots = (request: CheckRequest, resolve: Resolve) => {
  return (options: BrowserTestsOptions): BrowserTestsOptions => {
    return Option.match(request.baselines, {
      onNone: Function.constant(options),
      onSome: (baselines) => {
        return Struct.assign(options, {
          screenshots: {
            baselines: resolve(baselines),
          },
        });
      },
    });
  };
};

/**
 * The start command of a request, run in `workingDirectory`, with its ready URL where the request names one.
 */
const startCommandOf = (command: string, readyUrl: Option.Option<string>, workingDirectory: string): StartCommand => {
  const start = {
    command,
    cwd: workingDirectory,
  };

  return Option.match(readyUrl, {
    onNone: Function.constant(start),
    onSome: (url) => {
      return Struct.assign(start, {
        readyUrl: url,
      });
    },
  });
};

/**
 * The options with the server the start command runs, in `workingDirectory`, where the request names one.
 */
export const withStart = (request: Pick<CheckRequest, 'readyUrl' | 'start'>, workingDirectory: string) => {
  return (options: BrowserTestsOptions): BrowserTestsOptions => {
    return Option.match(request.start, {
      onNone: Function.constant(options),
      onSome: (command) => {
        return Struct.assign(options, {
          start: startCommandOf(command, request.readyUrl, workingDirectory),
        });
      },
    });
  };
};

/**
 * The options with the viewport widths of the request, where it names any.
 */
const withViewports = (request: CheckRequest) => {
  return (options: BrowserTestsOptions): BrowserTestsOptions => {
    const { viewports } = request;

    if (Array.isReadonlyArrayNonEmpty(viewports)) {
      return Struct.assign(options, {
        viewports,
      });
    }

    return options;
  };
};

/**
 * The run a request of `check` makes, with its paths made absolute by `resolve`: Playwright reads a relative path of
 * its configuration from this package's folder, where `check` runs its configuration, not from where it was called. The
 * start command runs in `workingDirectory`.
 */
export const checkRun = (request: CheckRequest, workingDirectory: string, resolve: Resolve): CheckRun => {
  const options = pipe(
    {
      ignoredProblems: request.ignoredProblems,
      output: resolve(Option.getOrElse(request.output, Function.constant(DEFAULT_OUTPUT))),
      url: request.url,
    },
    withAccessibility(request),
    withHeaders(request),
    withScreenshots(request, resolve),
    withStart(request, workingDirectory),
    withViewports(request),
  );

  return {
    options,
    pages: Array.isReadonlyArrayNonEmpty(request.pages) ? request.pages : DEFAULT_PAGES,
  };
};
