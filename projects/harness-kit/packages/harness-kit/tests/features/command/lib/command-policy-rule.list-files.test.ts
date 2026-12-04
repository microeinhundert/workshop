import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { extendingPolicies, extendingProject } from '#tests/helpers/extending-project.ts';
import { answerTo, bashIn } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A command table for `frob` that refuses what the given list file names, from the folder of the configuration that
 * declares it.
 */
const frobTable = (id: string, file: string) => {
  return {
    id,
    options: {
      deny: {
        file,
      },
      tool: 'frob',
    },
    use: 'command-policy',
  };
};

layer(SESSION_STATE_LAYER)('The command Policy with list files that start with ./', (it) => {
  it.effect('reads a central list from the central configuration’s folder and a local one from the local folder', () => {
    return Effect.gen(function* () {
      const project = yield* extendingProject({
        central: {
          files: {
            'lists/deny.txt': '# the central list\nwipe\n',
          },
          policies: [frobTable('central-frob', './lists/deny.txt')],
        },
        local: {
          files: {
            'lists/deny.txt': 'drop\n',
          },
          policies: [frobTable('local-frob', './lists/deny.txt')],
        },
      });

      const list = yield* extendingPolicies(project);

      const answers = [yield* answerTo(list, bashIn(project.root, 'frob wipe')), yield* answerTo(list, bashIn(project.root, 'frob drop')), yield* answerTo(list, bashIn(project.root, 'frob status'))];

      assert.include(answers[0], 'frob wipe');
      assert.include(answers[1], 'frob drop');
      assert.strictEqual(answers[2], 'allowed');
    });
  });

  it.effect('reads a ../ path from the folder of the configuration that declares it', () => {
    return Effect.gen(function* () {
      const project = yield* extendingProject({
        central: {
          files: {
            'shared/deny.txt': 'wipe\n',
          },
          policies: [frobTable('central-frob', '../central/shared/deny.txt')],
        },
        local: {
          policies: [],
        },
      });

      const list = yield* extendingPolicies(project);

      const answer = yield* answerTo(list, bashIn(project.root, 'frob wipe'));

      assert.include(answer, 'frob wipe');
    });
  });

  it.effect('keeps a path without ./ relative to the Policy’s root', () => {
    return Effect.gen(function* () {
      const project = yield* extendingProject({
        central: {
          policies: [],
        },
        local: {
          files: {
            'lists/deny.txt': 'drop\n',
          },
          policies: [frobTable('local-frob', 'lists/deny.txt')],
        },
      });

      const list = yield* extendingPolicies(project);

      const answer = yield* answerTo(list, bashIn(project.root, 'frob drop'));

      assert.include(answer, 'frob drop');
    });
  });
});
