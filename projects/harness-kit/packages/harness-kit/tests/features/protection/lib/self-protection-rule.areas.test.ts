import { assert, layer } from '@effect/vitest';
import { Array, ConfigProvider, Effect, Path } from 'effect';

import { SELF_PROTECTION } from '#src/features/protection/lib/self-protection-constructor.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { answerTo, bashIn, editIn, EMPTY_CONFIG, projectPolicies, protectedProject, refuses } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('self-protection of every area', (it) => {
  it.effect('is on by default in every configuration, and the only default Policy', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);

      const list = yield* projectPolicies(project);

      assert.deepStrictEqual(
        Array.map(list.policies, (policy) => {
          return policy.id;
        }),
        ['self-protection'],
      );
    });
  });

  it.effect('refuses every editing tool onto each protected area', () => {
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
        Array.cartesian(targets, EDITING_TOOLS),
        ([target, tool]) => {
          return refuses(list, editIn(project.root, tool, target));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(answers, Array.replicate(true, targets.length * EDITING_TOOLS.length));
    });
  });

  it.effect('names what a person does and no option that switches the guard off', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const answer = yield* answerTo(list, editIn(project.root, 'Write', '.claude/settings.json'));

      assert.include(answer, 'edit the harness configuration and run `harness-kit settings sync`');
      assert.notInclude(answer, ': false');
      assert.notInclude(answer, 'override');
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
        ['harness.config.json', '.claude/settings.json'],
        (file) => {
          return rule.run(editIn(project.root, 'Write', file)).pipe(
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

  it.effect('lets edits elsewhere and every Bash command through, since Bash is not screened', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const calls = [
        editIn(project.root, 'Edit', 'src/index.ts'),
        editIn(project.root, 'Write', 'notes.txt'),
        bashIn(project.root, 'echo {} > .claude/settings.json'),
        bashIn(project.root, 'python3 -c \'open("harness.config.json", "w")\''),
        bashIn(project.root, 'echo "$(unclosed'),
      ];

      const answers = yield* Effect.forEach(
        calls,
        (call) => {
          return refuses(list, call);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(answers, Array.replicate(false, calls.length));
    });
  });
});
