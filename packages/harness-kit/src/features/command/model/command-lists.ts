import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, pipe, Predicate } from 'effect';

import { startsWithWords, toolNames, wordsOf } from '#src/features/command/model/command-call.ts';
import type { CommandTable } from '#src/features/command/model/command-table.ts';

/**
 * The item that matches every command.
 */
const EVERY_COMMAND = '*';

/**
 * Whether a list item matches a command's words: its words are a prefix of them (`rollout status` matches `rollout
 * status web`), and `*` matches every command.
 */
export const matchesItem = (words: readonly string[]) => {
  return (item: string) => {
    if (item === EVERY_COMMAND) {
      return true;
    }

    return startsWithWords(words, wordsOf(item));
  };
};

/**
 * The first item of a list that matches a command's words.
 */
export const matchingItem = (items: readonly string[], words: readonly string[]) => {
  return Array.findFirst(items, matchesItem(words));
};

/**
 * The allow items a user's override file adds to the table: for a table with a tool, its lines that start with the
 * tool or an alias (`kubectl frobnicate`), without that word; for a table without one, every line. Any other line names
 * another tool, or nothing, and adds nothing.
 */
export const overrideItems = (table: CommandTable, lines: readonly string[]) => {
  if (Predicate.isUndefined(table.tool)) {
    return lines;
  }

  return Array.flatMap(lines, (line) => {
    const words = wordsOf(line);

    return pipe(
      Array.head(words),
      Option.filter((first) => {
        return Array.contains(toolNames(table), programName(first)) && words.length > 1;
      }),
      Option.as(pipe(words, Array.drop(1), Array.join(' '))),
      Option.toArray,
    );
  });
};
