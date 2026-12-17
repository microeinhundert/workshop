import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Effect, Option, Path } from 'effect';

import { configuredPolicies } from '#src/features/config/lib/policy-source.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { answerTo, bashIn, editIn, EMPTY_CONFIG, projectPolicies, protectedProject, refusals, refuses } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('self-protection in a configuration', (it) => {
  it.effect('a configuration switches an area off with its option', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject({
        policies: [
          {
            id: 'self-protection',
            options: {
              settings: false,
            },
            use: 'self-protection',
          },
        ],
      });

      const list = yield* projectPolicies(project);

      const actual14 = yield* refusals(list, project.root, ['echo {} > .claude/settings.json', 'echo {} > harness.config.json']);

      assert.deepStrictEqual(actual14, [false, true]);
    });
  });

  it.effect('an extending configuration may not switch an area off', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        {
          extend: 'central/harness.config.json',
          policies: [
            {
              id: 'self-protection',
              options: {
                state: false,
              },
              use: 'self-protection',
            },
          ],
        },
        {
          'central/harness.config.json': EMPTY_CONFIG,
        },
      );

      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, bashIn(project.root, 'touch notes.txt'));

      assert.include(answer, "Policy self-protection no longer protects the harness's session state (state)");
    });
  });

  it.effect('guards exactly the configuration files a broken configuration lets the agent edit', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const central = {
        policies: [],
      };

      const project = yield* protectedProject(
        {
          extend: 'central/harness.config.json',
          policies: [],
        },
        {
          'central/harness.config.json': central,
        },
      );

      const files = [path.join(project.root, 'harness.config.json'), path.join(project.root, 'central', 'harness.config.json')];
      const loaded = yield* projectPolicies(project);

      const guarded = yield* Effect.forEach(
        files,
        (file) => {
          return refuses(loaded, editIn(project.root, 'Write', file));
        },
        {
          concurrency: 1,
        },
      );

      const broken = yield* protectedProject(
        {
          extend: 'central/harness.config.json',
          policies: [
            {
              id: 'self-protection',
              options: {
                config: false,
              },
              use: 'self-protection',
            },
          ],
        },
        {
          'central/harness.config.json': central,
        },
      );

      const brokenFiles = [path.join(broken.root, 'harness.config.json'), path.join(broken.root, 'central', 'harness.config.json')];
      const brokenList = yield* projectPolicies(broken);

      const editable = yield* Effect.forEach(
        brokenFiles,
        (file) => {
          return refuses(brokenList, editIn(broken.root, 'Write', file));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual([guarded, editable], [Array.replicate(true, 2), Array.replicate(false, 2)]);
    });
  });

  it.effect("an override set in the command being refused is never read, while the session's variable lets the write through with a note", () => {
    return Effect.gen(function* () {
      const config = {
        policies: [
          {
            id: 'self-protection',
            override: {
              env: 'HARNESS_ALLOW_SELF_WRITE',
            },
            use: 'self-protection',
          },
        ],
      };

      const project = yield* protectedProject(config);
      const command = 'HARNESS_ALLOW_SELF_WRITE=1 tee .claude/settings.json < /tmp/x';
      const strict = yield* projectPolicies(project);

      const loosened = yield* projectPolicies(project, {
        HARNESS_ALLOW_SELF_WRITE: '1',
      });

      const refused = yield* refusals(strict, project.root, [command, 'export HARNESS_ALLOW_SELF_WRITE=1; tee .claude/settings.json < /tmp/x']);
      const noted = yield* answerTo(loosened, bashIn(project.root, command));

      assert.deepStrictEqual(refused, Array.replicate(true, 2));
      assert.include(noted, 'Override: the environment variable HARNESS_ALLOW_SELF_WRITE lets through what Policy self-protection refuses');
    });
  });

  it.effect('protects the allow files the overrides of the configuration name', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject({
        policies: [
          {
            id: 'self-protection',
            override: {
              allowFile: '~/.config/harness-kit/allow',
            },
            use: 'self-protection',
          },
        ],
      });

      const list = yield* projectPolicies(project);

      const actual15 = yield* refusals(list, project.root, ['echo self-protection >> ~/.config/harness-kit/allow']);

      assert.deepStrictEqual(actual15, [true]);
    });
  });

  it.effect('protects the log of unresolved commands the configuration names', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject({
        policies: [
          {
            id: 'self-protection',
            use: 'self-protection',
          },
        ],
        unresolvedCommands: {
          log: {
            file: '.harness/unresolved-commands.jsonl',
          },
        },
      });

      const list = yield* projectPolicies(project);

      const refused = yield* refusals(list, project.root, ['echo {} >> .harness/unresolved-commands.jsonl', 'rm .harness/unresolved-commands.jsonl', 'echo {} > .harness/notes.txt']);

      assert.deepStrictEqual(refused, [true, true, false]);
    });
  });

  it.effect('is no Policy of a configuration that cannot be loaded, whose own Policies let its files be edited', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'harness.config.json': '{ not json',
      });

      const path = yield* Path.Path;

      const list = yield* configuredPolicies(BUILT_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));

      const actual16 = yield* refuses(list, editIn(root, 'Write', path.join(root, 'harness.config.json')));

      assert.isFalse(actual16);
    });
  });

  it.effect('a loaded Policy reads the environment of the call it decides, not the one the configuration loaded in', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject({
        policies: [
          {
            id: 'self-protection',
            override: {
              env: 'HARNESS_ALLOW_SELF_WRITE',
            },
            use: 'self-protection',
          },
        ],
      });

      const session = {
        CLAUDE_PROJECT_DIR: project.root,
        HOME: project.home,
        TMPDIR: project.home,
      };

      const list = yield* configuredPolicies(BUILT_IN_CONSTRUCTORS, Option.none()).pipe(Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(session)));

      const noted = yield* answerTo(list, bashIn(project.root, 'tee .claude/settings.json < /tmp/x')).pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromUnknown({
            ...session,
            HARNESS_ALLOW_SELF_WRITE: '1',
          }),
        ),
      );

      assert.include(noted, 'Override: the environment variable HARNESS_ALLOW_SELF_WRITE lets through what Policy self-protection refuses');
    });
  });
});
