import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failing, printing, type ProcessAnswer, scriptedSpawner, signalled, type StartedProcess, temporaryDirectory, UNSTARTABLE } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Option, Path, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { Archiver } from '#src/shared/api/archiver.ts';
import { membersOf, ran, succeeds, unpacked } from '#tests/helpers/real-archives.ts';

/**
 * The size of a file that is a hole but for its start: large enough for APFS, which keeps no hole under about 16 MiB.
 */
const HOLED_SIZE = 40 * 2 ** 20;

/**
 * What macOS's `tar` prints as its version.
 */
const BSD_TAR = printing('bsdtar 3.5.3 - libarchive 3.7.4 zlib/1.2.12\n');

/**
 * What GNU `tar` prints as its version.
 */
const GNU_TAR = printing('tar (GNU tar) 1.35\nCopyright (C) 2023 Free Software Foundation, Inc.\n');

/**
 * Packs the entry `widgets` of `/work/dist` over scripted processes,
 * answering the failure, none for a success, and the processes started.
 */
const packedOverScript = Effect.fnUntraced(function* (answer: (line: string) => ProcessAnswer) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const spawner = scriptedSpawner(started, answer);

  const failure = yield* Effect.gen(function* () {
    const archiver = yield* Archiver;

    yield* archiver.pack(
      [
        {
          folder: '/work/dist',
          name: 'widgets',
        },
        {
          folder: '/work',
          name: 'LICENSE',
        },
      ],
      '/tmp/out/widgets.tar.gz',
    );
  }).pipe(Effect.provideServiceEffect(Archiver, Archiver.make), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), Effect.flip, Effect.option);

  return {
    failure,
    started: yield* Ref.get(started),
  };
});

/**
 * Answers the version of `tar` as given, and the packing itself.
 */
const answering = (version: ProcessAnswer, packing: ProcessAnswer = printing('')) => {
  return (line: string) => {
    if (String.endsWith(line, '--version')) {
      return version;
    }

    return packing;
  };
};

/**
 * The command lines of the processes started.
 */
const linesOf = (started: readonly StartedProcess[]) => {
  return Array.map(started, (process) => {
    return process.line;
  });
};

layer(NodeServices.layer)('Archiver over the command line', (it) => {
  it.effect('packs each entry from its folder with the bsdtar in /usr/bin, naming no owner', () => {
    return Effect.gen(function* () {
      const { failure, started } = yield* packedOverScript(answering(BSD_TAR));

      assert.deepStrictEqual(failure, Option.none());
      assert.deepStrictEqual(linesOf(started), ['/usr/bin/tar --version', '/usr/bin/tar --create --gzip --file /tmp/out/widgets.tar.gz --no-read-sparse --uid 0 --gid 0 --uname  --gname  -C /work/dist widgets -C /work LICENSE']);
    });
  });

  it.effect('packs with the GNU tar of the path where /usr/bin holds none, with its own options', () => {
    return Effect.gen(function* () {
      const { failure, started } = yield* packedOverScript((line) => {
        if (String.startsWith(line, '/usr/bin/tar')) {
          return UNSTARTABLE;
        }

        return answering(GNU_TAR)(line);
      });

      assert.deepStrictEqual(failure, Option.none());
      assert.deepStrictEqual(linesOf(started), [
        '/usr/bin/tar --version',
        'tar --version',
        'tar --create --gzip --file /tmp/out/widgets.tar.gz --force-local --xattrs --xattrs-include=user.* --owner=0 --group=0 --numeric-owner -C /work/dist widgets -C /work LICENSE',
      ]);
    });
  });

  it.effect('takes from the packing the variables that would change what tar does', () => {
    return Effect.gen(function* () {
      const { started } = yield* packedOverScript(answering(BSD_TAR));

      assert.deepStrictEqual(
        Option.map(Array.last(started), (process) => {
          return process.env;
        }),
        Option.some({
          extends: true,
          variables: {
            COPYFILE_DISABLE: undefined,
            GZIP: undefined,
            TAR_OPTIONS: undefined,
            TAR_WRITER_OPTIONS: undefined,
          },
        }),
      );
    });
  });

  it.effect.each([
    {
      answer: answering(UNSTARTABLE),
      fix: 'Install GNU tar or bsdtar on this machine, then run release-kit again.',
      message: 'release-kit found no `tar` it can pack with.',
      title: 'no tar',
    },
    {
      answer: answering(printing('BusyBox v1.37\n')),
      fix: 'Install GNU tar or bsdtar on this machine, then run release-kit again.',
      message: 'release-kit found no `tar` it can pack with.',
      title: 'a tar of another make',
    },
    {
      answer: answering(BSD_TAR, failing('tar: Write error\n')),
      fix: 'Free space on the disk that holds /tmp/out/widgets.tar.gz, or name a folder on another disk in `TMPDIR`, then run release-kit again.',
      message: '`tar` could not write /tmp/out/widgets.tar.gz, as on a full disk: tar: Write error',
      title: 'a full disk under bsdtar',
    },
    {
      answer: answering(GNU_TAR, failing('gzip: stdout: No space left on device\ntar: Child returned status 1\n')),
      fix: 'Free space on the disk that holds /tmp/out/widgets.tar.gz, or name a folder on another disk in `TMPDIR`, then run release-kit again.',
      message: '`tar` could not write /tmp/out/widgets.tar.gz, as on a full disk: gzip: stdout: No space left on device',
      title: 'a full disk under GNU tar',
    },
    {
      answer: answering(BSD_TAR, failing("tar: widgets/secret: Couldn't open: Permission denied\n")),
      fix: 'Correct what `tar` reports, and see that nothing writes to the files while they are packed, then run release-kit again.',
      message: "exited with 1: tar: widgets/secret: Couldn't open: Permission denied",
      title: 'a file tar cannot read',
    },
    {
      answer: answering(BSD_TAR, failing('tar: Option --no-read-sparse is not supported\nUsage:\n  List:    tar -tf <archive-filename>\n')),
      fix: 'Update macOS to 15.4 or newer, or elsewhere bsdtar to 3.6 or newer, then run release-kit again. Without the update, have a build script make the archive, and attach it with `file` in place of `pack`.',
      message: 'This machine’s `tar` is too old to pack with: it lacks `--no-read-sparse`, without which a file with large empty stretches arrives broken where another program than macOS’s unpacks it.',
      title: 'a bsdtar too old to leave holes out',
    },
    {
      answer: answering(BSD_TAR, {
        exitCode: 0,
        stderr: 'tar: Could not open extended attribute file\n',
        stdout: '',
      }),
      fix: 'Correct what `tar` reports, then run release-kit again.',
      message: '`tar` left out extended attributes, in which a signature can be stored: tar: Could not open extended attribute file',
      title: 'attributes tar only warns about',
    },
    {
      answer: answering(BSD_TAR, signalled('SIGKILL')),
      fix: 'Run release-kit again; should `tar` not end by itself again, run the command by hand to see what it does.',
      message: 'was stopped by SIGKILL before it finished.',
      title: 'a tar that is killed',
    },
  ])('fails with its next step on $title', ({ answer, fix, message }) => {
    return Effect.gen(function* () {
      const { failure } = yield* packedOverScript(answer);

      assert.include(
        Option.match(failure, {
          onNone: Function.constant(''),
          onSome: (failed) => {
            return failed.message;
          },
        }),
        message,
      );
      assert.deepStrictEqual(
        Option.map(failure, (failed) => {
          return failed.fix;
        }),
        Option.some(fix),
      );
    });
  });

  it.effect('packs a file with a hole as a plain file, which every program unpacks', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        widgets: 'built\n',
      });

      const file = path.join(root, 'widgets.tar.gz');

      yield* fileSystem.truncate(path.join(root, 'widgets'), HOLED_SIZE);

      const archiver = yield* Archiver.make;

      yield* archiver.pack(
        [
          {
            folder: root,
            name: 'widgets',
          },
        ],
        file,
      );

      // An archive's own `tar` hides how it holds a file, so its bytes are searched for the names of the sparse form.
      const { printed } = yield* ran('/bin/sh', '-c', 'gzip -dc "$0" | LC_ALL=C grep -a -c GNU.sparse', file);

      assert.strictEqual(printed, '0');
    });
  });

  it.effect('packs entries whose names read as options or archives as the files they are, owned by nobody', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'in/--exclude=kept': 'an option\n',
        'in/-C': 'another\n',
        'in/@acme/index.js': 'a scope\n',
        'in/kept/ünï': 'kept\n',
        'other/planted': 'planted\n',
      });

      const inside = path.join(root, 'in');

      yield* succeeds('tar', '--create', '--gzip', '--file', path.join(inside, '@other.tgz'), '-C', path.join(root, 'other'), 'planted');

      const archiver = yield* Archiver.make;
      const file = path.join(root, 'out.tar.gz');

      yield* archiver.pack(
        Array.map(['--exclude=kept', '-C', '@acme', '@other.tgz', 'kept'], (name) => {
          return {
            folder: inside,
            name,
          };
        }),
        file,
      );

      const folder = yield* unpacked(file);
      const top = yield* fileSystem.readDirectory(folder);
      const kept = yield* fileSystem.readFileString(path.join(folder, 'kept/ünï'));
      const listed = yield* succeeds('tar', '--list', '--verbose', '--numeric-owner', '--gzip', '--file', file);
      const members = yield* membersOf(file);

      assert.sameMembers(top, ['--exclude=kept', '-C', '@acme', '@other.tgz', 'kept']);
      assert.strictEqual(kept, 'kept\n');
      assert.notInclude(members, 'planted');
      assert.isTrue(
        Array.every(String.split(listed, '\n'), (line) => {
          return /^\S+\s+(?:0\/0|\d+\s+0\s+0)\s/u.test(line);
        }),
        listed,
      );
    });
  });
});
