import { type ArgumentGrammar, argumentGrammar, readArguments } from '@microeinhundert/harness-kit-shell-syntax';

/**
 * The grammar of a program whose options are not known: every dashed word is an option without a value, so every other
 * word is an operand.
 */
export const UNKNOWN_OPTIONS = argumentGrammar([]);

/**
 * The operands of a command: its arguments that are no options, nor the value of an option its grammar says takes one,
 * every one after `--`.
 */
export const operandsOf = (args: readonly string[], grammar: ArgumentGrammar = UNKNOWN_OPTIONS) => {
  return readArguments(args, grammar).operands;
};
