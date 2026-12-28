import { Array, Option, pipe, Predicate, Result, String } from 'effect';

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
 * A tag that says what a part is for, whatever follows it.
 */
const SUMMARY = /^ \* @summary\b/gmu;

/**
 * A summary that ends with its line: after it, and any empty lines, comes another tag or the end of the comment.
 */
const ONE_LINE_SUMMARY = /^ \* @summary \S.*\n(?: \*\n)*(?: \* @| ?(?![^]))/mu;

/**
 * Whether the comment over `meta` has one summary, of one line.
 */
const hasSummary = ({ text }: PartStories): boolean => {
  return pipe(
    text,
    String.match(META_COMMENT),
    Option.flatMapNullishOr(({ groups }) => {
      return groups?.comment;
    }),
    Option.exists((comment) => {
      const summaries = Array.fromIterable(String.matchAll(comment, SUMMARY));

      return Predicate.isTupleOf(summaries, 1) && ONE_LINE_SUMMARY.test(comment);
    }),
  );
};

/**
 * The files of stories, among those of a design system's parts, that do not say in one line what their part is for: not
 * one `@summary` alone stands in the comment over `meta`, or something other than a tag comes after its line.
 */
export const partsWithoutSummary = (stories: readonly PartStories[]): readonly string[] => {
  return Array.filterMap(stories, (part) => {
    if (hasSummary(part)) {
      return Result.failVoid;
    }

    return Result.succeed(part.file);
  });
};
