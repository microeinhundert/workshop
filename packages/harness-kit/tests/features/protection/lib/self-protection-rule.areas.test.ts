import { assert, layer } from '@effect/vitest';
import { Array, ConfigProvider, Effect, Path } from 'effect';

import { SELF_PROTECTION } from '#src/features/protection/lib/self-protection-constructor.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { bashIn, editIn, EMPTY_CONFIG, projectPolicies, protectedProject, refusals, refuses } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('self-protection of every area', (it) => {
  it.effect('is on by default in every configuration, with hook-bypass', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);

      const list = yield* projectPolicies(project);

      assert.deepStrictEqual(
        Array.map(list.policies, (policy) => {
          return policy.id;
        }),
        ['self-protection', 'hook-bypass'],
      );
    });
  });

  it.effect('refuses every write form onto each protected area: the edit tools, redirections, tee, sed -i, cp, mv, dd and rm', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, {
        'plugin/hooks/hooks.json': {
          hooks: {},
        },
      });

      const path = yield* Path.Path;

      const list = yield* projectPolicies(project, {
        CLAUDE_PLUGIN_ROOT: path.join(project.root, 'plugin'),
      });

      const targets = ['harness.config.json', '.claude/settings.json', '.claude/settings.local.json', 'plugin/hooks/hooks.json', '.git/harness-kit/session-1/touches/a', path.join(project.home, '.claude', 'settings.json')];

      const answers = yield* Effect.forEach(
        targets,
        (target) => {
          const file = path.resolve(project.root, target);

          const tools = Array.map(EDITING_TOOLS, (tool) => {
            return editIn(project.root, tool, target);
          });

          const commands = Array.map(
            [`echo x > ${file}`, `echo x >> ${file}`, `echo x | tee ${file}`, `sed -i s/a/b/ ${file}`, `cp /tmp/x ${file}`, `mv /tmp/x ${file}`, `mv ${file} /tmp/x`, `dd if=/tmp/x of=${file}`, `rm -f ${file}`, `truncate -s 0 ${file}`],
            (command) => {
              return bashIn(project.root, command);
            },
          );

          return Effect.forEach(
            [...tools, ...commands],
            (call) => {
              return refuses(list, call);
            },
            {
              concurrency: 1,
            },
          );
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(Array.flatten(answers), Array.replicate(true, targets.length * 14));
    });
  });

  it.effect('refuses writes behind wrappers, in sh -c, after cd and through a removal of the folder that holds a protected file', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = [
        'sudo tee .claude/settings.json < /tmp/x',
        "sh -c 'echo {} > .claude/settings.json'",
        "bash -lc 'cp /tmp/x .claude/settings.json'",
        'cd .claude && echo {} > settings.json',
        'cd .claude && cp /tmp/x settings.json',
        '{ echo {}; } > .claude/settings.json',
        'rm -rf .claude',
        'rm -rf .git',
        'rm -rf .git/harness-kit',
      ];

      const actual12 = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(actual12, Array.replicate(true, commands.length));
    });
  });

  it.effect('guards no configuration file when run on its own, outside a loaded configuration, and still the settings', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const rule = yield* Effect.fromResult(SELF_PROTECTION.requireRule({}));

      const environment = ConfigProvider.fromUnknown({
        CLAUDE_PROJECT_DIR: project.root,
        HOME: project.home,
        TMPDIR: project.home,
      });

      const answers = yield* Effect.forEach(
        ['echo {} > harness.config.json', 'echo {} > .claude/settings.json'],
        (command) => {
          return rule.run(bashIn(project.root, command)).pipe(
            placedAt(project.root),
            Effect.provideService(ConfigProvider.ConfigProvider, environment),
            Effect.map((decision) => {
              return decision._tag;
            }),
          );
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(answers, ['Allow', 'Deny']);
    });
  });

  it.effect('lets writes elsewhere through', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['echo x > notes.txt', 'cp README.md docs/', 'rm -rf build', 'echo x 2>&1 > /dev/null', 'sed s/a/b/ .claude/settings.json'];

      const tools = yield* Effect.forEach(
        ['Edit', 'Write'],
        (tool) => {
          return refuses(list, editIn(project.root, tool, 'src/index.ts'));
        },
        {
          concurrency: 1,
        },
      );

      const actual13 = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual([...actual13, ...tools], Array.replicate(false, commands.length + 2));
    });
  });
});
