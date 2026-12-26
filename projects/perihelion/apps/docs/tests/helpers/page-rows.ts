import { Array, Function, Option, pipe, Predicate, String } from 'effect';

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
 * The row of the field at a path in the first of the sections that has one.
 */
const rowIn = (sections: readonly string[], name: string) => {
  const field = String.replace(name, '[]', '');
  const isRow = String.startsWith(`| \`${field}\` |`);

  return pipe(sections, Array.flatMap(String.split('\n')), Array.findFirst(isRow));
};

/**
 * A page's parts, each from its heading on.
 */
const partsOf = String.split(/\n(?=###? )/u);

/**
 * The parts of a section that tell of a kind: its own table, and the one before all of them, which all kinds share.
 */
const kindParts = (section: string, kind: string) => {
  const [shared, ...own] = String.split(section, /\n(?=#### )/u);

  return [...Array.filter(own, String.startsWith(`#### \`${kind}\`\n`)), shared];
};

/**
 * The row a reference page has for the field at a path in a request or an answer (`.Rails[].Index`), by its place: in
 * the table of the group that holds it, since fields of one name stand in more than one group. A command that answers
 * more than itself has two tables of its own fields, what it takes and what it answers. A field of one kind of the
 * group has its row in the kind's own table, or in the one all kinds share.
 */
export const rowAt = (text: string, path: string, kind: Option.Option<string> = Option.none()) => {
  const names = String.split(path, '.');
  const group = pipe(Array.initNonEmpty(names), Array.drop(1), Array.join('.'));
  const isSection = String.isEmpty(group) ? holdsOwnFields : isSectionOf(group);
  const sections = Array.filter(partsOf(text), isSection);

  const tables = Option.match(kind, {
    onNone: Function.constant(sections),
    onSome: (name) => {
      return Array.flatMap(sections, (section) => {
        return kindParts(section, name);
      });
    },
  });

  return rowIn(tables, Array.lastNonEmpty(names));
};

/**
 * The row a reference page has for the field at a path below a channel (`.Phaser.Beats`), in the section all channels
 * share.
 */
export const channelRowAt = (text: string, path: string) => {
  const names = String.split(path, '.');
  const group = pipe(Array.initNonEmpty(names), Array.drop(1), Array.join('.'));
  const isSection = String.isEmpty(group) ? String.startsWith('### Channels') : isSectionOf(group);

  return rowIn(Array.filter(partsOf(text), isSection), Array.lastNonEmpty(names));
};
