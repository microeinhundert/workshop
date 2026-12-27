import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, pipe, Predicate, Record, Result, Schema, String } from 'effect';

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

/**
 * What an entry that leaves an option out gets, for the options whose default is one value whatever the project is.
 */
const FIXED_DEFAULTS = {
  'codegraph.bin': 'node_modules/.bin/codegraph',
  'codegraph.context': true,
  'codegraph.deadlineMillis': 6000,
  'codegraph.debounceMillis': 60_000,
  'codegraph.syncAtStop': false,
  'external.timeoutMillis': 10_000,
  'format-on-edit.deadlineMillis': 10_000,
  'format-on-edit.shellWrites': false,
  'format-on-edit.shellWritesLimit': 50,
  'keep-awake.rearmOnStopBlock': true,
  'plugin-freshness.deadlineMillis': 6000,
  'references.kinds': ['hash_number', 'owner_repo_number', 'pr_word_number', 'tracker_key'],
  'rules.deadlineMillis': 6000,
  'rules.target': '.claude/rules/harness',
  'toolchain.deadlineMillis': 6000,
  'toolchain.overrideEnv': 'HARNESS_ALLOW_ENV_SKEW',
  'toolchain.pins': [],
  'toolchain.required': [],
  'work-saved.remote': 'origin',
  'work-saved.require': ['committed', 'pushed'],
  'work-saved.skipStates': ['cherry-pick', 'merge', 'rebase', 'revert'],
  'workspace-links.deadlineMillis': 6000,
  'worktree-health.deadlineMillis': 6000,
  'worktree-health.lowDisk': '10 GiB',
  'worktree-health.measureMillis': 4000,
  'worktree-health.worktreesFolder': '.claude/worktrees',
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
        return Array.contains(['keep-awake.command', 'status-sync.branchKey'], option);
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
          ['status-sync.branchKey', '^[^/]+/([a-z]+-[0-9]+)'],
        ],
      );
    });
  });

  it.effect('gives each option of a built-in Policy with a fixed default that default, as an entry would write it', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      const options = yield* Effect.forEach(reference.policies, policyOptions, {
        concurrency: 1,
      }).pipe(Effect.map(Array.flatten));

      const given = Record.fromEntries(
        Array.map(options, ({ docs, option }) => {
          return [option, defaultOf(docs)];
        }),
      );

      assert.deepInclude(given, FIXED_DEFAULTS);
    });
  });

  it.effect('says no default in the words of an option, which its default column gives', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      const options = yield* Effect.forEach(reference.policies, policyOptions, {
        concurrency: 1,
      }).pipe(Effect.map(Array.flatten));

      const repeated = Array.filterMap(options, ({ docs, option }) => {
        return Result.liftPredicate(
          option,
          () => {
            return Predicate.hasProperty(docs, 'default') && pipe(docs.description ?? '', String.includes('when absent'));
          },
          Function.constVoid,
        );
      });

      assert.deepStrictEqual(repeated, []);
    });
  });

  it.effect('gives the defaults of what the stop checks that judge a change share, those inside `output` too', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      const options = yield* Effect.forEach(reference.policies, policyOptions, {
        concurrency: 1,
      }).pipe(Effect.map(Array.flatten));

      const shared = Array.filterMap(options, ({ docs, option }) => {
        return Result.liftPredicate(
          [option, defaultOf(docs)],
          () => {
            return Array.contains(['lint-on-stop.diffBase', 'lint-on-stop.output', 'lint-on-stop.when', 'stop-command.diffBase', 'stop-command.output', 'stop-command.when'], option);
          },
          Function.constVoid,
        );
      });

      assert.deepStrictEqual(shared, [
        ['stop-command.diffBase', ['session-start']],
        [
          'stop-command.output',
          {
            maxLineChars: 300,
            maxLines: 120,
          },
        ],
        ['stop-command.when', 'touched'],
        ['lint-on-stop.diffBase', ['session-start']],
        [
          'lint-on-stop.output',
          {
            maxLineChars: 300,
            maxLines: 120,
          },
        ],
        ['lint-on-stop.when', 'touched'],
      ]);
    });
  });
});
