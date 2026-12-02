import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Function, Option, Path, Record } from 'effect';

import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { ProjectSource } from '#src/features/project/model/project-settings.ts';
import { STAND_IN_CONSTRUCTORS } from '#tests/helpers/stand-in-constructors.ts';

/**
 * The executable of a project source command; none for another source.
 */
const commandExecutable = (source: ProjectSource) => {
  return ProjectSource.$match(source, {
    Catalog: Function.constant(Option.none<string>()),
    Command: (command) => {
      return Option.some(command.external.executable);
    },
    File: Function.constant(Option.none<string>()),
  });
};

layer(NodeServices.layer)('Config loading of projects and stacks', (it) => {
  it.effect('takes the projects and stacks of the nearest configuration of the chain that sets them', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'central/harness.config.json': {
          policies: [],
          projects: {
            identity: 'dirname',
            source: {
              file: 'projects.json',
            },
          },
          stacks: {
            deno: {
              detect: [
                {
                  file: 'deno.json',
                },
              ],
            },
          },
        },
        'repository/harness.config.json': {
          extend: '../central/harness.config.json',
          policies: [],
          projects: {
            source: {
              command: 'bin/projects',
            },
          },
        },
      });

      const config = yield* loadConfig(STAND_IN_CONSTRUCTORS, path.join(root, 'repository', 'harness.config.json')).pipe(Effect.orDie);

      assert.deepStrictEqual([config.projects.identity, Option.map(config.projects.source, commandExecutable), Record.keys(config.projects.stacks)], ['origin-basename', Option.some(Option.some(path.join(root, 'repository', 'bin', 'projects'))), ['deno']]);
    });
  });

  it.effect('takes stacks written as a list in the order written, which no key sorting changes', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [],
          stacks: [
            {
              detect: [
                {
                  file: 'Gemfile',
                },
              ],
              name: 'ruby',
            },
            {
              detect: [
                {
                  file: 'package.json',
                },
              ],
              name: 'node',
            },
          ],
        },
      });

      const config = yield* loadConfig(STAND_IN_CONSTRUCTORS, path.join(root, 'harness.config.json')).pipe(Effect.orDie);

      assert.deepStrictEqual(Record.keys(config.projects.stacks), ['ruby', 'node']);
    });
  });

  it.effect('refuses a list of stacks that names a stack twice', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [],
          stacks: [
            {
              detect: [
                {
                  file: 'Gemfile',
                },
              ],
              name: 'ruby',
            },
            {
              detect: [
                {
                  file: 'Gemfile.lock',
                },
              ],
              name: 'ruby',
            },
          ],
        },
      });

      const failure = yield* loadConfig(STAND_IN_CONSTRUCTORS, path.join(root, 'harness.config.json')).pipe(Effect.flip);

      assert.include(failure.message, 'the stack ruby is listed twice');
    });
  });
});
