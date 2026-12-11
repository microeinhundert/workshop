import { Exit, Option, Struct } from 'effect';

/**
 * The tag of the typed failure an exit ended with, none where it succeeded, died or was interrupted.
 */
export const failureTagOf = (
  exit: Exit.Exit<
    unknown,
    {
      readonly _tag: string;
    }
  >,
) => {
  return Exit.findErrorOption(exit).pipe(Option.map(Struct.get('_tag')));
};
