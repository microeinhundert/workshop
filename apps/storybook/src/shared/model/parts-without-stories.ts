import { Array, pipe, Predicate, String } from 'effect';

/**
 * How the file of a part ends.
 */
const PART = '.tsx';

/**
 * How a file of stories ends.
 */
const STORIES = '.stories.tsx';

/**
 * Whether a file is a part, and not the stories of one.
 */
const isPart: Predicate.Predicate<string> = pipe(String.endsWith(PART), Predicate.and(Predicate.not(String.endsWith(STORIES))));

/**
 * The parts among the files of a folder that have no stories beside them: `button.tsx` asks for `button.stories.tsx`.
 */
export const partsWithoutStories = (files: readonly string[]): readonly string[] => {
  return pipe(
    files,
    Array.filter(isPart),
    Array.filter((part) => {
      return !Array.contains(files, pipe(part, String.slice(0, -PART.length), String.concat(STORIES)));
    }),
  );
};
