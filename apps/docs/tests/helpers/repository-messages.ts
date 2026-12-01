import { assert } from '@effect/vitest';
import { runProcess } from '@studio/effect-kit';
import { Array, Duration, Effect, FileSystem, Function, Option, Path, pipe, Record, Schema, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { harnessKitDist } from '#src/shared/lib/generated-pages.ts';
import { CONTENT_FOLDER } from '#tests/helpers/docs-files.ts';

/**
 * How long the case may run: a few git commands and hook runs per page.
 */
export const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(3));

/**
 * The fields of a hook call's payload, by Claude Code's names.
 */
type HookFields = { readonly [Name in string]: Schema.Json };

/**
 * Files of a repository, by their path in it.
 */
type RepositoryFiles = { readonly [File in string]: string };

/**
 * A step of a session in the page's repository: a hook event and the call's fields beyond the session's own, for the
 * repository's folder.
 */
export interface HookStep {
  readonly event: 'PostToolUse' | 'PreToolUse' | 'Stop';
  readonly fields: (folder: string) => HookFields;
}

/**
 * A message that needs a real repository: the pages that quote it and its configuration, the folder they name as the project, the
 * branch the repository holds with the subjects of the commits on it and its files, the hook calls of the session, and
 * what the agent reads after the last one, as the page quotes it.
 */
export interface RepositoryMessage {
  readonly branch: string;
  readonly commits?: readonly string[];
  readonly config: string;
  readonly files: RepositoryFiles;
  readonly pages: readonly string[];
  readonly project: string;
  readonly steps: readonly HookStep[];
  readonly text: string;
}

/**
 * A Bash call of the given command.
 */
export const bash = (command: string): HookStep => {
  return {
    event: 'PreToolUse',
    fields: Function.constant({
      tool_input: {
        command,
      },
      tool_name: 'Bash',
    }),
  };
};

/**
 * A Bash call of the given command from a subagent of the given type.
 */
export const subagentBash = (command: string, agentType: string): HookStep => {
  return {
    event: 'PreToolUse',
    fields: Function.constant({
      agent_id: 'agent-1',
      agent_type: agentType,
      tool_input: {
        command,
      },
      tool_name: 'Bash',
    }),
  };
};

/**
 * A Bash call of the given command, after it ran.
 */
export const ranBash = (command: string): HookStep => {
  return {
    event: 'PostToolUse',
    fields: Function.constant({
      tool_input: {
        command,
      },
      tool_name: 'Bash',
      tool_response: {},
    }),
  };
};

/**
 * An edit of the given file of the project, after it ran.
 */
export const edited = (file: string): HookStep => {
  return {
    event: 'PostToolUse',
    fields: (folder) => {
      return {
        tool_input: {
          file_path: `${folder}/${file}`,
        },
        tool_name: 'Edit',
        tool_response: {},
      };
    },
  };
};

/**
 * The agent ending its turn.
 */
export const STOP: HookStep = {
  event: 'Stop',
  fields: Function.constant({
    stop_hook_active: false,
  }),
};

/**
 * The block of a stop or an edit check, which Claude Code reads from standard output as JSON.
 */
const decodeBlock = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      reason: Schema.String,
    }),
  ),
);

/**
 * Writes a hook call's payload as the JSON Claude Code sends.
 */
const encodePayload = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The date of every commit of a repository the case makes, so the commits, and the stop command that names one by its
 * hash, read the same in every run.
 */
const COMMIT_DATE = '2026-12-01T10:00:00Z';

/**
 * Runs a command in the given folder, with the commit date fixed, and fails the case unless it succeeds.
 */
const runIn = Effect.fn('runIn')(function* (folder: string, command: string, args: readonly string[]) {
  const run = yield* runProcess(
    ChildProcess.make(command, args, {
      cwd: folder,
      env: {
        GIT_AUTHOR_DATE: COMMIT_DATE,
        GIT_COMMITTER_DATE: COMMIT_DATE,
      },
      extendEnv: true,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );

  assert.strictEqual(run.exitCode, 0, `${command} ${Array.join(args, ' ')}: ${run.stderr}`);

  return run;
});

/**
 * The name and email of every commit of a repository the case makes.
 */
const IDENTITY = ['-c', 'user.email=docs@example.com', '-c', 'user.name=Docs'];

/**
 * A repository like the reader's in the given folder: a first commit on `main`, an `origin` whose `HEAD` names it as the
 * default branch (the git guards tell shared branches by it), and the given branch with empty commits of the given
 * subjects.
 */
const initRepository = Effect.fn('initRepository')(function* (folder: string, branch: string, commits: readonly string[]) {
  yield* runIn(folder, 'git', ['init', '--quiet', '--initial-branch', 'main']);
  yield* runIn(folder, 'git', [...IDENTITY, 'commit', '--quiet', '--allow-empty', '--message', 'Start']);
  yield* runIn(folder, 'git', ['remote', 'add', 'origin', 'https://example.invalid/shop.git']);
  yield* runIn(folder, 'git', ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  yield* runIn(folder, 'git', ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main']);
  yield* runIn(folder, 'git', ['switch', '--quiet', '--force-create', branch]);

  yield* Effect.forEach(
    commits,
    (subject) => {
      return runIn(folder, 'git', [...IDENTITY, 'commit', '--quiet', '--allow-empty', '--message', subject]);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Writes the given files into the folder; a file below `node_modules/.bin/` is executable, as npm links it.
 */
const writeFiles = Effect.fn('writeFiles')(function* (folder: string, files: RepositoryFiles) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    Record.toEntries(files),
    Effect.fnUntraced(function* ([file, text]: readonly [string, string]) {
      yield* fileSystem.makeDirectory(path.dirname(path.join(folder, file)), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(folder, file), text, {
        mode: pipe(file, String.startsWith('node_modules/.bin/')) ? 0o755 : 0o644,
      });
    }),
    {
      concurrency: 1,
    },
  );
});

/**
 * The message's repository, in a temporary folder: its branch, with its commits, and its files.
 */
const messageRepository = Effect.fn('messageRepository')(function* (message: RepositoryMessage) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  yield* initRepository(folder, message.branch, message.commits ?? []);
  yield* writeFiles(folder, message.files);

  return yield* fileSystem.realPath(folder);
});

/**
 * Writes the payload of a hook call in the given folder into its `.git` and returns the file's path.
 */
const writePayload = Effect.fn('writePayload')(function* (folder: string, step: HookStep) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const payload = path.join(folder, '.git', 'payload.json');

  const text = yield* encodePayload({
    ...step.fields(folder),
    cwd: folder,
    hook_event_name: step.event,
    session_id: 'session-1',
    transcript_path: path.join(folder, '.git', 'transcript.jsonl'),
  });

  yield* fileSystem.writeFileString(payload, text);

  return payload;
});

/**
 * What the agent reads after a hook call in the given folder, with the folder named as the page names it: the reason
 * of a block, or what the hook wrote.
 */
const runStep = Effect.fn('runStep')(function* (folder: string, message: RepositoryMessage, step: HookStep) {
  const path = yield* Path.Path;
  const dist = yield* harnessKitDist;
  const payload = yield* writePayload(folder, step);

  const run = yield* runProcess(
    ChildProcess.make('sh', ['-c', 'node "$0" hook "$1" --config "$2" < "$3"', path.join(dist, 'cli.mjs'), step.event, path.resolve('examples', message.config), payload], {
      cwd: folder,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );

  const written = pipe(
    decodeBlock(run.stdout),
    Option.map((block) => {
      return block.reason;
    }),
    Option.getOrElse(() => {
      return String.concat(run.stdout, run.stderr);
    }),
  );

  return pipe(written, String.replaceAll(folder, message.project));
});

/**
 * The pages of a message that do not quote it.
 */
const unquotingPages = Effect.fn('unquotingPages')(function* (message: RepositoryMessage) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* Effect.filter(
    message.pages,
    Effect.fnUntraced(function* (page: string) {
      const pageText = yield* fileSystem.readFileString(path.join(CONTENT_FOLDER, page));

      return !pipe(pageText, String.includes(message.text));
    }),
  );
});

/**
 * What is wrong with a message: the answer of its configuration when it does not write the message after the session's
 * last call, and each page that does not quote it.
 */
const messageProblems = Effect.fn('messageProblems')(function* (message: RepositoryMessage) {
  const folder = yield* messageRepository(message);

  const written = yield* Effect.forEach(
    message.steps,
    (step) => {
      return runStep(folder, message, step);
    },
    {
      concurrency: 1,
    },
  );

  const last = pipe(Array.last(written), Option.getOrElse(Function.constant('')));
  const unquoted = yield* unquotingPages(message);

  return [
    ...Array.filter([`${message.config} answers with: ${last}`], () => {
      return !pipe(last, String.includes(message.text));
    }),
    ...Array.map(unquoted, (page) => {
      return `${page} does not quote: ${message.text}`;
    }),
  ];
});

/**
 * What is wrong with each message, each in a repository of its own; none when the hook writes every message and every
 * page quotes it.
 */
export const unquotedMessages = Effect.fn('unquotedMessages')(function* (messages: readonly RepositoryMessage[]) {
  const problems = yield* Effect.forEach(messages, messageProblems, {
    concurrency: 1,
  });

  return Array.flatten(problems);
});
