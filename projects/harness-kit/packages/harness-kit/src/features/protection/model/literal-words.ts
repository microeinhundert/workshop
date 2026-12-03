import { allPipelines, commandWords, type Script, type Word, wordText } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Predicate, Result } from 'effect';

import { wordExpands } from '#src/features/protection/model/code-constructs.ts';

/**
 * A `$` or a backtick, which makes the text of an argument read like an expansion once its quotes are gone.
 */
const EXPANSION_SIGN = /[$`]/u;

/**
 * Every word of the given scripts, the scripts they nest included.
 */
const scriptWords = (scripts: readonly Script[]): readonly Word[] => {
  return Array.flatMap(scripts, (script) => {
    return Array.flatMap(allPipelines(script), (pipeline) => {
      return Array.flatMap(
        Array.filter(pipeline.commands, (command) => {
          return !Predicate.isTagged(command, 'FunctionDefinition');
        }),
        commandWords,
      );
    });
  });
};

/**
 * The texts of the words that expand something (`expanding`) or that expand nothing.
 */
const wordTexts = (words: readonly Word[], expanding: boolean) => {
  return Array.filterMap(words, (word) => {
    if (wordExpands(word) !== expanding) {
      return Result.failVoid;
    }

    return Result.succeed(wordText(word));
  });
};

/**
 * The argument texts that read like an expansion (`$NAME$`, `$(x)`) but that no word of the scripts expands: each is
 * written in single quotes (or escaped) in every word that holds it, so the shell passes it on as it is. The walk gives
 * a command's arguments as text with the quotes removed, which cannot tell `'$d'` from `$d`; a text that one word
 * quotes and another expands stays an expansion.
 */
export const literalExpansionTexts = (scripts: readonly Script[]): readonly string[] => {
  const words = scriptWords(scripts);

  const expanded = wordTexts(words, true);
  const quoted = wordTexts(words, false);

  return Array.filter(Array.dedupe(quoted), (text) => {
    return EXPANSION_SIGN.test(text) && !Array.contains(expanded, text);
  });
};
