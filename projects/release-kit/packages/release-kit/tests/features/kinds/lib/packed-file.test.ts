import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import type { FileTree } from '@microeinhundert/test-kit';
import { Array, ByteSize, Effect, FileSystem, Path, Ref, String, Struct } from 'effect';

import { readyReleaseFile } from '#src/features/kinds/lib/release-file.ts';
import { Archiver } from '#src/shared/api/archiver.ts';
import { ArchiveFailed } from '#src/shared/model/archive-failures.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { unpacked } from '#tests/helpers/real-archives.ts';
import { archiveOf, ready, workspaceOf } from '#tests/helpers/release-file-workspace.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

layer(NodeServices.layer)('Packed release files', (it) => {
  it.effect('packs files and folders at the top of an archive, with their links, modes and empty folders', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* workspaceOf(
        {
          'dist/LICENSE': 'MIT\n',
          'dist/widgets/bin/run': '#!/bin/sh\n',
          'dist/widgets/lib/1/index.js': 'export {};\n',
        },
        [
          ['dist/widgets/lib/current', '1'],
          ['dist/widgets/main.js', 'lib/current/index.js'],
          ['dist/widgets/headers', 'lib/current/headers'],
          ['dist/widgets/bin/license', '../../LICENSE'],
        ],
      );

      yield* fileSystem.chmod(path.join(root, 'dist/widgets/bin/run'), 0o755);
      yield* fileSystem.makeDirectory(path.join(root, 'dist/widgets/cache'));

      const file = yield* ready(root, archiveOf('dist/widgets', 'dist/LICENSE'));
      const folder = yield* unpacked(file.file);
      const run = yield* fileSystem.stat(path.join(folder, 'widgets/bin/run'));
      const main = yield* fileSystem.readFileString(path.join(folder, 'widgets/main.js'));
      const license = yield* fileSystem.readFileString(path.join(folder, 'widgets/bin/license'));
      const headers = yield* fileSystem.readLink(path.join(folder, 'widgets/headers'));
      const cache = yield* fileSystem.readDirectory(path.join(folder, 'widgets/cache'));
      const written = yield* fileSystem.stat(file.file);

      assert.strictEqual(file.name, 'widgets-1.2.0.tar.gz');
      assert.isTrue(ByteSize.equals(file.size, written.size));
      assert.strictEqual(run.mode & 0o777, 0o755);
      assert.strictEqual(main, 'export {};\n');
      assert.strictEqual(license, 'MIT\n');
      assert.strictEqual(headers, 'lib/current/headers');
      assert.deepStrictEqual(cache, []);
    });
  });

  it.effect.each<{
    readonly files: FileTree;
    readonly fix: string;
    readonly links?: readonly (readonly [string, string])[];
    readonly message: string;
    readonly pack: readonly [string, ...string[]];
    readonly title: string;
  }>([
    {
      files: {
        'dist/widgets/a': 'a',
      },
      fix: 'Have the build put the files there themselves, or a relative link, spelled as its target is, to what is packed with it',
      links: [['dist/widgets/hosts', '/etc/hosts']],
      message: '`dist/widgets/hosts` is a link to `/etc/hosts`, an absolute path',
      pack: ['dist/widgets'],
      title: 'an absolute link',
    },
    {
      files: {
        'dist/shared': 'a',
        'dist/widgets/lib/a': 'a',
      },
      fix: 'Have the build put the files there themselves',
      links: [['dist/widgets/lib/shared', '../../shared']],
      message: '`dist/widgets/lib/shared` is a link to `../../shared`, which leads outside the archive',
      pack: ['dist/widgets'],
      title: 'a link out of its entry',
    },
    {
      files: {
        'dist/widgets/deep/er/a': 'a',
      },
      fix: 'Have the build put the files there themselves',
      links: [
        ['dist/widgets/deep/er/top', '../..'],
        ['dist/widgets/out', 'deep/er/top/../missing'],
      ],
      message: '`dist/widgets/out` is a link to `deep/er/top/../missing`, which leads outside the archive',
      pack: ['dist/widgets'],
      title: 'a link that climbs out through another link',
    },
    {
      files: {
        'dist/widgets/a': 'a',
      },
      fix: 'Have the build put the files there themselves',
      links: [['dist/widgets/self', '../../dist/widgets/a']],
      message: '`dist/widgets/self` is a link to `../../dist/widgets/a`, which leads outside the archive',
      pack: ['dist/widgets'],
      title: 'a link into its own entry through a folder that is not packed',
    },
    {
      files: {
        'dist/shared/a': 'built',
        'dist/widgets/a': 'a',
        'other/shared/a': 'other',
      },
      fix: 'Have the build put the files there themselves',
      links: [['dist/widgets/shared', '../shared/a']],
      message: '`dist/widgets/shared` is a link to `../shared/a`, which leads to another file once it is unpacked',
      pack: ['dist/widgets', 'other/shared'],
      title: 'a link to a sibling that is another folder in the archive',
    },
    {
      files: {
        'dist/v1/a': 'a',
      },
      fix: 'Have the build put the files there themselves',
      links: [['dist/current', 'v1']],
      message: '`dist/current` is a link to `v1`, which leads outside the archive',
      pack: ['dist/current'],
      title: 'an entry that is a link itself',
    },
    {
      files: {},
      fix: 'Build it first',
      message: '`dist/widgets`, which `widgets-1.2.0.tar.gz` is packed from, is not there',
      pack: ['dist/widgets'],
      title: 'an entry that is missing',
    },
    {
      files: {
        'a/v1.2.0': 'a',
        'b/V1.2.0': 'b',
      },
      fix: 'Rename one, or pack a folder that holds them all.',
      message: '`widgets-1.2.0.tar.gz` would hold `a/v1.2.0` and `b/V1.2.0`, which have one name once it is unpacked',
      pack: ['a/v{version}', 'b/V1.2.0'],
      title: 'entries that share a name at the version, in upper or lower case',
    },
  ])('refuses to pack $title', ({ files, fix, links, message, pack }) => {
    return Effect.gen(function* () {
      const root = yield* workspaceOf(files, links);
      const failure = yield* ready(root, archiveOf(...pack)).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ReleaseFileRefused');
      assert.include(failure.message, message);
      assert.include(failure.fix, fix);
    });
  });

  it.effect('refuses to pack a folder that holds no file, however deep', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* workspaceOf({});

      yield* fileSystem.makeDirectory(path.join(root, 'dist/widgets/lib'), {
        recursive: true,
      });

      const failure = yield* ready(root, archiveOf('dist/widgets')).pipe(Effect.flip);

      assert.include(failure.message, '`dist/widgets`, which `widgets-1.2.0.tar.gz` is packed from, holds no file');
    });
  });

  it.effect('writes the archive outside the workspace, and leaves nothing behind once its scope ends or the packing fails', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* workspaceOf({
        'dist/widgets/a': 'a',
      });

      const packed = yield* ready(root, archiveOf('dist/widgets')).pipe(Effect.map(Struct.get('file')), Effect.scoped);
      const written = yield* Ref.make('');

      const failure = yield* readyReleaseFile(root, archiveOf('dist/widgets'), '1.2.0').pipe(
        Effect.scoped,
        Effect.provideService(
          Archiver,
          Archiver.of({
            pack: Effect.fnUntraced(function* (_entries, file) {
              yield* Ref.set(written, file);
              yield* fileSystem.writeFileString(file, 'half').pipe(Effect.orDie);

              return yield* ArchiveFailed.make({
                fix: 'Free space.',
                message: 'The disk is full.',
              });
            }),
          }),
        ),
        Effect.flip,
      );

      const half = yield* Ref.get(written);

      const left = yield* Effect.filter([path.dirname(packed), path.dirname(half)], fileSystem.exists, {
        concurrency: 1,
      });

      const entries = yield* fileSystem.readDirectory(root);

      assert.isFalse(String.startsWith(packed, root));
      assert.strictEqual(failure.message, 'The disk is full.');
      assert.isTrue(Array.isReadonlyArrayEmpty(left));
      assert.deepStrictEqual(entries, ['dist']);
    });
  });

  it.effect('packs through the fake of the scenarios, each file by its path from the top', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const world = yield* makeWorld();

      const root = yield* workspaceOf({
        'dist/widgets/lib/a': 'a',
        LICENSE: 'MIT',
      });

      const packed = yield* readyReleaseFile(root, archiveOf('dist/widgets', 'LICENSE'), '1.2.0').pipe(inWorld(world, 'attach'));
      const text = yield* fileSystem.readFileString(packed.file);

      assert.strictEqual(text, '{"widgets/lib/a":"a","LICENSE":"MIT"}');
    });
  });
});
