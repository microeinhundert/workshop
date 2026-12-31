import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Struct } from 'effect';

import { workspacesAt, workspacesMatching } from '#src/shared/api/repository.ts';
import { fileTree } from '#tests/helpers/file-tree.ts';

layer(NodeServices.layer)('workspace lists', (it) => {
  it.effect('lists none for a root without a manifest or without workspaces, never the root itself', () => {
    return Effect.gen(function* () {
      const empty = yield* fileTree({
        'notes.md': '',
      });

      const alone = yield* fileTree({
        'package.json': {
          name: 'alone',
        },
      });

      const none = yield* workspacesAt(empty);
      const single = yield* workspacesAt(alone);

      assert.deepStrictEqual(none, []);
      assert.deepStrictEqual(single, []);
    });
  });

  it.effect('lists the workspaces of the root manifest', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'modules/a/package.json': {
          name: 'a',
        },
        'package.json': {
          workspaces: ['modules/*'],
        },
      });

      const workspaces = yield* workspacesAt(root);

      assert.deepStrictEqual(Array.map(workspaces, Struct.get('name')), ['a']);
    });
  });

  it.effect.each([{ glob: 'modules/*' }, { glob: 'modules/**' }])('lists of $glob only the folders that hold a manifest', ({ glob }) => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'modules/a/package.json': {
          name: 'a',
        },
        'modules/notes/README.md': '',
        'modules/README.md': '',
        'package.json': {
          workspaces: [glob],
        },
      });

      const workspaces = yield* workspacesAt(root);

      assert.deepStrictEqual(Array.map(workspaces, Struct.get('folder')), ['modules/a']);
    });
  });

  it.effect.each([{ rule: '!modules/b' }, { rule: '!modules/b/*' }, { rule: '!modules/b/**' }, { rule: '!modules/b/package.json' }])('lists the workspaces whose manifests a glob names, without those $rule takes out', ({ rule }) => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'modules/a/package.json': {
          name: 'a',
        },
        'modules/b/package.json': {
          name: 'b',
        },
      });

      const workspaces = yield* workspacesMatching(root, {
        exclude: [rule],
        include: ['modules/*/package.json'],
      });

      assert.deepStrictEqual(Array.map(workspaces, Struct.get('name')), ['a']);
    });
  });

  it.effect.each([{ glob: '/etc/*' }, { glob: '../*' }, { glob: 'packages/../../*' }, { glob: 'C:/work/*' }])('fails with the invalid glob $glob instead of listing outside the root', ({ glob }) => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'package.json': {
          workspaces: [glob],
        },
      });

      const failure = yield* Effect.flip(workspacesAt(root));

      assert.strictEqual(failure._tag, 'WorkspaceGlobInvalid');
      assert.include(failure.message, glob);
    });
  });

  it.effect('fails with the invalid negated glob too', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'package.json': {
          workspaces: ['packages/*', '!../sandbox'],
        },
      });

      const failure = yield* Effect.flip(workspacesAt(root));

      assert.strictEqual(failure._tag, 'WorkspaceGlobInvalid');
    });
  });
});
