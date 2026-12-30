import { Array, Duration, Effect, type FileSystem, Match, pipe, Predicate, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { type BoundedCommand, exitedWords, runBoundedCommand, type Spawner } from '#src/shared/api/bounded-command.ts';
import { runBuildCommand } from '#src/shared/api/build-command.ts';
import type { SiteBuild } from '#src/shared/api/site.ts';
import { unfinishedWords } from '#src/shared/api/unfinished-process.ts';
import { SiteCommandFailed } from '#src/shared/model/site-failures.ts';

/**
 * How long a site's build may take before it is stopped, outside the workflow's build job, whose own limit says it
 * there (`buildTimeLeft`): a docs site with its tests builds in minutes.
 */
const BUILD_TIMEOUT = Duration.minutes(30);

/**
 * How long packing or unpacking a site may take.
 */
const TAR_TIMEOUT = Duration.minutes(5);

/**
 * The variable the build reads the base path GitHub Pages serves the site under from
 * (`/<repository>`, or empty for a custom domain), as `actions/configure-pages` gives it.
 */
const BASE_PATH_VARIABLE = 'PAGES_BASE_PATH';

/**
 * A command with the fix of its failure.
 */
interface SiteCommand extends BoundedCommand {
  readonly fix: string;
}

/**
 * Runs a command to its end, failing with its fix where it exits with another code than 0.
 */
const runSiteCommand = Effect.fnUntraced(function* (spawner: Spawner, command: SiteCommand) {
  const run = yield* Effect.mapError(runBoundedCommand(spawner, command), (error) => {
    return SiteCommandFailed.make(
      unfinishedWords({
        line: Array.join(command.line, ' '),
        tool: 'the command',
      })(error),
    );
  });

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* SiteCommandFailed.make({
      fix: command.fix,
      message: exitedWords(command.line, run),
    });
  }

  return run.stdout;
});

/**
 * How a site is built: the command, where it runs, and the command a person repeats it with.
 */
interface BuildLine {
  readonly cwd: string;
  readonly line: BoundedCommand['line'];
  readonly repeat: string;
}

/**
 * The command that builds a site: a script of the manifest in the workspace's folder, as release files are built, or
 * the turbo task of the workspace (with the tasks it depends on) in the repository's root.
 */
const buildLine = ({ builder, folder, root, workspace }: SiteBuild) => {
  return Match.value(builder.kind).pipe(
    Match.withReturnType<BuildLine>(),
    Match.when('script', () => {
      return {
        cwd: folder,
        line: ['npm', 'run', '--silent', '--', builder.name],
        repeat: `npm run ${builder.name} --workspace=${workspace}`,
      };
    }),
    Match.when('task', () => {
      return {
        cwd: root,
        line: ['npx', '--no-install', 'turbo', 'run', builder.name, `--filter=${workspace}`],
        repeat: `npx turbo run ${builder.name} --filter=${workspace}`,
      };
    }),
    Match.exhaustive,
  );
};

/**
 * The environment of a site's build: the job's, with the base path.
 */
const buildEnvironment = (basePath: string) => {
  return {
    [BASE_PATH_VARIABLE]: basePath,
    // The build runs the target's own code, which has no use for the
    // workflow's token: it is removed, under both names the GitHub CLI reads.
    GH_TOKEN: undefined,
    GITHUB_TOKEN: undefined,
  };
};

/**
 * Checks that the folder a build was to write the site into is there after it.
 */
const checkOutput = Effect.fnUntraced(function* (fileSystem: FileSystem.FileSystem, { builder, output, workspace }: SiteBuild) {
  const written = yield* Effect.mapError(fileSystem.exists(output), (error) => {
    return SiteCommandFailed.make({
      fix: 'Check that the folder can be read, then rerun the job.',
      message: `The site's output folder ${output} could not be read: ${error.message}.`,
    });
  });

  if (!written) {
    return yield* SiteCommandFailed.make({
      fix: `Correct the target's \`outputDirectory\`, or the \`${builder.name}\` ${builder.kind}, so that the build writes the site there.`,
      message: `The \`${builder.name}\` ${builder.kind} of ${workspace} wrote no ${output}.`,
    });
  }
});

/**
 * Builds a site with its script or turbo task, the base path in {@link BASE_PATH_VARIABLE};
 * the folder it was to write must be there afterwards.
 */
const build = (spawner: Spawner, fileSystem: FileSystem.FileSystem) => {
  return Effect.fn('Site.build')(function* (site: SiteBuild) {
    const { cwd, line, repeat } = buildLine(site);

    yield* runBuildCommand(spawner, {
      failed: (words) => {
        return SiteCommandFailed.make(words);
      },
      fix: `Run \`${repeat}\` and correct what it reports, then rerun the job.`,
      line,
      options: {
        cwd,
        env: buildEnvironment(site.basePath),
        extendEnv: true,
      },
      tool: 'the command',
      usual: BUILD_TIMEOUT,
    });

    yield* checkOutput(fileSystem, site);
  });
};

/**
 * Packs a folder's contents into a gzipped tarball.
 */
const archive = (spawner: Spawner) => {
  return Effect.fn('Site.archive')(function* (folder: string, file: string) {
    yield* runSiteCommand(spawner, {
      fix: 'Rerun the job.',
      line: ['tar', '--create', '--gzip', '--file', file, '--directory', folder, '.'],
      options: {},
      timeout: TAR_TIMEOUT,
    });
  });
};

/**
 * Whether a line of `tar --list --verbose` names a file (`-`) or a folder (`d`), the only members a site build holds.
 */
const isPlainMember = (line: string) => {
  return pipe(line, String.startsWith('-')) || pipe(line, String.startsWith('d'));
};

/**
 * Lists a gzipped tarball's members, failing where any is not a file or a folder: a link (symbolic or hard), a device
 * or a pipe could reach outside the folder it is unpacked into.
 */
const plainMembersOnly = Effect.fnUntraced(function* (spawner: Spawner, file: string) {
  const listing = yield* runSiteCommand(spawner, {
    fix: 'Rerun the job, so that the site build is downloaded again.',
    line: ['tar', '--list', '--verbose', '--gzip', '--file', file],
    options: {},
    timeout: TAR_TIMEOUT,
  });

  const others = pipe(String.split(listing, '\n'), Array.filter(String.isNonEmpty), Array.filter(Predicate.not(isPlainMember)));

  if (Array.isReadonlyArrayNonEmpty(others)) {
    return yield* SiteCommandFailed.make({
      fix: "Release a new version whose site build holds only files and folders: the target's output must not contain links.",
      message: `The site build ${file} holds members other than files and folders, which release-kit never unpacks: ${Array.join(others, '; ')}.`,
    });
  }
});

/**
 * Unpacks a gzipped tarball into a folder, made where it is missing, once its members are only files and folders; the
 * files belong to the runner's user, whatever owner the tarball names.
 */
const extract = (spawner: Spawner, fileSystem: FileSystem.FileSystem) => {
  return Effect.fn('Site.extract')(function* (file: string, folder: string) {
    yield* plainMembersOnly(spawner, file);
    yield* Effect.mapError(
      fileSystem.makeDirectory(folder, {
        recursive: true,
      }),
      (error) => {
        return SiteCommandFailed.make({
          fix: 'Check that the folder can be written, then rerun the job.',
          message: `The folder ${folder} to unpack the site into could not be made: ${error.message}.`,
        });
      },
    );

    yield* runSiteCommand(spawner, {
      fix: 'Rerun the job, so that the site build is downloaded again.',
      line: ['tar', '--extract', '--no-same-owner', '--gzip', '--file', file, '--directory', folder],
      options: {},
      timeout: TAR_TIMEOUT,
    });
  });
};

/**
 * A site's build and its packing over the command line: npm or turbo for the build, `tar` for the tarball.
 */
export const siteOverCli = (spawner: Spawner, fileSystem: FileSystem.FileSystem) => {
  return {
    archive: archive(spawner),
    build: build(spawner, fileSystem),
    extract: extract(spawner, fileSystem),
  };
};
