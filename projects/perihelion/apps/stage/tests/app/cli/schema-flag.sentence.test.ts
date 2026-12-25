import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Predicate, Schema, String } from 'effect';
import { Command, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { flagRefused } from '#tests/helpers/stage-runs.ts';

/**
 * A name whose check states only the message a person reads, no `expected`: one word.
 */
const Named = Schema.String.check(
  Schema.makeFilter(Predicate.not(String.includes(' ')), {
    message: 'a name of one word',
  }),
);

/**
 * A command whose one flag decodes its text with that check.
 */
const named = Command.make('named', {
  name: schemaFlag(Primitive.String, 'name', Named),
});

/**
 * Runs the command with the given arguments, its refusals left unprinted.
 */
const runNamed = Command.runWith(named, {
  renderErrors: false,
  version: '0.0.0',
});

layer(NodeServices.layer)('The sentence of a flag’s refusal', (it) => {
  it.effect('is the message of a check that states only its message', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runNamed(['--name', 'two words']));

      deepStrictEqual(
        failure,
        flagRefused(['named'], {
          expected: 'a name of one word',
          option: 'name',
          value: 'two words',
        }),
      );
    });
  });
});
