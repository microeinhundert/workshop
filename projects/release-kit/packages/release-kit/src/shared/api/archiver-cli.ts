import { type ProcessRun, type ProcessUnfinished, unfinishedReport } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Option, Predicate, String, Struct, Tuple } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import type { ArchiveEntry } from '#src/shared/api/archiver.ts';
import { type BoundedCommand, exitedWords, runBoundedCommand, type Spawner } from '#src/shared/api/bounded-command.ts';
import { ArchiveFailed } from '#src/shared/model/archive-failures.ts';

/**
 * How long packing may take: gzip runs on one core, so an archive near GitHub's limit takes minutes.
 */
const PACK_TIMEOUT = Duration.minutes(30);

/**
 * How long `tar` may take to print its version.
 */
const VERSION_TIMEOUT = Duration.seconds(30);

/**
 * The system's own `tar`, tried before any other on the path, since only macOS's own keeps the extended attributes a
 * signature can be stored in.
 */
const SYSTEM_TAR = '/usr/bin/tar';

/**
 * The variables that change what `tar` or its gzip does, each removed: with `COPYFILE_DISABLE` macOS's `tar` drops
 * extended attributes and with them signatures, and the others add options.
 */
const TAR_ENVIRONMENT = {
  COPYFILE_DISABLE: undefined,
  GZIP: undefined,
  TAR_OPTIONS: undefined,
  TAR_WRITER_OPTIONS: undefined,
};

/**
 * The option that has bsdtar pack a file with holes as a plain file. Without it, such a file is written in GNU's sparse
 * form, which BusyBox's `tar` and npm's unpack to another name and size without a word. bsdtar has it since libarchive
 * 3.6.0 and macOS's since macOS 15.4, while Node.js 26 runs from 13.5 on ({@link LACKS_PLAIN_HOLES}).
 */
const PLAIN_HOLES = '--no-read-sparse';

/**
 * What a bsdtar that lacks {@link PLAIN_HOLES} prints before it reads any file.
 */
const LACKS_PLAIN_HOLES = /Option --no-read-sparse is not supported/u;

/**
 * The makes of `tar` release-kit packs with: what its version says, and the options that name no owner and, for
 * bsdtar, pack holes plainly, which GNU `tar` does where `--sparse` is left out; for GNU `tar`, keep the extended
 * attributes a user sets and take a file name with a colon as a file on this machine.
 */
const TAR_MAKES = [
  {
    options: [PLAIN_HOLES, '--uid', '0', '--gid', '0', '--uname', '', '--gname', ''],
    version: 'bsdtar',
  },
  {
    options: ['--force-local', '--xattrs', '--xattrs-include=user.*', '--owner=0', '--group=0', '--numeric-owner'],
    version: 'GNU tar',
  },
];

/**
 * What a full disk makes `tar` or its gzip print.
 */
const FULL_DISK = /No space left on device|Write error|Disk quota exceeded/u;

/**
 * What bsdtar warns with, exiting with code 0, where it packs a file without its extended attributes.
 */
const LOST_ATTRIBUTES = /extended attribute/u;

/**
 * The first line a run of `tar` printed to standard error that a pattern matches.
 */
const printedLine = (run: ProcessRun, pattern: RegExp) => {
  return Array.findFirst(String.split(run.stderr, '\n'), (printed) => {
    return pattern.test(printed);
  });
};

/**
 * Runs a `tar` command to its end, whatever code it exits with.
 */
const runTar = (spawner: Spawner, command: Omit<BoundedCommand, 'options'>) => {
  return runBoundedCommand(spawner, {
    ...command,
    options: {
      env: TAR_ENVIRONMENT,
      extendEnv: true,
    },
  });
};

/**
 * The failure of a `tar` command that did not run to its end, which a person's machine can see as a runner does.
 */
const unfinishedTar = (line: readonly string[]) => {
  return (error: ProcessUnfinished) => {
    return ArchiveFailed.make({
      fix: 'Run release-kit again; should `tar` not end by itself again, run the command by hand to see what it does.',
      message: `${unfinishedReport(`\`${Array.join(line, ' ')}\``, error.reason).message}.`,
    });
  };
};

/**
 * What a program prints as its version, nothing where it is not there.
 */
const printedVersion = (spawner: Spawner, program: string) => {
  const line = Tuple.make(program, '--version');

  return runTar(spawner, {
    line,
    timeout: VERSION_TIMEOUT,
  }).pipe(
    Effect.map(Struct.get('stdout')),
    Effect.catchTag('ProcessUnfinished', (error) => {
      if (Predicate.isTagged(error.reason, 'ProcessNotStarted')) {
        return Effect.succeed('');
      }

      return Effect.fail(unfinishedTar(line)(error));
    }),
  );
};

/**
 * A program with the options of its make, none where it is not there or is a `tar` of another make.
 */
const usableTar = Effect.fnUntraced(function* (spawner: Spawner, program: string) {
  const printed = yield* printedVersion(spawner, program);

  const make = Array.findFirst(TAR_MAKES, ({ version }) => {
    return String.includes(printed, version);
  });

  return Option.map(make, ({ options }) => {
    return {
      options,
      program,
    };
  });
});

/**
 * The first `tar` release-kit can pack with, and its options.
 */
const findTar = Effect.fnUntraced(function* (spawner: Spawner) {
  const system = yield* usableTar(spawner, SYSTEM_TAR);

  if (Option.isSome(system)) {
    return system.value;
  }

  const other = yield* usableTar(spawner, 'tar');

  return yield* Effect.fromOption(other, () => {
    return ArchiveFailed.make({
      fix: 'Install GNU tar or bsdtar on this machine, then run release-kit again.',
      message: 'release-kit found no `tar` it can pack with.',
    });
  });
});

/**
 * An entry's name as `tar` reads it as a file: one that starts with `-` would be an option, and one that starts with
 * `@` an archive to merge.
 */
const asOperand = (name: string) => {
  if (/^[-@]/u.test(name)) {
    return `./${name}`;
  }

  return name;
};

/**
 * The failure of a `tar` that exited with another code than 0: one too old and a full disk by their lines, anything
 * else as printed.
 */
const packingFailure = (line: readonly string[], file: string, run: ProcessRun) => {
  if (Option.isSome(printedLine(run, LACKS_PLAIN_HOLES))) {
    return ArchiveFailed.make({
      fix: 'Update macOS to 15.4 or newer, or elsewhere bsdtar to 3.6 or newer, then run release-kit again. Without the update, have a build script make the archive, and attach it with `file` in place of `pack`.',
      message: `This machine’s \`tar\` is too old to pack with: it lacks \`${PLAIN_HOLES}\`, without which a file with large empty stretches arrives broken where another program than macOS’s unpacks it.`,
    });
  }

  return Option.match(printedLine(run, FULL_DISK), {
    onNone: () => {
      return ArchiveFailed.make({
        fix: 'Correct what `tar` reports, and see that nothing writes to the files while they are packed, then run release-kit again.',
        message: exitedWords(line, run),
      });
    },
    onSome: (printed) => {
      return ArchiveFailed.make({
        fix: `Free space on the disk that holds ${file}, or name a folder on another disk in \`TMPDIR\`, then run release-kit again.`,
        message: `\`tar\` could not write ${file}, as on a full disk: ${String.trim(printed)}`,
      });
    },
  });
};

/**
 * Packs entries with the system's `tar`, each from its own folder.
 */
export const packOverCli = (spawner: Spawner) => {
  return Effect.fn('Archiver.pack')(function* (entries: readonly ArchiveEntry[], file: string) {
    const { options, program } = yield* findTar(spawner);

    const operands = Array.flatMap(entries, ({ folder, name }) => {
      return ['-C', folder, asOperand(name)];
    });

    const line = Tuple.make(program, '--create', '--gzip', '--file', file, ...options, ...operands);

    const run = yield* runTar(spawner, {
      line,
      timeout: PACK_TIMEOUT,
    }).pipe(Effect.mapError(unfinishedTar(line)));

    if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
      return yield* packingFailure(line, file, run);
    }

    const lost = printedLine(run, LOST_ATTRIBUTES);

    if (Option.isSome(lost)) {
      return yield* ArchiveFailed.make({
        fix: 'Correct what `tar` reports, then run release-kit again.',
        message: `\`tar\` left out extended attributes, in which a signature can be stored: ${lost.value}`,
      });
    }
  });
};
