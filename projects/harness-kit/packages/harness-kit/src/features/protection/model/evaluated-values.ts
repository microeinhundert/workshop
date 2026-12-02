import { type Word, wordValue } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, Record } from 'effect';

import { type Binding, bindingsOf, holdsAt } from '#src/features/protection/model/line-bindings.ts';
import type { Variables } from '#src/features/protection/model/line-variables.ts';

/**
 * The variables bash keeps as numbers of its own, which hold no text a command could hide in.
 */
const SHELL_NUMBERS = ['BASHPID', 'COLUMNS', 'EPOCHREALTIME', 'EPOCHSECONDS', 'EUID', 'HISTCMD', 'LINENO', 'LINES', 'OPTIND', 'PPID', 'RANDOM', 'SECONDS', 'SRANDOM', 'UID'];

/**
 * Whether a word is text as written, with no expansion.
 */
const isLiteralWord = (word: Word) => {
  return Option.isSome(wordValue(word, Function.constant(Option.none())));
};

/**
 * Whether a binding leaves a value the line holds: a plain assignment or a `for` list of literal words, or a number.
 */
const holdsLiteral = (binding: Binding) => {
  return Match.value(binding.kind).pipe(
    Match.when('number', Function.constTrue),
    Match.whenOr('list', 'value', () => {
      return Array.every(binding.words, isLiteralWord);
    }),
    Match.when('unknown', Function.constFalse),
    Match.exhaustive,
  );
};

/**
 * Whether the line gives the value of a variable bash evaluates at an offset of its script (as arithmetic, a name, a
 * prompt or code), so that a guard can read what it runs: one of bash's own numbers, a variable of the hook's
 * environment (`trusted`) the script does not bind, or one every binding of which leaves a literal value or a number
 * and one of which sets it before the offset, whatever ran in between (`holdsAt`). The counterpart, for evaluated text,
 * of a resolved write target (`requireWordValue`, `write-resolution.ts`): any other variable, set by `read`, a loop
 * over unknown words, a substitution or an earlier call, leaves the text unresolved.
 */
export const evaluationKnown = (bindings: readonly Binding[], trusted: Variables) => {
  return (name: string, offset: number) => {
    if (Array.contains(SHELL_NUMBERS, name)) {
      return true;
    }

    const found = bindingsOf(bindings, name);

    if (Array.isReadonlyArrayEmpty(found)) {
      return Record.has(trusted, name);
    }

    if (!Array.every(found, holdsLiteral)) {
      return false;
    }

    return Array.some(found, (binding) => {
      return binding.defines && holdsAt(binding, offset);
    });
  };
};
