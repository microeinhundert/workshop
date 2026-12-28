import { changedPaths, gitStdout, mergeBase, verifyCommit } from '@microeinhundert/git';
import { Array, Console, Duration, Effect, FileSystem, Filter, Option, Path, Schema, String } from 'effect';

import { NoCommonCommit } from '#src/app/cli/review-failures.ts';
import { startStorybook } from '#src/shared/api/storybook-server.ts';
import { askStorybook } from '#src/shared/api/storybook-tools.ts';
import { lookFiles, type LookReview, lookReview, LookReviewSchema, ReachedStoriesSchema, unshownFiles } from '#src/shared/model/look-review.ts';

/**
 * How long git may take to compare two commits.
 */
const GIT_DEADLINE = Duration.seconds(30);

/**
 * Farther than any import leads, so that no story a change reaches is left out.
 */
const ANY_DISTANCE = 1000;

/**
 * What Storybook is asked for the stories of files, by their absolute paths.
 */
const encodeQuestion = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      componentPaths: Schema.Array(Schema.String),
      maxDistance: Schema.Finite,
    }),
  ),
);

/**
 * A review, as Storybook is given it.
 */
const encodeReview = Schema.encodeEffect(Schema.fromJsonString(LookReviewSchema));

/**
 * What Storybook answers about the stories of files.
 */
const decodeReached = Schema.decodeEffect(Schema.fromJsonString(ReachedStoriesSchema));

/**
 * The address of a review, in what Storybook answers once it has one.
 */
const decodeCreated = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      reviewUrl: Schema.String,
      storyCount: Schema.Finite,
    }),
  ),
);

/**
 * What is reviewed, and in which Storybook.
 */
interface ReviewedChange {
  /**
   * The folder of the Storybook.
   */
  readonly host: string;
  /**
   * The root of the working copy, whose changes count whether they are committed or not.
   */
  readonly root: string;
  /**
   * The revision the branch has left, from which its changes count.
   */
  readonly since: string;
}

/**
 * The commit the branch has left the revision at.
 */
const forkPoint = Effect.fn('forkPoint')(function* ({ root, since }: ReviewedChange) {
  const known = yield* verifyCommit(root, since, GIT_DEADLINE);

  if (Option.isNone(known)) {
    return yield* NoCommonCommit.make({
      message: `This working copy knows no commit ${since}. Fetch it, or name another one with --since.`,
    });
  }

  const base = yield* mergeBase(root, known.value, GIT_DEADLINE);

  if (Option.isNone(base)) {
    return yield* NoCommonCommit.make({
      message: `This branch has no commit in common with ${since}.`,
    });
  }

  return base.value;
});

/**
 * The files of the change that a look can be in and that are still there. One that git does not follow yet counts.
 */
const changedFiles = Effect.fn('changedFiles')(function* (change: ReviewedChange) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const base = yield* forkPoint(change);

  const followed = yield* changedPaths(
    change.root,
    {
      base,
    },
    GIT_DEADLINE,
  );

  const added = yield* gitStdout(change.root, ['ls-files', '--others', '--exclude-standard', '-z'], GIT_DEADLINE);

  return yield* Effect.filter(
    lookFiles(Array.appendAll(followed, String.split(added, '\0'))),
    (file) => {
      return fileSystem.exists(path.join(change.root, file));
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The files of the change, each with the stories that show it.
 */
const reachedFiles = Effect.fn('reachedFiles')(function* (change: ReviewedChange, files: readonly string[]) {
  const path = yield* Path.Path;

  if (Array.isReadonlyArrayEmpty(files)) {
    return [];
  }

  const input = yield* encodeQuestion({
    componentPaths: Array.map(files, (file) => {
      return path.join(change.root, file);
    }),
    maxDistance: ANY_DISTANCE,
  });

  const answer = yield* askStorybook({
    host: change.host,
    input,
    tool: ['stories', 'find-by-component'],
  });

  const { results } = yield* decodeReached(answer);

  return Array.map(results, ({ componentPath, matches }) => {
    return {
      file: path.relative(change.root, componentPath),
      stories: matches,
    };
  });
});

/**
 * Starts the Storybook, puts the review on its page and says where that is. It runs until someone ends it.
 */
const serveReview = Effect.fn('serveReview')(function* (host: string, review: LookReview) {
  const input = yield* encodeReview(review);
  const { held, port } = yield* startStorybook(host);

  const answer = yield* Effect.raceFirst(
    askStorybook({
      host,
      input,
      port,
      tool: ['review', 'create'],
    }),
    held,
  );

  const { reviewUrl, storyCount } = yield* decodeCreated(answer);

  yield* Console.log(`Stories to review: ${storyCount}, at ${reviewUrl}\nThe address works on this machine alone, until this command is ended (Ctrl+C).`);

  return yield* held;
}, Effect.scoped);

/**
 * The review of a change, and what changed in a look that no story shows.
 */
const reviewOf = Effect.fn('reviewOf')(function* (change: ReviewedChange) {
  const path = yield* Path.Path;
  const files = yield* changedFiles(change);
  const own = path.relative(change.root, change.host);

  // The Storybook's own files would bring in every story, and most of them are the window round the stories, which no
  // story shows. So they are named by their folder, and the review is of what the others changed.
  const [window, others] = Array.partition(files, Filter.fromPredicate(String.startsWith(`${own}/`)));

  const reached = yield* reachedFiles(change, others);
  const unshown = Array.appendAll(unshownFiles(reached), Array.isReadonlyArrayNonEmpty(window) ? [own] : []);

  return {
    review: lookReview({
      reached,
      since: change.since,
      unshown,
    }),
    unshown,
  };
});

/**
 * Shows what a change does to the look of every part and screen a story shows, on Storybook's page for reviews, and
 * names what changed in a look that no story shows. Without a story to show it starts nothing.
 */
export const reviewChange = Effect.fn('reviewChange')(function* (change: ReviewedChange) {
  const { review, unshown } = yield* reviewOf(change);

  yield* Effect.forEach(
    unshown,
    (file) => {
      return Console.log(`No story shows ${file}.`);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  if (Array.isReadonlyArrayEmpty(review.collections)) {
    return yield* Console.log(`No story shows what changed since ${change.since}, so there is nothing to review.`);
  }

  return yield* serveReview(change.host, review);
});
