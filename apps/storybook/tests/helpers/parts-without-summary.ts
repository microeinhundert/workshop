import { Array, Option, pipe, Result, String } from 'effect';

/**
 * The stories of a part: the path of their file, and what stands in it.
 */
interface PartStories {
  readonly file: string;
  readonly text: string;
}

/**
 * The comment over `meta`, which Storybook reads the summary of a part from.
 */
const META_COMMENT = /\/\*\*(?<comment>(?:(?!\*\/)[^])*)\*\/\s*const \w+ = \w+\.meta\(/u;

/**
 * A summary that ends with its line: after it comes an empty line, another tag or the end of the comment.
 */
const ONE_LINE_SUMMARY = /^ \* @summary \S.*\n \*?(?:$| @)/mu;

/**
 * Whether the comment over `meta` has a summary of one line.
 */
const hasSummary = ({ text }: PartStories): boolean => {
  return pipe(
    text,
    String.match(META_COMMENT),
    Option.flatMapNullishOr(({ groups }) => {
      return groups?.comment;
    }),
    Option.exists((comment) => {
      return ONE_LINE_SUMMARY.test(comment);
    }),
  );
};

/**
 * The files of stories, among those of a design system's parts, that do not say in one line what their part is for: no
 * `@summary` stands in the comment over `meta`, or it goes on over a second line.
 */
export const partsWithoutSummary = (stories: readonly PartStories[]): readonly string[] => {
  return Array.filterMap(stories, (part) => {
    if (hasSummary(part)) {
      return Result.failVoid;
    }

    return Result.succeed(part.file);
  });
};
