import { Array, Match, Struct } from 'effect';
import { CliError } from 'effect/cli';

/**
 * What a failed command line was refused for, each refusal by its message: none where its help alone answers it. A
 * failure of another kind gives its own message.
 */
export const refusalsOf = (failure: { readonly message: string }): readonly string[] => {
  return Match.value(failure).pipe(
    Match.when(Match.instanceOf(CliError.ShowHelp), ({ errors }) => {
      return Array.map(errors, Struct.get('message'));
    }),
    Match.orElse(({ message }) => {
      return [message];
    }),
  );
};
