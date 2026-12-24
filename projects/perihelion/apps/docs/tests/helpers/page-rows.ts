import { Array, pipe, Predicate, String } from 'effect';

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
 * the table of the group that holds it, since fields of one name stand in more than one group. A command that answers
 * more than itself has two tables of its own fields, what it takes and what it answers.
 */
export const rowAt = (text: string, path: string) => {
  const names = String.split(path, '.');
  const group = pipe(Array.initNonEmpty(names), Array.drop(1), Array.join('.'));
  const isSection = String.isEmpty(group) ? holdsOwnFields : isSectionOf(group);
  const sections = Array.filter(String.split(text, /\n(?=###? )/u), isSection);
  const isRow = String.startsWith(`| \`${Array.lastNonEmpty(names)}\` |`);

  return pipe(sections, Array.flatMap(String.split('\n')), Array.findFirst(isRow));
};
