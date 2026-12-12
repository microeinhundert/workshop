import { bundleProblem as bundleProblemOf } from '@microeinhundert/bundle-freshness/shared/lib/bundle-problem.ts';
import { Effect, Match, Option } from 'effect';

import { BUILD_FILES_FILE, type BuildFilesDeparture, buildFilesProblem } from './build-files.ts';
import { BUNDLE } from './bundle-config.ts';

/**
 * What a departure of `dist/` from the build's list of its files says, with what to do about it.
 */
const departureProblem = ({ file, kind }: BuildFilesDeparture) => {
  return Match.value(kind).pipe(
    Match.when('foreign', () => {
      return `dist is not current, run build: dist/${file} is not among the files the build listed in ${BUILD_FILES_FILE}, another build left it (a turbo cache restore does not clear the folder), ${BUNDLE.buildAdvice}`;
    }),
    Match.when('missing', () => {
      return `dist is not current, run build: dist/${file}, which the build listed in ${BUILD_FILES_FILE}, is missing, ${BUNDLE.buildAdvice}`;
    }),
    Match.when('missing-list', () => {
      return `dist is not current, run build: ${BUILD_FILES_FILE}, which lists what the build wrote, is missing, ${BUNDLE.buildAdvice}`;
    }),
    Match.exhaustive,
  );
};

/**
 * What a departure of `dist/` from the build's list of its files says, once the sources agree: nothing, or the first
 * departure, with what to do about it.
 */
export const buildFilesDepartureProblem = Effect.fn('buildFilesDepartureProblem')(function* (root: string) {
  const departure = yield* buildFilesProblem(root);

  return Option.map(departure, departureProblem);
});

/**
 * What is wrong with the kit's bundle at `root`, given what it bundles: nothing, or that it is not built or was built
 * from other sources than the current ones (compared by content, the first file that differs named) or that `dist/`
 * departs from the build's list of its files, with what to do about it; a bundle it cannot read fails. The `pretest`
 * step, the build of the tests' global setup and the bundled-bin tests all judge the bundle with it.
 */
export const bundleProblem = (root: string, sources: readonly string[]) => {
  return bundleProblemOf(root, BUNDLE, {
    further: buildFilesDepartureProblem,
    sources,
  });
};
