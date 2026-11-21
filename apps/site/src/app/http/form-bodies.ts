import { ValidationError } from '@studio/shared/model/studio-failures.ts';
import { Effect, Schema } from 'effect';

/**
 * The decoder of one kind of submitted form, built once for its schema; any mismatch is reported as one validation
 * error.
 */
export const formDecoder = <Form>(schema: Schema.Codec<Form, FormData>) => {
  const decode = Schema.decodeEffect(schema);

  return (form: FormData) => {
    return Effect.mapError(decode(form), () => {
      return ValidationError.make({ message: 'Invalid Studio form' });
    });
  };
};
