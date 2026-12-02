import { Effect, Schema } from 'effect';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * The decoder of one kind of submitted form, built once for its schema; any mismatch is reported as one validation
 * error.
 */
export const formDecoder = <Form>(schema: Schema.Codec<Form, FormData>) => {
  const decode = Schema.decodeEffect(schema);

  return (form: FormData) => {
    return Effect.mapError(decode(form), (cause) => {
      return ValidationError.make({
        cause,
        message: 'Invalid Studio form',
      });
    });
  };
};
