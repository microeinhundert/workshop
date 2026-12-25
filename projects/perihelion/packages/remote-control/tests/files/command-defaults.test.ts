import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Order, pipe, Result, Schema, String, Tuple } from 'effect';

import { STAGE_FUNCTIONS } from '#src/shared/api/stage-functions.ts';
import { placedFields } from '#src/shared/model/stage-field.ts';
import { requireStageFields } from '#src/shared/model/stage-fields.ts';
import { requireCommandInitials } from '#tests/helpers/cpp-fields.ts';
import { stageSources } from '#tests/helpers/stage-sources.ts';

/**
 * A field of a command, by its path, with the value the stage takes for it where a request leaves it out.
 */
type Fallback = readonly [path: string, value: Schema.Json];

/**
 * The one default of the C++ no request can rest on: the guard refuses a laser entry that names no projector, which
 * would program projector 0.
 */
const REFUSED_WITHOUT = 'SetLasers.Command.Lasers[].Index';

/**
 * Whether a path leads to a channel of a colour: the stage takes 0 for one left out, which the reference says of every
 * colour at once and the client never writes.
 */
const isChannel = (path: string) => {
  return Array.some(['.R', '.G', '.B'], (channel) => {
    return String.endsWith(path, channel);
  });
};

/**
 * Reads a default of the C++ that is a number or a yes or no.
 */
const decodeJson = Schema.decodeOption(Schema.fromJsonString(Schema.Json));

/**
 * A default of the C++ as a request writes the value: a number, a yes or no, or an enumerator by its own name.
 */
const requestValue = (initial: string): Schema.Json => {
  return Option.getOrElse(decodeJson(initial), () => {
    return pipe(initial, String.replace(/^EPerihelion\w+::/u, ''));
  });
};

/**
 * Fallbacks by their paths' order.
 */
const BY_PATH = Order.mapInput(Order.String, ([path]: Fallback) => {
  return path;
});

layer(NodeServices.layer)('The defaults the client’s schemas give the commands’ fields', (it) => {
  it.effect('are the values the stage’s structs start with, field for field', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;

      const commands = Array.filter(STAGE_FUNCTIONS, ({ takes }) => {
        return Option.isSome(takes);
      });

      const stage = yield* pipe(
        Array.map(commands, ({ name }) => {
          return requireCommandInitials(sources.commandStructs, name);
        }),
        Result.all,
        Effect.fromResult,
      );

      const client = yield* pipe(
        Array.map(commands, ({ name, takes }) => {
          return Result.map(requireStageFields(Option.getOrThrow(takes)), (fields) => {
            return placedFields(fields, `${name}.Command`);
          });
        }),
        Result.all,
        Effect.fromResult,
      );

      const initials = Array.map(Array.flatten(stage), ({ initial, path }): Fallback => {
        return Tuple.make(path, requestValue(initial));
      });

      const rested = Array.filter(initials, ([path]) => {
        return path !== REFUSED_WITHOUT && !isChannel(path);
      });

      const fallbacks = Array.flatMap(Array.flatten(client), ({ field, path }) => {
        return Array.map(Option.toArray(field.fallback), (value): Fallback => {
          return Tuple.make(path, value);
        });
      });

      assert.lengthOf(rested, 9);
      assert.deepStrictEqual(Array.sort(fallbacks, BY_PATH), Array.sort(rested, BY_PATH));
    });
  });
});
