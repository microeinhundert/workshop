import { Effect, Schema } from 'effect';

import type { RouteArgs } from '#src/shared/model/route-args.ts';
import { RouteInputInvalid } from '#src/shared/model/route-failures.ts';
import type { RouteSchema } from '#src/shared/model/route-schema.ts';

/**
 * The failure of a part of a request that is not what the route takes.
 */
const invalid = (part: RouteInputInvalid['part']) => {
  return (cause: unknown) => {
    return RouteInputInvalid.make({
      cause,
      part,
    });
  };
};

/**
 * Makes the reader of the params of an address, such as `:id`, by their schema. Make it once, in a module constant.
 */
export const paramsOf = <Params extends RouteSchema>(params: Params) => {
  const decode = Schema.decodeUnknownEffect(params);

  return (args: RouteArgs): Effect.Effect<Params['Type'], RouteInputInvalid> => {
    return Effect.mapError(decode(args.params), invalid('params'));
  };
};

/**
 * Makes the reader of the search of an address, `?page=2`, by its schema. Make it once, in a module constant.
 */
export const searchOf = <Search extends RouteSchema>(search: Search) => {
  const decode = Schema.decodeEffect(Schema.fromURLSearchParams(search));

  return ({ url }: RouteArgs): Effect.Effect<Search['Type'], RouteInputInvalid> => {
    return Effect.mapError(decode(url.searchParams), invalid('search'));
  };
};

/**
 * Makes the reader of the form a request carries by its schema. A body that is no form is refused as a wrong field is.
 * Make it once, in a module constant.
 */
export const formOf = <Form extends RouteSchema>(form: Form) => {
  const decode = Schema.decodeEffect(Schema.fromFormData(form));

  return Effect.fnUntraced(function* ({ request }: RouteArgs) {
    const sent = yield* Effect.tryPromise({
      catch: invalid('form'),
      try: () => {
        return request.formData();
      },
    });

    return yield* Effect.mapError(decode(sent), invalid('form'));
  });
};
