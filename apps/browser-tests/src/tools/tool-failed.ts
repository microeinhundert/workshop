import { Runtime, Schema, String } from 'effect';

/**
 * A tool the CLI runs (the Site's dev server, the seeding, the browser, the encoder) could not do its work; `output`
 * holds what it last printed. The CLI prints the failure itself (`toolFailureText`), so the runtime does not
 * log it a second time.
 */
export class ToolFailed extends Schema.TaggedError<ToolFailed, { readonly brand: unique symbol }>()('ToolFailed', {
  message: Schema.String,
  output: Schema.String,
}) {
  /**
   * Tells the runtime not to log the failure: the CLI has printed it.
   */
  override readonly [Runtime.errorReported] = false;
}

/**
 * What a person reads when a tool failed: the reason, then what the tool printed, when it printed anything.
 */
export const toolFailureText = ({ message, output }: ToolFailed) => {
  if (String.isEmpty(String.trim(output))) {
    return message;
  }

  return `${message}\n\n${output}`;
};
