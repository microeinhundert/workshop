import { Array, Function, Option, pipe, Record, String } from 'effect';

/**
 * Several values under each name.
 */
type Named<Value> = {
  readonly [Name in string]: readonly Value[];
};

/**
 * A table of a section: the heading it stands under, which names the kind whose fields it lists where it is a kind's
 * own, and its rows by their first cell.
 */
interface RowTable {
  readonly heading: string;
  readonly rows: Named<string>;
}

/**
 * A section of a page under the name of one of the groups whose fields it lists.
 */
interface GroupSection {
  readonly group: string;
  readonly tables: readonly RowTable[];
}

/**
 * The sections of a page by the group they tell of, read once for all the fields a check looks up in them.
 */
export type PageRows = Named<GroupSection>;

/**
 * The name of the sections a command or an answer lists its own fields in, which are in no group.
 */
const OWN = '';

/**
 * The name of the section all channels share, written as its heading so that no group is named like it.
 */
const CHANNELS = '### Channels';

/**
 * The first line of a part of a page.
 */
const headingOf = (part: string) => {
  return Array.headNonEmpty(String.split(part, '\n'));
};

/**
 * The names a line has in backticks, which are every second part of it.
 */
const quotedIn = (line: string) => {
  return Array.filter(String.split(line, '`'), (_, index) => {
    return index % 2 === 1;
  });
};

/**
 * The names a section is found by: those of the groups in its heading (`Cue.Cue`), which may be several that hold the
 * same fields. The values a field may be have a section by its name too, which is not one.
 */
const groupsOf = (section: string) => {
  const heading = headingOf(section);

  if (pipe(heading, String.startsWith('### `'))) {
    return quotedIn(heading);
  }

  if (pipe(heading, String.startsWith(CHANNELS))) {
    return [CHANNELS];
  }

  return Array.filter([OWN], () => {
    return pipe(heading, String.startsWith('## ')) && pipe(section, String.includes('| Field |'));
  });
};

/**
 * A part of a section as a table, its rows by their first cell.
 */
const tableOf = (part: string): RowTable => {
  const rows = Array.filter(String.split(part, '\n'), String.startsWith('| `'));

  return {
    heading: headingOf(part),
    rows: Array.groupBy(rows, (row) => {
      return Array.headNonEmpty(String.split(row, ' |'));
    }),
  };
};

/**
 * The rows of a page by the group, the kind and the field each is of.
 */
export const pageRows = (text: string): PageRows => {
  const sections = Array.flatMap(String.split(text, /\n(?=###? )/u), (section) => {
    const tables = Array.map(String.split(section, /\n(?=#### )/u), tableOf);

    return Array.map(groupsOf(section), (group): GroupSection => {
      return {
        group,
        tables,
      };
    });
  });

  return Array.groupBy(sections, ({ group }) => {
    return group;
  });
};

/**
 * The tables of a section that tell of a kind: its own, and the one before all of them, which all kinds share.
 */
const kindTables = ([shared, ...own]: readonly RowTable[], kind: string) => {
  const ofKind = Array.filter(own, ({ heading }) => {
    return heading === `#### \`${kind}\``;
  });

  return [...ofKind, ...Option.toArray(Option.fromUndefinedOr(shared))];
};

/**
 * The group that holds the field at a path (`Rails[]` for `.Rails[].Index`), and the field's own name.
 */
const placeOf = (path: string) => {
  const names = String.split(path, '.');

  return {
    group: pipe(Array.initNonEmpty(names), Array.drop(1), Array.join('.')),
    name: String.replace(Array.lastNonEmpty(names), '[]', ''),
  };
};

/**
 * The sections a page has of a group, in their order.
 */
const sectionsOf = (page: PageRows, group: string) => {
  return Option.getOrElse(Record.get(page, group), Function.constant([]));
};

/**
 * The row of a field in the first of the tables that has one.
 */
const rowIn = (tables: readonly RowTable[], name: string) => {
  return Array.findFirst(tables, ({ rows }) => {
    return Option.flatMap(Record.get(rows, `| \`${name}\``), Array.head);
  });
};

/**
 * The row a reference page has for the field at a path in a request or an answer (`.Rails[].Index`), by its place: in
 * the table of the group that holds it, since fields of one name stand in more than one group. A command that answers
 * more than itself has two tables of its own fields, what it takes and what it answers. A field of one kind of the
 * group has its row in the kind's own table, or in the one all kinds share.
 */
export const rowAt = (page: PageRows, path: string, kind: Option.Option<string> = Option.none()) => {
  const { group, name } = placeOf(path);

  const tables = Array.flatMap(sectionsOf(page, group), (section) => {
    return Option.match(kind, {
      onNone: Function.constant(section.tables),
      onSome: (own) => {
        return kindTables(section.tables, own);
      },
    });
  });

  return rowIn(tables, name);
};

/**
 * The row a reference page has for the field at a path below a channel (`.Phaser.Beats`), in the section all channels
 * share.
 */
export const channelRowAt = (page: PageRows, path: string) => {
  const { group, name } = placeOf(path);

  const sections = sectionsOf(page, String.isEmpty(group) ? CHANNELS : group);

  const tables = Array.flatMap(sections, (section) => {
    return section.tables;
  });

  return rowIn(tables, name);
};
