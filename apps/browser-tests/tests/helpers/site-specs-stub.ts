import { Context, Effect, FileSystem, Option, Path } from 'effect';

import type { SpecOutcome } from '#src/features/browser/model/spec-outcome.ts';
import { writeCapturedPage } from '#src/features/capture/api/capture-files.ts';
import type { ModuleSizes } from '#src/features/capture/model/bundle-modules.ts';
import { CapturedCheckSchema, CapturedLoadSchema, CapturedModulesSchema } from '#src/features/capture/model/captured-page.ts';
import { type SiteSpec, SiteSpecs } from '#src/features/run/lib/site-specs.ts';

/**
 * How a stubbed spec run answers: with an outcome, on the test's file system.
 */
type SpecAnswer = (spec: SiteSpec) => Effect.Effect<SpecOutcome, never, FileSystem.FileSystem | Path.Path>;

/**
 * The outcome of a spec that passed and kept no files.
 */
export const PASSED: SpecOutcome = {
  failure: Option.none(),
  screenshot: Option.none(),
  video: Option.none(),
};

/**
 * The outcome of a spec that failed for `reason` and kept no files.
 */
export const failedFor = (reason: string): SpecOutcome => {
  return {
    ...PASSED,
    failure: Option.some(reason),
  };
};

/**
 * Specs that start no Site and no browser: every run answers as `answer` says, on the test's file system.
 */
export const siteSpecsStub = Effect.fnUntraced(function* (answer: SpecAnswer) {
  const platform = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));

  return SiteSpecs.of({
    run: (_state, _port, spec) => {
      return Effect.provideContext(answer(spec), platform);
    },
  });
});

/**
 * The load of the home page of `state` a capture measures: one script, and the Web Vitals of a fast page.
 */
const homeLoad = (state: string, build = 'AbCd1234') => {
  return CapturedLoadSchema.make({
    assets: [
      {
        bytes: 3000,
        gzipBytes: 1000,
        path: '/assets/hydrate.js',
      },
    ],
    build: Option.some(build),
    name: `${state}/home`,
    path: '/',
    vitals: {
      cls: 0,
      fcp: 100,
      lcp: 150,
      tbt: 0,
      ttfb: 30,
    },
  });
};

/**
 * The module sizes of the bundle a stubbed capture measures, unless a test gives others.
 */
export const MODULE_SIZES: ModuleSizes = {
  'effect/dist/Schema.js': 49_000,
  'src/app/ui/hydrate-entry.ts': 900,
};

/**
 * What a stubbed capture measures beyond its defaults: the build a state's page loads (`build`, one build for every
 * state by default), whether it measures the module sizes of its bundle (`measuresModules`, as it does by default) and
 * those sizes (`sizes`, {@link MODULE_SIZES} by default).
 */
interface CapturedHomeOptions {
  readonly build?: (state: string) => string;
  readonly measuresModules?: boolean;
  readonly sizes?: ModuleSizes;
}

/**
 * A capture spec that passed: it measured the home page of its state, named after its output folder, and the module
 * sizes of its bundle, and, with `problems`, checked it with them.
 */
export const capturedHome = (problems: readonly string[], { build, measuresModules = true, sizes = MODULE_SIZES }: CapturedHomeOptions = {}): SpecAnswer => {
  return Effect.fnUntraced(function* ({ output }) {
    const path = yield* Path.Path;
    const state = path.basename(output);

    yield* Effect.orDie(writeCapturedPage(output, homeLoad(state, build?.(state))));
    yield* Effect.when(
      Effect.orDie(
        writeCapturedPage(
          output,
          CapturedModulesSchema.make({
            name: `${state}/bundle-modules`,
            sizes,
          }),
        ),
      ),
      Effect.succeed(measuresModules),
    );
    yield* Effect.orDie(
      writeCapturedPage(
        output,
        CapturedCheckSchema.make({
          name: `${state}/home.1280`,
          problems,
        }),
      ),
    );

    return PASSED;
  });
};
