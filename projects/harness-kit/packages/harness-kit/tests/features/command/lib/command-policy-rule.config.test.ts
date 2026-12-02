import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, ConfigProvider, Context, Effect, Option } from 'effect';

import { configuredPolicies } from '#src/features/config/lib/policy-source.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import { providePolicy } from '#src/features/hook/model/policy.ts';
import { answerTo, bashIn, type SessionVariables } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A repository whose configuration screens package managers only where a `pnpm-lock.yaml` is, with a pnpm copy and a
 * Rails copy inside it, and kubectl with an override allow file in the home folder.
 */
const repository = temporaryDirectory({
  '.git/HEAD': 'ref: refs/heads/main\n',
  'harness.config.json': {
    policies: [
      {
        id: 'pnpm-only',
        options: {
          packageManager: 'pnpm',
          preset: 'package-manager',
        },
        use: 'command-policy',
        whenFile: 'pnpm-lock.yaml',
      },
      {
        id: 'kubectl',
        options: {
          preset: 'kubectl',
        },
        override: {
          allowFile: '~/allow.txt',
        },
        use: 'command-policy',
      },
    ],
  },
  'rails-copy/Gemfile': "source 'https://rubygems.org'\n",
  'web-copy/pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
});

/**
 * A home folder outside the repository, whose allow file adds `kubectl frobnicate`.
 */
const home = temporaryDirectory({
  'allow.txt': 'kubectl frobnicate\n',
});

/**
 * The configured Policies of the repository's configuration, in a session whose environment holds only the home folder
 * and the given variables (no `CLAUDE_PROJECT_DIR` unless given).
 */
const policiesIn = Effect.fnUntraced(function* (root: string, variables: SessionVariables) {
  const environment = ConfigProvider.fromUnknown({
    HOME: yield* home,
    ...variables,
  });

  const list = yield* configuredPolicies(BUILT_IN_CONSTRUCTORS, Option.some(`${root}/harness.config.json`)).pipe(Effect.provideService(ConfigProvider.ConfigProvider, environment));

  return HookPolicies.of({
    policies: Array.map(list.policies, (policy) => {
      return providePolicy(policy, Context.make(ConfigProvider.ConfigProvider, environment));
    }),
  });
});

layer(SESSION_STATE_LAYER)('The command Policy in a configuration', (it) => {
  it.effect('is inert in a Rails copy and blocks in a pnpm copy, the session folder deciding', () => {
    return Effect.gen(function* () {
      const root = yield* repository;

      const inRails = yield* policiesIn(root, {
        CLAUDE_PROJECT_DIR: `${root}/rails-copy`,
      });

      const inPnpm = yield* policiesIn(root, {
        CLAUDE_PROJECT_DIR: `${root}/web-copy`,
      });

      const answers = [yield* answerTo(inRails, bashIn(`${root}/rails-copy`, 'npm install')), yield* answerTo(inPnpm, bashIn(`${root}/web-copy`, 'npm install'))];

      assert.deepStrictEqual(answers[0], 'allowed');
      assert.include(answers[1], 'This repository uses pnpm');
    });
  });

  it.effect('lets the payload’s cwd decide without CLAUDE_PROJECT_DIR', () => {
    return Effect.gen(function* () {
      const root = yield* repository;
      const list = yield* policiesIn(root, {});

      const answers = [yield* answerTo(list, bashIn(`${root}/rails-copy`, 'npm install')), yield* answerTo(list, bashIn(`${root}/web-copy`, 'npm install'))];

      assert.deepStrictEqual(answers[0], 'allowed');
      assert.include(answers[1], 'This repository uses pnpm');
    });
  });

  it.effect('gives the entry’s override allow file to the table, whose tool lines add allow entries', () => {
    return Effect.gen(function* () {
      const root = yield* repository;

      const list = yield* policiesIn(root, {
        CLAUDE_PROJECT_DIR: root,
      });

      const answers = [yield* answerTo(list, bashIn(root, 'kubectl --context dev-cluster frobnicate web')), yield* answerTo(list, bashIn(root, 'kubectl --context dev-cluster defrobnicate web'))];

      assert.deepStrictEqual(answers[0], 'allowed');
      assert.include(answers[1], 'is on no list of the kubectl command table');
    });
  });
});
