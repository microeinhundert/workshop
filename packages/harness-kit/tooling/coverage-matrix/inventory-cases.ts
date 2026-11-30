import { Array, Function, Option, pipe, Predicate, Result, String } from 'effect';

/**
 * An entry of the reference harness's inventory (a `###` section of one of its files): the file, the heading and the
 * edge cases its tests prove, each as the path of list items that leads to it.
 */
export interface InventoryEntry {
  readonly cases: readonly string[];
  readonly heading: string;
  readonly inventory: string;
}

/**
 * A list item below an entry's edge cases: its indentation and its text, continuation lines included.
 */
interface ListItem {
  readonly indent: number;
  readonly text: string;
}

/**
 * Where a new section starts: a heading of the first, second or third level.
 */
const SECTION_START = /^(?=#{1,3} )/mu;

/**
 * The heading of an inventory entry.
 */
const ENTRY_HEADING = /^### (?<heading>.+)$/u;

/**
 * The field that lists an entry's edge cases, with any text that follows its label on the same line.
 */
const EDGE_CASES_FIELD = /^- \*\*Edge cases covered[^*]*\*\*(?<inline>.*)$/u;

/**
 * A list item: its indentation and its text.
 */
const LIST_ITEM = /^(?<indent> *)- (?<text>.*)$/u;

/**
 * What sits between a field's label and its text.
 */
const INLINE_LEAD = /^[\s:]+/u;

/**
 * Joins the list items on the path to an edge case.
 */
export const CASE_PATH_SEPARATOR = ' > ';

/**
 * Whether a line still belongs to the field above it: a blank line or an indented one.
 */
const belongsToField = (line: string) => {
  return String.isEmpty(String.trim(line)) || pipe(line, String.startsWith(' '));
};

/**
 * Adds a line of the edge-case field to the list items read so far: a new item, or the continuation of the last one.
 */
const readListLine = (items: readonly ListItem[], line: string): readonly ListItem[] => {
  const item = LIST_ITEM.exec(line)?.groups;

  if (Predicate.isNotUndefined(item)) {
    return Array.append(items, {
      indent: String.length(item.indent ?? ''),
      text: item.text ?? '',
    });
  }

  return Option.match(Array.last(items), {
    onNone: Function.constant(items),
    onSome: (last) => {
      return Array.append(Array.dropRight(items, 1), {
        indent: last.indent,
        text: `${last.text} ${String.trim(line)}`,
      });
    },
  });
};

/**
 * Each list item with the items it sits below: the path from the field's top level down to the item.
 */
const pathsOf = (items: readonly ListItem[]) => {
  return Array.drop(
    Array.scan(items, Array.empty<ListItem>(), (ancestors, item) => {
      return Array.append(
        Array.takeWhile(ancestors, (ancestor) => {
          return ancestor.indent < item.indent;
        }),
        item,
      );
    }),
    1,
  );
};

/**
 * Whether the list item at the given position has no items below it.
 */
const isLeafAt = (items: readonly ListItem[], index: number) => {
  return Option.match(Option.all([Array.get(items, index), Array.get(items, index + 1)]), {
    onNone: Function.constTrue,
    onSome: ([item, next]) => {
      return next.indent <= item.indent;
    },
  });
};

/**
 * The edge cases of a field's list items: each item with no items below it, named by its path.
 */
const leafCases = (items: readonly ListItem[]) => {
  return Array.filterMap(pathsOf(items), (path, index) => {
    if (!isLeafAt(items, index)) {
      return Result.failVoid;
    }

    const texts = Array.map(path, (ancestor) => {
      return ancestor.text;
    });

    return Result.succeed(Array.join(texts, CASE_PATH_SEPARATOR));
  });
};

/**
 * The edge cases a section lists below its edge-case field: the list's leaves, or the field's own text when it has no
 * list.
 */
const edgeCasesOf = (lines: readonly string[]) => {
  return pipe(
    Array.findFirstIndex(lines, (line) => {
      return EDGE_CASES_FIELD.test(line);
    }),
    Option.map((index) => {
      const inline = pipe(EDGE_CASES_FIELD.exec(lines[index] ?? '')?.groups?.inline ?? '', String.replace(INLINE_LEAD, ''));
      const fieldLines = pipe(lines, Array.drop(index + 1), Array.takeWhile(belongsToField));
      const items = Array.reduce(fieldLines, Array.empty<ListItem>(), readListLine);

      if (Array.isReadonlyArrayEmpty(items)) {
        return Array.filter([inline], String.isNonEmpty);
      }

      return leafCases(items);
    }),
    Option.getOrElse(() => {
      return Array.empty<string>();
    }),
  );
};

/**
 * The entries of one inventory file, in the order it lists them. A section that is not a `###` entry, such as a file's
 * title or a `##` part, belongs to no entry.
 */
export const inventoryEntries = (inventory: string, text: string): readonly InventoryEntry[] => {
  return Array.filterMap(String.split(text, SECTION_START), (section) => {
    const lines = String.split(section, '\n');
    const heading = ENTRY_HEADING.exec(Array.headNonEmpty(lines))?.groups?.heading;

    if (Predicate.isUndefined(heading)) {
      return Result.failVoid;
    }

    return Result.succeed({
      cases: edgeCasesOf(lines),
      heading,
      inventory,
    });
  });
};
