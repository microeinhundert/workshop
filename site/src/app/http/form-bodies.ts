import { Effect, Schema } from 'effect';

import { ValidationError } from '@/shared/model/studio-failures';

/**
 * Decodes a submitted form through its schema, reporting any mismatch as one validation error.
 */
export const decodeForm = <Form>(schema: Schema.Codec<Form, FormData>, form: FormData) => {
  return Schema.decodeEffect(schema)(form).pipe(
    Effect.mapError(() => {
      return ValidationError.make({ message: 'Invalid Studio form' });
    }),
  );
};
