import { Array, Option, Predicate, String } from 'effect';

/**
 * The operands of a command: its arguments that are no options, every one after `--`.
 */
export const operandsOf = (args: readonly string[]) => {
  const end = Array.findFirstIndex(args, (arg) => {
    return arg === '--';
  });

  return Option.match(end, {
    onNone: () => {
      return Array.filter(args, Predicate.not(String.startsWith('-')));
    },
    onSome: (index) => {
      return [...Array.filter(Array.take(args, index), Predicate.not(String.startsWith('-'))), ...Array.drop(args, index + 1)];
    },
  });
};
