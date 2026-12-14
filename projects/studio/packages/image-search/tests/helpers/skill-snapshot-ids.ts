import { Array, Function, Option, pipe, String } from 'effect';

/**
 * The start of a heading of the section's level, which ends the section.
 */
const NEXT_SECTION = '\n## ';

/**
 * The heading of the skill's section on snapshot IDs.
 */
const SECTION = '## Snapshot IDs';

/**
 * The provider names the skill's table starts its rows with.
 */
const PROVIDER_NAMES = ['Commons', 'Flickr', 'Openverse'];

/**
 * What a table row of the skill claims: the IDs it gives as examples, the IDs it reads out of a message, and the texts
 * it says are no ID.
 */
interface RowClaims {
  readonly examples: readonly string[];
  readonly nonIds: readonly string[];
  readonly read: readonly string[];
}

/**
 * The code spans of a text.
 */
const codeSpans = (text: string) => {
  return pipe(
    text,
    String.matchAll(/`([^`]+)`/gu),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Array.drop(match, 1);
    }),
  );
};

/**
 * The trimmed cell of a table row at an index, empty where the row has none.
 */
const cellAt = (cells: readonly string[], index: number) => {
  return pipe(cells, Array.get(index), Option.getOrElse(Function.constant('')));
};

/**
 * What a line of the skill claims, none for a line that is no table row: a provider row gives an example, a row
 * that starts "Scene" reads an ID, and a row that starts "No snapshot ID" names texts that are none.
 */
const claimsOfLine = (line: string): RowClaims => {
  const cells = pipe(line, String.split('|'), Array.drop(1), Array.map(String.trim));

  const none: RowClaims = {
    examples: [],
    nonIds: [],
    read: [],
  };

  if (Array.contains(PROVIDER_NAMES, cellAt(cells, 0))) {
    return {
      ...none,
      examples: codeSpans(cellAt(cells, 2)),
    };
  }

  if (pipe(cellAt(cells, 1), String.startsWith('Scene `'))) {
    return {
      ...none,
      read: codeSpans(cellAt(cells, 1)),
    };
  }

  if (pipe(cellAt(cells, 1), String.startsWith('No snapshot ID'))) {
    return {
      ...none,
      nonIds: codeSpans(cellAt(cells, 0)),
    };
  }

  return none;
};

/**
 * The claims of every row of the skill's section on snapshot IDs, which ends at the next heading of its level or with
 * the document.
 */
export const claimsOf = (markdown: string) => {
  const claims = pipe(markdown, String.split(SECTION), Array.lastNonEmpty, String.split(NEXT_SECTION), Array.headNonEmpty, String.split('\n'), Array.map(claimsOfLine));

  return {
    examples: Array.flatMap(claims, (claim) => {
      return claim.examples;
    }),
    nonIds: Array.flatMap(claims, (claim) => {
      return claim.nonIds;
    }),
    read: Array.flatMap(claims, (claim) => {
      return claim.read;
    }),
  };
};
