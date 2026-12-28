import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';

import { ownPlace } from '#src/features/config/model/config-place.ts';
import { syncPolicyReports } from '#src/features/settings/lib/settings-sync-policies.ts';
import { hookInputOf, postToolUseEdit, sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { cached } from '#tests/helpers/plugin-world.ts';
import { referenceWorld } from '#tests/helpers/reference-harness.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A web repository on pnpm, without its packages installed.
 */
const NODE_FILES = {
  'package.json': {
    name: 'web-app',
    packageManager: 'pnpm@10.0.0',
  },
  'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
  'src/app.ts': 'export {};\n',
};

layer(SESSION_STATE_LAYER)('The reference configuration keeps the session ready', (it) => {
  it.effect(
    'P1: a settings sync copies the rules every repository gets and those of its stack into the working copy, and names them',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const world = yield* referenceWorld({
          harness: {
            'rules/always/commits.md': '# Commits\n',
            'rules/stacks/kustomize/manifests.md': '# Manifests\n',
            'rules/stacks/node/web.md': '# Web\n',
          },
          repository: NODE_FILES,
        });

        const reports = yield* syncPolicyReports(
          {
            configFile: world.config,
            configPlace: ownPlace(world.config),
            root: world.root,
          },
          false,
        ).pipe(world.environment);

        const rules = yield* fileSystem.readDirectory(path.join(world.root, '.claude/rules/harness'), {
          recursive: true,
        });

        assert.deepStrictEqual(reports, ['Wrote the new or changed rules commits.md, node/web.md into .claude/rules/harness.']);
        assert.sameMembers([...rules], ['.harness-rules.rules.json', 'commits.md', 'node', 'node/web.md']);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P2: a session start names a skewed pinned tool, and every prompt of the session is refused with the fix',
    () => {
      return Effect.gen(function* () {
        const world = yield* referenceWorld({
          repository: {
            ...NODE_FILES,
            '.node-version': '1\n',
          },
        });

        const start = yield* world.run(sessionStartIn(world.root));

        const prompt = yield* world.run({
          ...hookInputOf('UserPromptSubmit'),
          cwd: world.root,
        });

        assert.include(start.stdout, 'pins node 1. This session refuses every prompt: switch to the pinned Node with `nvm use`');
        assert.strictEqual(prompt.exitCode, 2);
        assert.include(prompt.stderr, 'HARNESS_ALLOW_ENV_SKEW=1');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P3: a session start names an installed plugin older than the newest version folder beside it, and goes on',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const world = yield* referenceWorld({
          repository: NODE_FILES,
        });

        const config = path.join(world.home, '.claude');

        yield* writeFiles(config, {
          ...cached('acme', 'core', ['0.9.0', '0.10.0']),
          'plugins/installed_plugins.json': {
            plugins: {
              'core@acme': [
                {
                  installPath: path.join(config, 'plugins/cache/acme/core/0.9.0'),
                  scope: 'user',
                  version: '0.9.0',
                },
              ],
            },
            version: 2,
          },
        });

        const start = yield* world.run(sessionStartIn(world.root));

        assert.strictEqual(start.exitCode, 0);
        assert.include(start.stdout, '`claude plugin update core@acme`');
        assert.include(start.stdout, 'runs version 0.9.0, but 0.10.0 is available');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P10: an edited file whose formatter is not installed is left as it is, with a note for the agent once and never a block',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const world = yield* referenceWorld({
          repository: NODE_FILES,
        });

        const edit = {
          ...postToolUseEdit(path.join(world.root, 'src/app.ts')),
          cwd: world.root,
        };

        const first = yield* world.run(edit);
        const second = yield* world.run(edit);
        const note = 'format-on-edit: node_modules/.bin/prettier is missing, so the edited file was not formatted; run `pnpm install --frozen-lockfile`; a fresh worktree has no node_modules.';

        assert.deepStrictEqual([first.exitCode, first.stderr], [0, '']);
        assert.include(first.stdout, `"additionalContext":"${note}"`);

        assert.deepStrictEqual(second, {
          exitCode: 0,
          stderr: note,
          stdout: '',
        });
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
