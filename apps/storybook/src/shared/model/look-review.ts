import { Array, Number, pipe, Record, Result, Schema, String } from 'effect';

import { StoryIdSchema } from '#src/shared/model/story-id.ts';

/**
 * A story that shows a file, and over how many imports it does.
 */
const ReachedStory = Schema.Struct({
  distance: Schema.Finite,
  storyId: StoryIdSchema,
  title: Schema.String,
});

/**
 * A changed file, by its path from the repository's root, and the stories that show it.
 */
interface ReachedFile {
  readonly file: string;
  readonly stories: readonly (typeof ReachedStory.Type)[];
}

/**
 * What Storybook says of the stories of some files, as far as a review needs it.
 */
export const ReachedStoriesSchema = Schema.Struct({
  results: Schema.Array(
    Schema.Struct({
      componentPath: Schema.String,
      matches: Schema.Array(ReachedStory),
    }),
  ),
});

/**
 * Some stories of a review under one heading, with the reason they are there.
 */
const ReviewGroup = Schema.Struct({
  rationale: Schema.String,
  storyIds: Schema.Array(StoryIdSchema),
  title: Schema.String,
});

/**
 * A review as Storybook takes it.
 */
export const LookReviewSchema = Schema.Struct({
  changedFiles: Schema.Array(Schema.String),
  collections: Schema.Array(ReviewGroup),
  description: Schema.String,
  title: Schema.String,
});

/**
 * A review as Storybook takes it.
 */
export type LookReview = typeof LookReviewSchema.Type;

/**
 * A changed file and one story that shows it.
 */
interface Reach {
  readonly distance: number;
  readonly file: string;
  readonly group: string;
  readonly storyId: typeof StoryIdSchema.Type;
}

/**
 * The source of a workspace, and what its stories are drawn with: its preview, its frames and its pages about its
 * design system.
 */
const SOURCE_FILE = /(?:^|\/)(?:src|\.storybook)\//u;

/**
 * What belongs to a test, also where it lies in folders named like a workspace's own.
 */
const TEST_FILE = /(?:^|\/)tests\//u;

/**
 * A file that says by its kind that it is seen.
 */
const SEEN_FILE = /(?<!\.stories)\.(?:css|gif|jpe?g|png|svg|tsx|webp|woff2)$/u;

/**
 * How many files the reason of a group names.
 */
const MOST_NAMES = 3;

/**
 * The files a change of look can be in, among those that changed.
 */
export const lookFiles = (paths: readonly string[]): readonly string[] => {
  return Array.filter(paths, (path) => {
    return SOURCE_FILE.test(path) && !TEST_FILE.test(path);
  });
};

/**
 * The changed files that are seen by a person and shown by no story.
 */
export const unshownFiles = (reached: readonly ReachedFile[]): readonly string[] => {
  return pipe(
    reached,
    Array.filterMap(({ file, stories }) => {
      if (Array.isReadonlyArrayEmpty(stories) && SEEN_FILE.test(file)) {
        return Result.succeed(file);
      }

      return Result.failVoid;
    }),
  );
};

/**
 * The heading of a story's group: what its title has before the name of the part or screen.
 */
const groupOf = (title: string): string => {
  return pipe(title, String.split('/'), Array.dropRight(1), Array.join(' / '));
};

/**
 * Every pair of a changed file and a story that shows it, the closest first. A story's own tests are left out: they
 * show the story once more, and have its name before a colon.
 */
const reachesOf = (reached: readonly ReachedFile[]): readonly Reach[] => {
  return pipe(
    reached,
    Array.flatMap(({ file, stories }) => {
      return Array.map(stories, ({ distance, storyId, title }) => {
        return {
          distance,
          file,
          group: groupOf(title),
          storyId,
        };
      });
    }),
    Array.filter(({ storyId }) => {
      return !pipe(storyId, String.includes(':'));
    }),
    Array.sortWith(({ distance }) => {
      return distance;
    }, Number.Order),
  );
};

/**
 * Why a group is in a review: the files that changed it.
 */
const rationaleOf = (files: readonly string[]): string => {
  const names = pipe(
    files,
    Array.take(MOST_NAMES),
    Array.map((file) => {
      return pipe(file, String.split('/'), Array.takeRight(1), Array.join(''));
    }),
    Array.join(', '),
  );

  const more = Array.length(files) - MOST_NAMES;

  if (more > 0) {
    return `Changed through ${names} and ${more} more.`;
  }

  return `Changed through ${names}.`;
};

/**
 * A group of a review, from what reaches its stories.
 */
const reviewGroup = (title: string, reaches: readonly Reach[]): typeof ReviewGroup.Type => {
  const files = Array.map(reaches, ({ file }) => {
    return file;
  });

  const stories = Array.map(reaches, ({ storyId }) => {
    return storyId;
  });

  return {
    rationale: rationaleOf(Array.dedupe(files)),
    storyIds: Array.dedupe(stories),
    title,
  };
};

/**
 * What a review says above its stories: what it is of, what it cannot show, and which changes no story shows.
 */
const descriptionOf = (since: string, unshown: readonly string[]): string => {
  const scope = `Every story of what changed since \`${since}\`, **as it is now**. How it was before is not shown.`;

  if (Array.isReadonlyArrayEmpty(unshown)) {
    return scope;
  }

  const files = pipe(
    unshown,
    Array.map((file) => {
      return `\`${file}\``;
    }),
    Array.join(', '),
  );

  return `${scope}\n\n**No story shows** ${files}.`;
};

/**
 * What a review is made from.
 */
interface Reviewed {
  readonly reached: readonly ReachedFile[];
  readonly since: string;
  /**
   * What changed in a look that no story shows.
   */
  readonly unshown: readonly string[];
}

/**
 * The review of what changed since a revision: the stories that show a changed file, in the groups of the list, the
 * group closest to a change first. It has no group where no story shows any.
 */
export const lookReview = ({ reached, since, unshown }: Reviewed): LookReview => {
  const groups = Array.groupBy(reachesOf(reached), ({ group }) => {
    return group;
  });

  return {
    changedFiles: Array.map(reached, ({ file }) => {
      return file;
    }),
    collections: pipe(
      Record.toEntries(groups),
      Array.map(([title, reaches]) => {
        return reviewGroup(title, reaches);
      }),
    ),
    description: descriptionOf(since, unshown),
    title: `What changed since ${since}`,
  };
};
