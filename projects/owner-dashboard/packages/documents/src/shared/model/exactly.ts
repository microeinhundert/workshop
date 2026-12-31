import { Effect, type Predicate, Schema, SchemaGetter } from 'effect';

import { IsExact } from '#src/shared/model/is-exact.ts';

/**
 * A text the page puts up with in any form, and a writer only stores in the right one. The message says which that is.
 */
export const exactly = (isRight: Predicate.Predicate<string>, message: string) => {
  return Schema.String.pipe(
    Schema.decode({
      decode: SchemaGetter.checkEffect((text: string) => {
        return Effect.map(IsExact, (isExact) => {
          if (isExact && !isRight(text)) {
            return message;
          }

          return true;
        });
      }),
      encode: SchemaGetter.passthrough(),
    }),
  );
};
