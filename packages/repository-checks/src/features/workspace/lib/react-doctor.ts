import { PROCESS_GRACE, runTool, thrownText } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Function, Option, Path, Record, Schema, String, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { ReactDoctorUnanswered } from '#src/features/workspace/lib/react-doctor-failures.ts';

/**
 * The configuration that says which rules hold: the repository's at its root, and one in a workspace that adds to it.
 */
const CONFIG_FILE = 'doctor.config.ts';

/**
 * How many of the files React Doctor did not read a message names.
 */
const TOLD_FILES = 3;

/**
 * React Doctor's program, below the repository's root.
 */
const PROGRAM = 'node_modules/react-doctor/bin/react-doctor.js';

/**
 * How long a run may take. It takes a few seconds, and a minute while every core is taken.
 */
const DEADLINE = Duration.minutes(5);

/**
 * How many characters of the report tell why a run ended badly that says nothing on standard error.
 */
const TOLD = 2000;

/**
 * How React Doctor runs: it sends nothing, reads every file anew and gives its whole report on standard output. The
 * exit code tells nothing then, since the report does.
 */
const FLAGS = ['--no-telemetry', '--no-supply-chain', '--no-cache', '--scope', 'full', '--blocking', 'none', '--json', '--json-compact'];

/**
 * What the program runs with beside the inherited environment: no usage data and no crash report, from the first line
 * it runs, and no warning of Node's own among what it says on standard error.
 */
const ENVIRONMENT = {
  NODE_NO_WARNINGS: '1',
  REACT_DOCTOR_NO_TELEMETRY: '1',
};

/**
 * What React Doctor found at one place of a workspace, its file given from the workspace's folder. A finding about
 * the workspace as a whole, such as a dependency nothing uses, stands on line 0 of its manifest.
 */
const DiagnosticSchema = Schema.Struct({
  filePath: Schema.String,
  help: Schema.String,
  line: Schema.Int,
  message: Schema.String,
  plugin: Schema.String,
  rule: Schema.String,
});

/**
 * What React Doctor found at one place of a workspace.
 */
export type ReactDiagnostic = typeof DiagnosticSchema.Type;

/**
 * What React Doctor says of one workspace: what it found, the files it read, given from the workspace's folder, and
 * the passes it left out with its reasons, which it otherwise tells nobody.
 */
const ProjectReportSchema = Schema.Struct({
  analyzedFiles: Schema.Array(Schema.String),
  diagnostics: Schema.Array(DiagnosticSchema),
  directory: Schema.String,
  skippedCheckReasons: Schema.Record(Schema.String, Schema.String).pipe(Schema.withDecodingDefault(Effect.succeed({}))),
  skippedChecks: Schema.Array(Schema.String),
});

/**
 * What React Doctor says of one workspace.
 */
type ProjectReport = typeof ProjectReportSchema.Type;

/**
 * Reads the report React Doctor prints.
 */
const decodeReport = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      ok: Schema.Literal(true),
      projects: Schema.Array(ProjectReportSchema),
    }),
  ),
);

/**
 * A pass React Doctor makes unless a configuration turns it off, which its report does not mention.
 */
const PassSchema = Schema.Literal(true).pipe(Schema.optionalKey);

/**
 * Reads a configuration's module, which may turn a rule off and no pass.
 */
const decodeConfig = Schema.decodeUnknownEffect(
  Schema.Struct({
    default: Schema.Struct({
      deadCode: PassSchema,
      lint: PassSchema,
    }),
  }),
);

/**
 * The failure of a configuration, given by its path from the root, that cannot be used, with what the load threw or
 * failed with.
 */
const unusable = (file: string) => {
  return (cause: unknown) => {
    return ReactDoctorUnanswered.make({
      cause,
      message: `${file} cannot be used: ${thrownText(cause)}`,
    });
  };
};

/**
 * Loads a configuration, given by its path from the root, as Node does, since React Doctor goes on without one it
 * cannot load, and says so nowhere in its report. React Doctor loads it with a loader of its own, so one that only that
 * loader refuses is not seen.
 */
const loadConfig = Effect.fnUntraced(function* (root: string, file: string) {
  const path = yield* Path.Path;
  const url = yield* path.toFileUrl(path.join(root, file));

  yield* Effect.tryPromise({
    catch: unusable(file),
    try: () => {
      return import(url.href);
    },
  }).pipe(
    Effect.andThen(decodeConfig),
    Effect.catchTag('SchemaError', (error) => {
      return Effect.fail(unusable(file)(error));
    }),
  );
});

/**
 * A workspace with React code: its folder from the root, and the paths of its modules from that folder, all of which
 * React Doctor has to read.
 */
interface ReactWorkspace {
  readonly folder: string;
  readonly modules: readonly string[];
}

/**
 * Loads the root's configuration, and that of each workspace which has one.
 */
const loadConfigs = (root: string, workspaces: readonly ReactWorkspace[]) => {
  const configured = Array.filter(workspaces, ({ modules }) => {
    return Array.contains(modules, CONFIG_FILE);
  });

  const files = Array.map(configured, ({ folder }) => {
    return `${folder}/${CONFIG_FILE}`;
  });

  return Effect.forEach(
    [CONFIG_FILE, ...files],
    (file) => {
      return loadConfig(root, file);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * What the program printed for these workspaces, given by their folders. A word on standard error is a rule it does not
 * know or a part it left out, so the report beside it is not the whole answer.
 */
const printedReport = Effect.fnUntraced(function* (root: string, folders: readonly string[]) {
  const path = yield* Path.Path;

  const command = ChildProcess.make('node', [path.join(root, PROGRAM), '--project', Array.join(folders, ','), ...FLAGS], {
    cwd: root,
    env: ENVIRONMENT,
    extendEnv: true,
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  const { exitCode, output, stdout } = yield* runTool('React Doctor', command, DEADLINE);
  const warning = String.trim(String.slice(output, stdout.length));

  if (exitCode !== 0 || String.isNonEmpty(warning)) {
    return yield* ReactDoctorUnanswered.make({
      message: `React Doctor ended with exit code ${exitCode} and said: ${String.isEmpty(warning) ? String.takeLeft(stdout, TOLD) : warning}`,
    });
  }

  return stdout;
});

/**
 * What React Doctor says of one workspace, given by its folder: what it found, and why the answer is not whole, a
 * sentence each.
 */
export interface WorkspaceReport {
  readonly diagnostics: readonly ReactDiagnostic[];
  readonly folder: string;
  readonly gaps: readonly string[];
}

/**
 * Why the answer about a workspace is not whole: each pass React Doctor left out of it, and the modules it did not
 * read.
 */
const gapsOf = ({ analyzedFiles, skippedCheckReasons, skippedChecks }: ProjectReport, modules: readonly string[]) => {
  const passes = Array.dedupe([...skippedChecks, ...Record.keys(skippedCheckReasons)]);

  const leftOut = Array.map(passes, (pass) => {
    const reason = Option.getOrElse(Record.get(skippedCheckReasons, pass), Function.constant('it gives no reason'));

    return `it left out \`${pass}\` (${reason})`;
  });

  const unread = Array.difference(modules, analyzedFiles);

  if (Array.isReadonlyArrayEmpty(unread)) {
    return leftOut;
  }

  const more = unread.length > TOLD_FILES ? ', …' : '';

  return [...leftOut, `it did not read ${unread.length} of its modules (${Array.join(Array.take(unread, TOLD_FILES), ', ')}${more})`];
};

/**
 * What the report says of a workspace, whose absolute path is given beside it.
 */
const workspaceReport = (projects: readonly ProjectReport[], { folder, modules }: ReactWorkspace, directory: string): WorkspaceReport => {
  const reported = Array.findFirst(projects, (project) => {
    return project.directory === directory;
  });

  return Option.match(reported, {
    onNone: () => {
      return {
        diagnostics: [],
        folder,
        gaps: ['its report does not hold the workspace'],
      };
    },
    onSome: (project) => {
      return {
        diagnostics: project.diagnostics,
        folder,
        gaps: gapsOf(project, modules),
      };
    },
  });
};

/**
 * What React Doctor finds in these workspaces of a repository, one report each. It fails where a configuration cannot
 * be used or the run gives no whole answer, since React Doctor itself passes over both.
 */
export const reactReports = Effect.fn('reactReports')(function* (root: string, workspaces: readonly ReactWorkspace[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folders = Array.map(workspaces, Struct.get('folder'));

  yield* loadConfigs(root, workspaces);

  // React Doctor names a workspace by its resolved folder.
  const resolvedRoot = yield* fileSystem.realPath(root);

  const { projects } = yield* Effect.flatMap(printedReport(root, folders), decodeReport).pipe(
    Effect.catchTag(['SchemaError', 'ToolFailed'], (cause) => {
      return ReactDoctorUnanswered.make({
        cause,
        message: `React Doctor gave no report that can be read: ${cause.message}`,
      });
    }),
  );

  return Array.map(workspaces, (workspace) => {
    return workspaceReport(projects, workspace, path.join(resolvedRoot, workspace.folder));
  });
});
