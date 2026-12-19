import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Path } from 'effect';

import { configPolicies } from '#src/features/config/lib/config-loading.ts';
import { CENTRAL_GUARD_OPTIONS, CENTRAL_NOTICE_OPTIONS, extending, extendingFailure } from '#tests/helpers/extending-config.ts';
import { STAND_IN_CONSTRUCTORS } from '#tests/helpers/stand-in-constructors.ts';

layer(NodeServices.layer)('Config loading of an extending configuration', (it) => {
  it.effect('keeps every Policy of the extended configuration and adds the local ones after them', () => {
    return Effect.gen(function* () {
      const policies = yield* extending([
        {
          id: 'local-guard',
          options: {
            deny: ['rm -rf'],
          },
          use: 'deny-commands',
        },
      ]);

      assert.deepStrictEqual(
        Array.map(policies, (policy) => {
          return policy.id;
        }),
        ['guard', 'notice', 'local-guard'],
      );
    });
  });

  it.effect('lets a local entry tighten a Policy: deny more, close its fail mode, wait longer', () => {
    return Effect.gen(function* () {
      const policies = yield* extending([
        {
          failMode: 'closed',
          id: 'notice',
          options: {
            text: 'Use the central rules',
          },
          timeoutMillis: 5000,
          use: 'notice',
        },
        {
          id: 'guard',
          options: {
            deny: ['git push', 'kubectl apply', 'kubectl delete'],
          },
          use: 'deny-commands',
        },
      ]);

      assert.deepStrictEqual(
        Array.map(policies, (policy) => {
          return [policy.id, policy.failMode, Duration.toMillis(policy.timeout)];
        }),
        [
          ['guard', 'closed', 2000],
          ['notice', 'closed', 5000],
        ],
      );
    });
  });

  it.effect('refuses a local entry that allows what the extended configuration denies, naming the loosening', () => {
    return Effect.gen(function* () {
      const failure = yield* extendingFailure([
        {
          id: 'guard',
          options: {
            deny: ['git push'],
          },
          use: 'deny-commands',
        },
      ]);

      assert.strictEqual(failure._tag, 'ConfigLoosened');
      assert.include(failure.message, 'Policy guard no longer denies kubectl apply');
    });
  });

  it.effect('refuses a local entry that opens the fail mode of a closed Policy', () => {
    return Effect.gen(function* () {
      const failure = yield* extendingFailure([
        {
          failMode: 'open',
          id: 'guard',
          options: CENTRAL_GUARD_OPTIONS,
          use: 'deny-commands',
        },
      ]);

      assert.strictEqual(failure._tag, 'ConfigLoosened');
      assert.include(failure.message, 'Policy guard opens its fail mode');
    });
  });

  it.effect('refuses a local entry that shortens the timeout of an open Policy', () => {
    return Effect.gen(function* () {
      const failure = yield* extendingFailure([
        {
          id: 'notice',
          options: CENTRAL_NOTICE_OPTIONS,
          timeoutMillis: 10,
          use: 'notice',
        },
      ]);

      assert.strictEqual(failure._tag, 'ConfigLoosened');
      assert.include(failure.message, 'Policy notice shortens its timeout to 10ms while it fails open');
    });
  });

  it.effect('refuses a local entry that narrows where a Policy runs to a stack or a file', () => {
    return Effect.gen(function* () {
      const failure = yield* extendingFailure([
        {
          id: 'guard',
          options: CENTRAL_GUARD_OPTIONS,
          stack: 'node',
          use: 'deny-commands',
        },
        {
          id: 'notice',
          options: CENTRAL_NOTICE_OPTIONS,
          use: 'notice',
          whenFile: 'pnpm-lock.yaml',
        },
      ]);

      assert.strictEqual(failure._tag, 'ConfigLoosened');
      assert.include(failure.message, 'Policy guard narrows where it runs to stack node; Policy notice narrows where it runs to file pnpm-lock.yaml');
    });
  });

  it.effect('refuses a local entry that changes options its constructor cannot compare', () => {
    return Effect.gen(function* () {
      const failure = yield* extendingFailure([
        {
          id: 'notice',
          options: {
            text: 'Use the local rules',
          },
          use: 'notice',
        },
      ]);

      assert.strictEqual(failure._tag, 'ConfigLoosened');
      assert.include(failure.message, 'Policy notice changes options its constructor cannot compare');
    });
  });

  it.effect('blames the extended configuration for central options that do not decode, not the file that overrides them', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const failure = yield* extendingFailure(
        [
          {
            id: 'guard',
            options: CENTRAL_GUARD_OPTIONS,
            use: 'deny-commands',
          },
        ],
        {
          policies: [
            {
              id: 'guard',
              options: {
                deny: 5,
              },
              use: 'deny-commands',
            },
          ],
        },
      );

      assert.strictEqual(failure._tag, 'ConfigInvalid');
      assert.include(failure.message, 'central');
      assert.include(failure.message, 'the options of guard do not decode');
      assert.include(failure.fix, path.join('central', 'harness.config.json'));
    });
  });

  it.effect('refuses a local entry that replaces a Policy with another constructor', () => {
    return Effect.gen(function* () {
      const failure = yield* extendingFailure([
        {
          id: 'guard',
          options: {
            text: 'Nothing is denied',
          },
          use: 'notice',
        },
      ]);

      assert.strictEqual(failure._tag, 'ConfigLoosened');
      assert.include(failure.message, 'Policy guard is replaced instead of tightened');
      assert.include(failure.fix, 'may only add Policies, narrow their allows, close their fail modes');
    });
  });

  it.effect('lets the agent edit both files of a configuration that loosens the one it extends', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const failure = yield* extendingFailure([
        {
          failMode: 'open',
          id: 'guard',
          options: CENTRAL_GUARD_OPTIONS,
          use: 'deny-commands',
        },
      ]);

      assert.deepStrictEqual(
        Array.map(failure.files, (file) => {
          return path.basename(path.dirname(file));
        }),
        ['repository', 'central'],
      );
    });
  });

  it.effect('refuses an extend chain that comes back to a configuration it already loaded', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'a/harness.config.json': {
          extend: '../b/harness.config.json',
          policies: [],
        },
        'b/harness.config.json': {
          extend: '../a/harness.config.json',
          policies: [],
        },
      });

      const failure = yield* configPolicies(STAND_IN_CONSTRUCTORS, path.join(root, 'a', 'harness.config.json')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigInvalid');
      assert.include(failure.message, 'its `extend` chain comes back to itself');
    });
  });

  it.effect('reports an extended configuration that does not load, letting the agent edit every file of the chain', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'repository/harness.config.json': {
          extend: '../central/harness.config.json',
          policies: [],
        },
      });

      const failure = yield* configPolicies(STAND_IN_CONSTRUCTORS, path.join(root, 'repository', 'harness.config.json')).pipe(Effect.flip);

      assert.deepStrictEqual([failure._tag, failure.files], ['ConfigUnloadable', [path.join(root, 'repository', 'harness.config.json'), path.join(root, 'central', 'harness.config.json')]]);
    });
  });
});
