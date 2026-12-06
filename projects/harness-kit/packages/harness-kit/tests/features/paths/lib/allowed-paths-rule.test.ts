import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path } from 'effect';

import { editRefusals, MANIFEST_TREES, manifestEntry, OPS_FILES, opsPolicies } from '#tests/helpers/ops-project.ts';
import { answerTo, bashIn, editIn, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('allowed-paths', (it) => {
  it.effect('lets an edit in each tree, of a root kustomization and of a nested one through', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* opsPolicies();
      const files = ['ayedo/app.yaml', 'bum-west/x.yaml', 'bases/deep/x.yaml', 'kustomization.yaml', 'kustomization.yml', 'overlays/production/kustomization.yaml', 'a/b/c/kustomization.yml', `${root}/ayedo/app.yaml`];

      const refused = yield* editRefusals(list, root, {
        files,
      });

      assert.deepStrictEqual(refused, Array.replicate(false, files.length));
    });
  });

  it.effect('lets Write, MultiEdit and NotebookEdit in a tree through, and a relative path from a tree folder', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* opsPolicies();

      const tools = yield* Effect.forEach(
        ['Write', 'MultiEdit', 'NotebookEdit'],
        (tool) => {
          return editRefusals(list, root, {
            files: ['ayedo/new.yaml'],
            tool,
          });
        },
        {
          concurrency: 1,
        },
      );

      const fromTree = yield* editRefusals(list, `${root}/ayedo`, {
        files: ['src/app.rb'],
      });

      assert.deepStrictEqual(tools, [[false], [false], [false]]);
      assert.deepStrictEqual(fromTree, [false]);
    });
  });

  it.effect('lets scratch paths and files outside the repository through', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* opsPolicies();

      const refused = yield* editRefusals(list, root, {
        files: ['/tmp/scratch.yaml', '/etc/hosts', '../outside.txt'],
      });

      assert.deepStrictEqual(refused, [false, false, false]);
    });
  });

  it.effect('refuses an edit outside the trees: top files, sources, CI, a patch beside a kustomization, look-alikes and a new deep folder', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* opsPolicies();
      const files = ['README.md', 'src/app.rb', '.github/workflows/ci.yaml', 'overlays/production/patch.yaml', 'ayedo.yaml', 'bumblebee/x.yaml', 'basesx/x.yaml', 'x/kustomization.yaml.bak', 'new/deep/folder/x.yaml'];

      const refused = yield* editRefusals(list, root, {
        files,
      });

      assert.deepStrictEqual(refused, Array.replicate(true, files.length));
    });
  });

  it.effect('names the file, the allowed trees and a person as the way out', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* opsPolicies();

      const answer = yield* answerTo(list, editIn(`${root}/src`, 'Edit', 'app.rb'));

      assert.include(answer, `the Edit tool would write src/app.rb, outside the paths this configuration allows in ${root} (${Array.join(MANIFEST_TREES, ', ')}).`);
      assert.include(answer, 'Fix: Change only files the allowed paths match; a change anywhere else is a task for the person running the session.');
    });
  });

  it.effect('refuses a file outside the folder it works in when outsideRoot is deny', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* opsPolicies({
        outsideRoot: 'deny',
      });

      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      // The refusal names the file it judges, the physical one: `/etc` is a link to `/private/etc` on macOS.
      const etc = yield* fileSystem.realPath('/etc');
      const hosts = path.join(etc, 'hosts');

      const answer = yield* answerTo(list, editIn(root, 'Edit', '/etc/hosts'));

      assert.include(answer, `the Edit tool would write ${hosts}, outside ${root}, where this configuration allows no change.`);
    });
  });

  it.effect('refuses a shell write outside the trees and lets one inside or outside the repository through', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* opsPolicies();
      const commands = ['echo x > notes.txt', 'echo x > ayedo/notes.yaml', 'echo x > /tmp/notes.txt', 'cat src/app.rb'];

      const answers = yield* Effect.forEach(
        commands,
        (command) => {
          return answerTo(list, bashIn(root, command));
        },
        {
          concurrency: 1,
        },
      );

      assert.include(answers[0] ?? '', 'a > redirection would write notes.txt, outside the paths this configuration allows');
      assert.deepStrictEqual(Array.drop(answers, 1), ['allowed', 'allowed', 'allowed']);
    });
  });

  it.effect('lets every edit through in a repository of another stack', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        {
          policies: [manifestEntry()],
        },
        {
          'package.json': '{}\n',
          'src/app.ts': '',
        },
      );

      const list = yield* projectPolicies(project);

      const refused = yield* editRefusals(list, project.root, {
        files: ['src/app.ts', 'README.md'],
      });

      assert.deepStrictEqual(refused, [false, false]);
    });
  });

  it.effect('a node-stack entry judges a shell write into two packages of a monorepo in each package, and refuses it when either refuses', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        {
          policies: [
            {
              id: 'sources-only',
              options: {
                allowOnly: ['src/**'],
              },
              stack: 'node',
              use: 'allowed-paths',
            },
          ],
        },
        {
          'admin/package.json': '{}\n',
          'web/package.json': '{}\n',
        },
      );

      const list = yield* projectPolicies(project);

      const sources = yield* answerTo(list, bashIn(project.root, 'echo x | tee web/src/a.ts admin/src/b.ts'));
      const notes = yield* answerTo(list, bashIn(project.root, 'echo x | tee web/src/a.ts admin/notes.md'));

      assert.strictEqual(sources, 'allowed');
      assert.include(notes, `tee would write notes.md, outside the paths this configuration allows in ${project.root}/admin (src/**).`);
    });
  });

  it.effect('refuses a configuration without allowed paths, so a missing list never lets everything through', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        {
          policies: [
            {
              ...manifestEntry(),
              options: {
                allowOnly: [],
              },
            },
          ],
        },
        OPS_FILES,
      );

      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, editIn(project.root, 'Edit', 'ayedo/app.yaml'));

      assert.include(answer, 'the options of manifest-edits do not decode');
    });
  });

  it.effect('an extending configuration may narrow the allowed paths but not widen them or stop resolving links', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        {
          extend: 'central/harness.config.json',
          policies: [
            {
              ...manifestEntry(),
              options: {
                allowOnly: ['ayedo/**', 'src/**'],
                outsideRoot: 'allow',
                resolveSymlinks: false,
              },
            },
          ],
        },
        {
          ...OPS_FILES,
          'central/harness.config.json': {
            policies: [
              manifestEntry({
                outsideRoot: 'deny',
              }),
            ],
          },
        },
      );

      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, bashIn(project.root, 'touch notes.txt'));

      assert.include(answer, 'Policy manifest-edits allows src/**');
      assert.include(answer, 'Policy manifest-edits allows changes outside the folder it works in');
      assert.include(answer, 'Policy manifest-edits no longer resolves symbolic links');
    });
  });
});
