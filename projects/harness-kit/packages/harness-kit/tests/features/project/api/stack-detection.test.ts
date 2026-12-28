import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Exit, FileSystem, Option, Path, PlatformError } from 'effect';

import { detectStack, scopeRoot } from '#src/features/project/api/stack-detection.ts';
import { DEFAULT_STACKS } from '#src/features/project/model/default-stacks.ts';
import { fileScope, type Stacks } from '#src/features/project/model/stacks.ts';

/**
 * Stacks a configuration declares in its own order: a `deno.json` before a `package.json`.
 */
const CONFIGURED_STACKS: Stacks = {
  deno: {
    detect: [
      {
        file: 'deno.json',
      },
    ],
  },
  web: {
    detect: [
      {
        file: 'package.json',
      },
    ],
  },
};

/**
 * The scope of a Policy entry with `whenFile: pnpm-lock.yaml`.
 */
const LOCKFILE_SCOPE = fileScope('pnpm-lock.yaml');

layer(NodeServices.layer)('Stack detection', (it) => {
  it.effect('a Gemfile beside a package.json is the first default stack, and a pnpm lockfile alone the second', () => {
    return Effect.gen(function* () {
      const both = yield* temporaryDirectory({
        Gemfile: '',
        'package.json': '{}',
      });

      const lockfile = yield* temporaryDirectory({
        'pnpm-lock.yaml': '',
      });

      const bothStack = yield* detectStack(both, DEFAULT_STACKS);

      assert.deepStrictEqual(bothStack, Option.some('ruby'));
      const lockfileStack = yield* detectStack(lockfile, DEFAULT_STACKS);

      assert.deepStrictEqual(lockfileStack, Option.some('node'));
    });
  });

  it.effect('a kustomization.yaml two levels down is the third default stack, three levels down none', () => {
    return Effect.gen(function* () {
      const nested = yield* temporaryDirectory({
        'clusters/production/kustomization.yaml': '',
      });

      const tooDeep = yield* temporaryDirectory({
        'clusters/production/apps/kustomization.yaml': '',
      });

      const nestedStack = yield* detectStack(nested, DEFAULT_STACKS);

      assert.deepStrictEqual(nestedStack, Option.some('kustomize'));
      const tooDeepStack = yield* detectStack(tooDeep, DEFAULT_STACKS);

      assertNone(tooDeepStack);
    });
  });

  it.effect('a folder with no marker has no stack', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'README.md': '',
      });

      const plainStack = yield* detectStack(folder, DEFAULT_STACKS);

      assertNone(plainStack);
    });
  });

  it.effect('a folder that cannot be listed holds no marker, and is not a defect', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const folder = yield* temporaryDirectory({
        'clusters/production/kustomization.yaml': '',
      });

      const unreadable = FileSystem.FileSystem.of({
        ...fileSystem,
        readDirectory: () => {
          return Effect.fail(
            PlatformError.systemError({
              _tag: 'PermissionDenied',
              method: 'readDirectory',
              module: 'FileSystem',
            }),
          );
        },
      });

      const exit = yield* detectStack(folder, DEFAULT_STACKS).pipe(Effect.provideService(FileSystem.FileSystem, unreadable), Effect.exit);

      assert.deepStrictEqual(exit, Exit.succeed(Option.none()));
    });
  });

  it.effect('a link that loops on itself in a searched folder holds no marker, and is not a defect', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'clusters/production/kustomization.yaml': '',
      });

      const loop = path.join(folder, 'clusters', 'loop');
      yield* fileSystem.symlink(loop, loop);

      const exit = yield* detectStack(folder, DEFAULT_STACKS).pipe(Effect.exit);

      assert.isTrue(Exit.isSuccess(exit));
    });
  });

  it.effect('configured stacks replace the defaults and are detected in the order they are written', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'deno.json': '{}',
        Gemfile: '',
        'package.json': '{}',
      });

      const configuredStack = yield* detectStack(folder, CONFIGURED_STACKS);

      assert.deepStrictEqual(configuredStack, Option.some('deno'));
    });
  });

  it.effect('a scope found at the repository root is rooted there when the session works in a subfolder', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'apps/web/index.ts': '',
        'pnpm-lock.yaml': '',
      });

      const rootFound = yield* scopeRoot(`${root}/apps/web`, root, LOCKFILE_SCOPE);

      assert.deepStrictEqual(rootFound, Option.some(root));
    });
  });

  it.effect('a session subfolder that holds the marker keeps that folder as the root', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'web/pnpm-lock.yaml': '',
      });

      const subfolderFound = yield* scopeRoot(`${root}/web`, root, LOCKFILE_SCOPE);

      assert.deepStrictEqual(subfolderFound, Option.some(`${root}/web`));
    });
  });

  it.effect('a session folder whose name starts with two dots lies within the repository', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '..cache/web/index.ts': '',
        'pnpm-lock.yaml': '',
      });

      const dottedFound = yield* scopeRoot(`${root}/..cache/web`, root, LOCKFILE_SCOPE);

      assert.deepStrictEqual(dottedFound, Option.some(root));
    });
  });

  it.effect('a scope whose marker no folder up to the repository root holds has no root', () => {
    return Effect.gen(function* () {
      const parent = yield* temporaryDirectory({
        'pnpm-lock.yaml': '',
        'repository/apps/web/index.ts': '',
      });

      const noneFound = yield* scopeRoot(`${parent}/repository/apps/web`, `${parent}/repository`, LOCKFILE_SCOPE);

      assertNone(noneFound);
    });
  });

  it.effect('a session folder outside the repository root is the only folder looked at', () => {
    return Effect.gen(function* () {
      const parent = yield* temporaryDirectory({
        'pnpm-lock.yaml': '',
        'scratch/notes.md': '',
      });

      const outsideFound = yield* scopeRoot(`${parent}/scratch`, `${parent}/elsewhere`, LOCKFILE_SCOPE);

      assertNone(outsideFound);
    });
  });
});
