import { picturePage, type PictureSection, publishArtifact, type PullRequestArtifact, removeArtifact, webPicture } from '@microeinhundert/pull-request-artifacts';
import { Array, Console, Effect, Function, Match, Option, Path } from 'effect';

import type { CaseResult, Manifest } from '#src/features/results/model/manifest.ts';

/**
 * The part of the page for a case: its user story over its screenshot, none where it has none.
 */
const screenshotSection = Effect.fnUntraced(function* (results: string, { screenshot, userStory, verdict }: CaseResult) {
  const path = yield* Path.Path;

  const picture = yield* Effect.transposeOption(
    Option.map(screenshot, (file) => {
      return webPicture(path.join(results, file));
    }),
  );

  return Option.map(picture, (): PictureSection => {
    return {
      figures: [
        {
          caption: verdict,
          picture,
        },
      ],
      heading: userStory,
    };
  });
});

/**
 * The parts of the page for the cases of a run, none where it had nothing to test.
 */
const screenshotSections = Effect.fnUntraced(function* (results: string, manifest: Manifest) {
  const cases = Match.value(manifest).pipe(
    Match.discriminatorsExhaustive('kind')({
      cases: ({ cases: ran }) => {
        return ran;
      },
      'nothing-to-test': Function.constant<readonly CaseResult[]>([]),
    }),
  );

  const sections = yield* Effect.forEach(
    cases,
    (result) => {
      return screenshotSection(results, result);
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(sections);
});

/**
 * Publishes the page of a run's screenshots, or removes the one of an
 * earlier run where this one has none. Tells whether there is a page now.
 */
const placeScreenshots = Effect.fnUntraced(function* (artifact: PullRequestArtifact, results: string, manifest: Manifest) {
  const sections = yield* screenshotSections(results, manifest);

  if (Array.isReadonlyArrayEmpty(sections)) {
    yield* removeArtifact(artifact);

    return false;
  }

  yield* publishArtifact(artifact, picturePage('Browser tests', sections));

  return true;
});

/**
 * Shows the screenshots of a run in the "Artifacts" tab of a pull request, in the place of an earlier run's, and tells
 * whether it shows any. GitHub's feature is a preview, so a failure is printed and the report goes on without them.
 */
export const showScreenshots = Effect.fn('showScreenshots')(function* (pullRequest: number, results: string, manifest: Manifest) {
  const artifact: PullRequestArtifact = {
    name: 'browser-tests',
    pullRequest,
    repository: '{owner}/{repo}',
  };

  return yield* placeScreenshots(artifact, results, manifest).pipe(
    Effect.tapError(({ message }) => {
      return Console.error(`The pull request does not show the screenshots: ${message}`);
    }),
    Effect.orElseSucceed(Function.constFalse),
  );
});
