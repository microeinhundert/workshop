import { Array, Option, pipe, String } from 'effect';

/**
 * The line that opens and closes a Markdown file's front matter.
 */
const FENCE = '---';

/**
 * The value a front matter line gives the field, if it names it: `source: https://…` gives `https://…`.
 */
const lineValue = (field: string, line: string) => {
  const [name, ...value] = String.split(line, ':');

  if (name !== field) {
    return Option.none<string>();
  }

  return pipe(Array.join(value, ':'), String.trim, Option.liftPredicate(String.isNonEmpty));
};

/**
 * The value of a field of a Markdown file's front matter (`source: https://…` gives `https://…`), quotes kept as
 * written; none when the file has no front matter or the field is not in it.
 */
export const frontMatterField = (field: string) => {
  return (text: string) => {
    const lines = pipe(text, String.split(/\r?\n/u));

    if (Array.head(lines).pipe(Option.getOrUndefined) !== FENCE) {
      return Option.none<string>();
    }

    const header = Array.takeWhile(Array.drop(lines, 1), (line) => {
      return line !== FENCE;
    });

    return Array.findFirst(header, (line) => {
      return lineValue(field, line);
    });
  };
};
