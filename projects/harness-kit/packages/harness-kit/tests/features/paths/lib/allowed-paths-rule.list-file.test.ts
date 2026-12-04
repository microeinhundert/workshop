import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { extendingPolicies, extendingProject } from '#tests/helpers/extending-project.ts';
import { answerTo, editIn } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * An `allowed-paths` entry whose globs a file names.
 */
const allowedFrom = (id: string, file: string) => {
  return {
    id,
    options: {
      allowOnly: {
        file,
      },
    },
    use: 'allowed-paths',
  };
};

layer(SESSION_STATE_LAYER)('allowed-paths with a file of globs', (it) => {
  it.effect('reads a central file from the central configuration’s folder, comments and blank lines dropped', () => {
    return Effect.gen(function* () {
      const project = yield* extendingProject({
        central: {
          files: {
            'lists/paths.txt': '# where changes may land\napps/**\n\nclusters/**\n',
          },
          policies: [allowedFrom('central-paths', './lists/paths.txt')],
        },
        local: {
          policies: [],
        },
      });

      const list = yield* extendingPolicies(project);

      const answers = [yield* answerTo(list, editIn(project.root, 'Edit', 'apps/web/app.yaml')), yield* answerTo(list, editIn(project.root, 'Edit', 'clusters/prod.yaml')), yield* answerTo(list, editIn(project.root, 'Edit', 'src/app.rb'))];

      assert.deepStrictEqual(answers.slice(0, 2), ['allowed', 'allowed']);
      assert.include(answers[2], 'src/app.rb');
      assert.include(answers[2], 'apps/**, clusters/**');
    });
  });

  it.effect('reads a local file from the local configuration’s folder', () => {
    return Effect.gen(function* () {
      const project = yield* extendingProject({
        central: {
          files: {
            'lists/paths.txt': 'apps/**\n',
          },
          policies: [],
        },
        local: {
          files: {
            'lists/paths.txt': 'docs/**\n',
          },
          policies: [allowedFrom('local-paths', './lists/paths.txt')],
        },
      });

      const list = yield* extendingPolicies(project);

      const allowed = yield* answerTo(list, editIn(project.root, 'Edit', 'docs/a.md'));
      const refused = yield* answerTo(list, editIn(project.root, 'Edit', 'apps/a.yaml'));

      assert.strictEqual(allowed, 'allowed');
      assert.include(refused, 'apps/a.yaml');
    });
  });

  it.effect('refuses every change inside the folder when the file holds no glob', () => {
    return Effect.gen(function* () {
      const project = yield* extendingProject({
        central: {
          policies: [],
        },
        local: {
          files: {
            'paths.txt': '# nothing yet\n',
          },
          policies: [allowedFrom('local-paths', './paths.txt')],
        },
      });

      const list = yield* extendingPolicies(project);

      const answer = yield* answerTo(list, editIn(project.root, 'Edit', 'apps/a.yaml'));

      assert.include(answer, 'apps/a.yaml');
    });
  });

  it.effect('fails closed, naming the file, when a line is not a glob', () => {
    return Effect.gen(function* () {
      const project = yield* extendingProject({
        central: {
          policies: [],
        },
        local: {
          files: {
            'paths.txt': '/etc/**\n',
          },
          policies: [allowedFrom('local-paths', './paths.txt')],
        },
      });

      const list = yield* extendingPolicies(project);
      const answer = yield* answerTo(list, editIn(project.root, 'Edit', 'apps/a.yaml'));

      assert.include(answer, 'paths.txt');
      assert.include(answer, '/etc/**');
    });
  });

  it.effect('refuses a local entry that swaps the extended entry’s globs for a file, which cannot be compared', () => {
    return Effect.gen(function* () {
      const project = yield* extendingProject({
        central: {
          policies: [
            {
              id: 'paths',
              options: {
                allowOnly: ['apps/**'],
              },
              use: 'allowed-paths',
            },
          ],
        },
        local: {
          files: {
            'paths.txt': '**\n',
          },
          policies: [allowedFrom('paths', './paths.txt')],
        },
      });

      const list = yield* extendingPolicies(project);

      const answer = yield* answerTo(list, editIn(project.root, 'Edit', 'apps/a.yaml'));

      assert.include(answer, 'changes allowOnly to or from a file of globs');
    });
  });

  it.effect('fails closed when the file is missing', () => {
    return Effect.gen(function* () {
      const project = yield* extendingProject({
        central: {
          policies: [],
        },
        local: {
          policies: [allowedFrom('local-paths', './missing.txt')],
        },
      });

      const list = yield* extendingPolicies(project);

      const answer = yield* answerTo(list, editIn(project.root, 'Edit', 'apps/a.yaml'));

      assert.include(answer, 'missing.txt');
    });
  });
});
