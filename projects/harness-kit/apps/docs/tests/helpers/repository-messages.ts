import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { git } from '@microeinhundert/git/testing';
import { Array, Config, Duration, Effect, FileSystem, Function, Option, Path, pipe, Record, Schema, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { harnessKitDist } from '#src/shared/lib/harness-kit-sources.ts';
import { GUIDES_FOLDER } from '#tests/helpers/docs-files.ts';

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
 * repository's folder, and the files the step writes before its hook runs, as the command of a Bash call does between
 * its `PreToolUse` and its `PostToolUse`.
 */
export interface HookStep {
  readonly event: 'PostToolUse' | 'PreToolUse' | 'Stop';
  readonly fields: (folder: string) => HookFields;
  readonly writes?: RepositoryFiles;
}

/**
 * A message that needs a real repository: the pages that quote it and its configuration, the folder they name as the
 * project, the branch the repository holds with the subjects of the commits on it, the files a last commit tracks and
 * the files left uncommitted, the hook calls of the session, and what the agent reads after the last one, as the page
 * quotes it.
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
  readonly tracked?: RepositoryFiles;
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
 * The agent ending its turn with the given final reply.
 */
export const stoppedWith = (reply: string): HookStep => {
  return {
    event: 'Stop',
    fields: Function.constant({
      last_assistant_message: reply,
      stop_hook_active: false,
    }),
  };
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
 * The author and committer date of every commit of a repository the case makes, beside the fixed identity of
 * the hermetic `git`, so the commits, and the stop command that names one by its hash, read the same in every run.
 */
const COMMIT_DATES = {
  GIT_AUTHOR_DATE: '2026-12-01T10:00:00Z',
  GIT_COMMITTER_DATE: '2026-12-01T10:00:00Z',
};

/**
 * Runs git in the given folder, without the machine's configuration and with the commit dates fixed; a git that fails
 * fails the case.
 */
const gitIn = (folder: string, args: readonly string[]) => {
  return git(folder, args, COMMIT_DATES);
};

/**
 * A repository like the reader's in the given folder: a first commit on `main`, an `origin` whose `HEAD` names it as
 * the default branch (the git guards tell shared branches by it), and the given branch with empty commits of the given
 * subjects.
 */
const initRepository = Effect.fn('initRepository')(function* (folder: string, branch: string, commits: readonly string[]) {
  yield* gitIn(folder, ['init', '--quiet', '--initial-branch', 'main']);
  yield* gitIn(folder, ['commit', '--quiet', '--allow-empty', '--message', 'Start']);
  yield* gitIn(folder, ['remote', 'add', 'origin', 'https://example.invalid/shop.git']);
  yield* gitIn(folder, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  yield* gitIn(folder, ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main']);
  yield* gitIn(folder, ['switch', '--quiet', '--force-create', branch]);

  yield* Effect.forEach(
    commits,
    (subject) => {
      return gitIn(folder, ['commit', '--quiet', '--allow-empty', '--message', subject]);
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
 * Commits the given files in the folder, when there are any.
 */
const commitTracked = Effect.fn('commitTracked')(function* (folder: string, tracked: RepositoryFiles) {
  if (Record.isEmptyRecord(tracked)) {
    return;
  }

  yield* writeFiles(folder, tracked);
  yield* gitIn(folder, ['add', '--all']);
  yield* gitIn(folder, ['commit', '--quiet', '--message', 'Add the tracked files']);
});

/**
 * The message's repository, in a temporary folder: its branch, with its commits and the commit of its tracked files,
 * and its files.
 */
const messageRepository = Effect.fn('messageRepository')(function* (message: RepositoryMessage) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  yield* initRepository(folder, message.branch, message.commits ?? []);
  yield* commitTracked(folder, message.tracked ?? {});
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
 * of a block, or what the hook wrote. The folder's `node_modules/.bin` leads the hook's `PATH`, so a program the case
 * writes there, such as a stand-in `gh`, is the one the hook runs.
 */
const runStep = Effect.fn('runStep')(function* (folder: string, message: RepositoryMessage, step: HookStep) {
  const path = yield* Path.Path;
  const dist = yield* harnessKitDist;
  const payload = yield* writePayload(folder, step);
  const programs = yield* Config.String('PATH').pipe(Config.withDefault(''));

  const run = yield* runProcess(
    ChildProcess.make('sh', ['-c', 'node "$0" hook "$1" --config "$2" < "$3"', path.join(dist, 'cli.mjs'), step.event, path.resolve('examples', message.config), payload], {
      cwd: folder,
      env: {
        PATH: `${path.join(folder, 'node_modules', '.bin')}:${programs}`,
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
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
      const pageText = yield* fileSystem.readFileString(path.join(GUIDES_FOLDER, page));

      return !pipe(pageText, String.includes(message.text));
    }),
    {
      concurrency: 1,
    },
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
    Effect.fnUntraced(function* (step: HookStep) {
      yield* writeFiles(folder, step.writes ?? {});

      return yield* runStep(folder, message, step);
    }),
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
