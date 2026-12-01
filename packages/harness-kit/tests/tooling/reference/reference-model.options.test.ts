import { assert, layer } from '@effect/vitest';
import { Array, Effect, Predicate, Record, Schema, String } from 'effect';

import { REFERENCE_LAYER } from '#tooling/reference/reference-layer.ts';
import { type PolicyReference, referenceModel } from '#tooling/reference/reference-model.ts';

/**
 * What an option's JSON Schema says of it: its description and its default.
 */
const OptionDocsSchema = Schema.Struct({
  default: Schema.optionalKey(Schema.Json),
  description: Schema.optionalKey(Schema.String),
});

/**
 * What an option's JSON Schema says of it.
 */
type OptionDocs = typeof OptionDocsSchema.Type;

/**
 * Reads the options of an options JSON Schema with their descriptions and defaults.
 */
const decodeOptionSchemas = Schema.decodeUnknownEffect(
  Schema.Struct({
    properties: Schema.Record(Schema.String, OptionDocsSchema),
  }),
);

/**
 * The options of a built-in Policy, each named `<policy>.<option>` with what its JSON Schema says of it.
 */
const policyOptions = Effect.fnUntraced(function* (policy: PolicyReference) {
  const { properties } = yield* decodeOptionSchemas(policy.options);

  return Array.map(Record.toEntries(properties), ([name, docs]) => {
    return {
      docs,
      option: `${policy.name}.${name}`,
    };
  });
});

/**
 * The default an option's JSON Schema gives, or `none`.
 */
const defaultOf = (docs: OptionDocs) => {
  if (!Predicate.hasProperty(docs, 'default')) {
    return 'none';
  }

  return docs.default;
};

layer(REFERENCE_LAYER)('The reference of the options', (it) => {
  it.effect('describes every option of every built-in Policy, with the default an entry that leaves it out gets', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      const options = yield* Effect.forEach(reference.policies, policyOptions, {
        concurrency: 1,
      }).pipe(Effect.map(Array.flatten));

      const undescribed = Array.filter(options, ({ docs }) => {
        return String.isEmpty(docs.description ?? '');
      });

      const defaults = Array.filter(options, ({ option }) => {
        return Array.contains(['branch-name.forgeRemote', 'hook-bypass.disableEnvs', 'keep-awake.command', 'self-protection.config'], option);
      });

      assert.deepStrictEqual(
        Array.map(undescribed, ({ option }) => {
          return option;
        }),
        [],
      );
      assert.deepStrictEqual(
        Array.map(defaults, ({ docs, option }) => {
          return [option, defaultOf(docs)];
        }),
        [
          ['keep-awake.command', 'none'],
          ['self-protection.config', true],
          [
            'hook-bypass.disableEnvs',
            [
              {
                name: 'HUSKY',
                onlyIfExists: '.husky',
                value: '0',
              },
            ],
          ],
          ['branch-name.forgeRemote', 'origin'],
        ],
      );
    });
  });
});
