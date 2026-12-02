import { Array, Result, Schema } from 'effect';

import { type Command, type Pipeline, type Script, SimpleCommand, type Word } from '#src/features/syntax/model/syntax-tree.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * The pipelines of a script's statements, flattened.
 */
const pipelinesOf = (script: Script): readonly Pipeline[] => {
  return Array.flatMap(script.statements, ({ body }) => {
    return body.pipelines;
  });
};

/**
 * The commands of a script's pipelines, flattened.
 */
export const commandsOf = (script: Script): readonly Command[] => {
  return Array.flatMap(pipelinesOf(script), ({ commands }) => {
    return commands;
  });
};

/**
 * The texts of some words.
 */
export const textsOf = (words: readonly Word[]) => {
  return Array.map(words, wordText);
};

/**
 * The words of each of a script's simple commands.
 */
export const simpleCommandWords = (script: Script) => {
  return Array.filterMap(commandsOf(script), (command) => {
    if (Schema.is(SimpleCommand)(command)) {
      return Result.succeed(command.words);
    }

    return Result.failVoid;
  });
};

/**
 * The words of each of a script's simple commands, as text.
 */
export const simpleCommandTexts = (script: Script) => {
  return Array.map(simpleCommandWords(script), textsOf);
};
