import { Array, Option, pipe, Predicate, String } from 'effect';

/**
 * Whether a part of a page holds the table of a command's or an answer's own fields.
 */
const holdsOwnFields: Predicate.Predicate<string> = Predicate.and(String.startsWith('## '), String.includes('| Field |'));

/**
 * Whether a part of a page is the section of the group at a path (`Cue.Cue`), which may name others that hold the same
 * fields. The values a field may be have a section by its name too, which is not one.
 */
const isSectionOf = (group: string) => {
  return (section: string) => {
    const heading = Array.headNonEmpty(String.split(section, '\n'));

    return pipe(heading, String.startsWith('### `')) && pipe(heading, String.includes(`\`${group}\``));
  };
};

/**
 * The row a reference page has for the field at a path in a request or an answer (`.Rails[].Index`), by its place: in
 * the table of the group that holds it, since fields of one name stand in more than one group.
 */
export const rowAt = (text: string, path: string) => {
  const names = String.split(path, '.');
  const group = pipe(Array.initNonEmpty(names), Array.drop(1), Array.join('.'));
  const isSection = String.isEmpty(group) ? holdsOwnFields : isSectionOf(group);
  const section = Array.findFirst(String.split(text, /\n(?=###? )/u), isSection);
  const isRow = String.startsWith(`| \`${Array.lastNonEmpty(names)}\` |`);

  return pipe(section, Option.map(String.split('\n')), Option.flatMap(Array.findFirst(isRow)));
};
