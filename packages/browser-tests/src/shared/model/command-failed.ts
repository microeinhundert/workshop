import { ToolFailed } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

/**
 * A failure of the platform or of a decoding that a command cannot recover from, as a tool failure a person reads
 * once instead of a raw cause.
 */
export const commandFailed = (command: string) => {
  return (cause: { readonly message: string }) => {
    return Effect.fail(
      ToolFailed.make({
        message: `${command} could not finish: ${cause.message}`,
        output: '',
      }),
    );
  };
};
