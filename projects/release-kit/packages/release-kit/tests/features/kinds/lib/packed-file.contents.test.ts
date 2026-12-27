import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path, String } from 'effect';

import { readyReleaseFile } from '#src/features/kinds/lib/release-file.ts';
import { Archiver } from '#src/shared/api/archiver.ts';
import { succeeds } from '#tests/helpers/real-archives.ts';
import { archiveOf, ready, workspaceOf } from '#tests/helpers/release-file-workspace.ts';

layer(NodeServices.layer)('What packed release files hold', (it) => {
  it.effect.each([
    {
      file: 'dist/widgets/._index.js',
      pack: 'dist/widgets',
      title: 'in a folder',
    },
    {
      file: 'dist/._widgets',
      pack: 'dist/._widgets',
      title: 'as an entry',
    },
  ])('refuses a file $title that macOS’s tar leaves out without a word', ({ file, pack }) => {
    return Effect.gen(function* () {
      const root = yield* workspaceOf({
        'dist/widgets/index.js': 'export {};\n',
        [file]: 'kept\n',
      });

      const failure = yield* ready(root, archiveOf(pack)).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ReleaseFileRefused');
      assert.include(failure.message, `${file} cannot be packed: its name starts with \`._\``);
    });
  });

  it.effect('refuses what is neither a file, a folder nor a link', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* workspaceOf({
        'dist/widgets/a': 'a',
      });

      yield* succeeds('mkfifo', path.join(root, 'dist/widgets/pipe'));

      const failure = yield* ready(root, archiveOf('dist/widgets')).pipe(Effect.flip);

      assert.include(failure.message, 'dist/widgets/pipe cannot be packed: it is neither a file, a folder nor a link');
    });
  });

  it.effect('refuses a link that is spelled otherwise than what it leads to, where the disk takes both for one name', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* workspaceOf(
        {
          'dist/widgets/lib/a': 'a',
        },
        [['dist/widgets/current', 'Lib/a']],
      );

      const leads = yield* fileSystem.exists(path.join(root, 'dist/widgets/current'));

      // Where the disk tells the two apart, the link dangles, and is packed as it is.
      const said = yield* ready(root, archiveOf('dist/widgets')).pipe(
        Effect.as('packed'),
        Effect.catch((error) => {
          return Effect.succeed(error.message);
        }),
      );

      assert.strictEqual(String.includes(said, 'is a link to `Lib/a`, which is spelled otherwise than what it leads to'), leads);
    });
  });

  it.effect('refuses an archive whose files changed while they were packed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* workspaceOf({
        'dist/widgets/a': 'whole',
        'dist/widgets/b': 'whole',
      });

      const failure = yield* readyReleaseFile(root, archiveOf('dist/widgets'), '1.2.0').pipe(
        Effect.provideService(
          Archiver,
          Archiver.of({
            pack: (_entries, file) => {
              return fileSystem.writeFileString(path.join(root, 'dist/widgets/b'), 'cut').pipe(Effect.andThen(fileSystem.writeFileString(file, 'archive')), Effect.orDie);
            },
          }),
        ),
        Effect.flip,
      );

      assert.strictEqual(failure.message, `\`widgets-1.2.0.tar.gz\` may not hold what was built: ${path.join(root, 'dist/widgets/b')} changed while it was packed.`);
    });
  });

  it.effect('takes a path through a file as missing', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceOf({
        dist: 'a file',
      });

      const failure = yield* ready(root, archiveOf('dist/widgets')).pipe(Effect.flip);

      assert.include(failure.message, 'is not there');
    });
  });
});
