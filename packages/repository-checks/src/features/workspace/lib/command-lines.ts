import type { Finding, TextFile } from '@microeinhundert/workspace-checks';
import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Option, pipe, Predicate, Record, String } from 'effect';

/**
 * The module that runs a private workspace's command line.
 */
const ENTRY = 'src/app/cli.ts';

/**
 * The first line of a program a shell starts by its name.
 */
const SHEBANG = '#!/usr/bin/env node\n';

/**
 * A command name in a `bin`, with the module it starts.
 */
interface NamedCommand {
  readonly name: string;
  readonly target: string;
}

/**
 * The commands a workspace's manifest names; a `bin` that is a path alone names none of its own.
 */
const namedCommands = ({ manifest }: Workspace): readonly NamedCommand[] => {
  const { bin } = manifest;

  if (Predicate.isUndefined(bin) || Predicate.isString(bin)) {
    return [];
  }

  return Array.map(Record.toEntries(bin), ([name, target]) => {
    return {
      name,
      target,
    };
  });
};

/**
 * The modules a command of the workspace may start: a published package's committed stand-in,
 * and in a private one the command line, or the wrapper that is named as its module.
 */
const allowedTargets = ({ manifest }: Workspace, name: string): readonly string[] => {
  if (manifest.private === true) {
    return [ENTRY, `src/app/${name}.ts`];
  }

  return [`bin/${name}.mjs`];
};

/**
 * Whether a module of the workspace's `src/app/` makes the command of the given name.
 */
const isMade = (files: readonly TextFile[], folder: string, name: string): boolean => {
  const made = new RegExp(`Command\\.make\\(\\s*'${RegExp.escape(name)}'`, 'u');

  return Array.some(files, ({ path, text }) => {
    return String.startsWith(path, `${folder}/src/app/`) && made.test(text);
  });
};

/**
 * Whether the module at the path lacks the first line a shell needs.
 */
const startsNoShell = (files: readonly TextFile[], module: string): boolean => {
  return Array.some(files, ({ path, text }) => {
    return path === module && !String.startsWith(text, SHEBANG);
  });
};

/**
 * What of the form a named command may break: the module it starts, that
 * module's first line and the name the command gives itself.
 */
const commandProblem = (workspace: Workspace, files: readonly TextFile[], { name, target }: NamedCommand): Option.Option<Omit<Finding, 'subject'>> => {
  const { folder } = workspace;
  const targets = allowedTargets(workspace, name);

  if (!Array.contains(targets, target)) {
    return Option.some({
      fix: `Let \`${name}\` in the \`bin\` of ${folder}/package.json start \`${Array.join(targets, '` or `')}\`.`,
      message: `The command \`${name}\` of ${folder} starts ${target}, where no other workspace keeps its command line.`,
    });
  }

  if (startsNoShell(files, `${folder}/${target}`)) {
    return Option.some({
      fix: `Begin ${folder}/${target} with \`${String.trimEnd(SHEBANG)}\` and make it executable (\`chmod +x\`).`,
      message: `The command \`${name}\` starts ${folder}/${target}, which a shell cannot run by its name.`,
    });
  }

  if (target === `src/app/${name}.ts` || isMade(files, folder, name)) {
    return Option.none();
  }

  return Option.some({
    fix: `Name the command the same in the \`bin\` of ${folder}/package.json and in the \`Command.make\` of its command line.`,
    message: `The \`bin\` of ${folder} calls its command \`${name}\`, but no \`Command.make\` in its src/app/ does, so its help text names another one.`,
  });
};

/**
 * Whether a private workspace holds a command line that no command of its manifest starts.
 */
const isUnnamed = ({ folder, manifest }: Workspace, files: readonly TextFile[], commands: readonly NamedCommand[]): boolean => {
  if (manifest.private !== true) {
    return false;
  }

  const isHeld = Array.some(files, ({ path }) => {
    return path === `${folder}/${ENTRY}`;
  });

  const isStarted = Array.some(commands, ({ target }) => {
    return target === ENTRY;
  });

  return isHeld && !isStarted;
};

/**
 * The findings of a workspace's command line: one without a name, and each named command that departs from the form.
 */
export const workspaceFindings = (workspace: Workspace, files: readonly TextFile[]): readonly Finding[] => {
  const { folder } = workspace;
  const commands = namedCommands(workspace);

  if (isUnnamed(workspace, files, commands)) {
    return [
      {
        fix: `Name it in the \`bin\` of ${folder}/package.json, as its \`Command.make\` does, and run \`npm install\`. A program that is no command line takes the name of what it does instead of \`cli.ts\`.`,
        message: `${folder}/${ENTRY} is a command line without a name.`,
        subject: folder,
      },
    ];
  }

  return Array.getSomes(
    Array.map(commands, (command) => {
      return Option.map(commandProblem(workspace, files, command), (problem) => {
        return {
          ...problem,
          subject: `${folder} ${command.name}`,
        };
      });
    }),
  );
};

/**
 * A command line that Node starts by its path, as written in a document, a script or a workflow.
 */
const CALL_BY_PATH = /\bnode (?:-\S+ )*["']?(?<path>[^\s"'`]*(?:src\/app\/cli\.ts|\/bin\/[a-z-]+\.mjs))/gu;

/**
 * A module of another folder that a script of a manifest starts by its path.
 */
const CALL_ACROSS = /\bnode (?:-\S+ )*(?<path>\.\.\/[^\s"'`]+)/gu;

/**
 * The files whose calls are read: documents, workflows, shell scripts and manifests. A git hook is not
 * one of them, since it meets an install older than itself, which has not linked a new command yet.
 */
const CALLING_FILE = /\.(?:mdx?|ya?ml|sh)$|(?:^|\/)package\.json$/u;

/**
 * What records a past state, whose calls were right then.
 */
const HISTORY = /(?:^|\/)CHANGELOG\.md$|^\.changeset\//u;

/**
 * The paths a pattern finds in a text, each once.
 */
const calledPaths = (text: string, pattern: RegExp): readonly string[] => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.map(({ groups }) => {
      return Option.fromUndefinedOr(groups?.path);
    }),
    Array.getSomes,
    Array.dedupe,
  );
};

/**
 * A module of its own `src/` that a script of a manifest starts, the command line's own aside.
 */
const CALL_BESIDE = /\bnode (?:-\S+ )*["']?(?:\.\/)?(?<path>src\/(?!app\/cli\.ts\b)[^\s"'`]+)/gu;

/**
 * The findings of the programs a workspace's scripts start beside its command
 * line, each of which is a task without a name, a help text or a check of its flags.
 */
export const besideFindings = ({ folder, manifest }: Workspace, files: readonly TextFile[]): readonly Finding[] => {
  const hasCommandLine = Array.some(files, ({ path }) => {
    return path === `${folder}/${ENTRY}`;
  });

  if (!hasCommandLine) {
    return [];
  }

  const scripts = Array.join(Record.values(manifest.scripts ?? {}), '\n');

  return Array.map(calledPaths(scripts, CALL_BESIDE), (called) => {
    return {
      fix: `Make it a subcommand, \`src/app/cli/<name>-command.ts\`, and call it by the name of the command line. A generator or a build step, which no one runs by hand, lies in \`scripts/\` or \`tooling/\` instead.`,
      message: `A script of ${folder}/package.json starts ${called}, a second entry beside the command line of ${folder}.`,
      subject: `${folder} ${called}`,
    };
  });
};

/**
 * The calls of a file that name a command line by its path, or a program of another workspace.
 */
export const callFindings = ({ path, text }: TextFile): readonly Finding[] => {
  if (!CALLING_FILE.test(path) || HISTORY.test(path)) {
    return [];
  }

  const across = String.endsWith(path, 'package.json') ? calledPaths(text, CALL_ACROSS) : [];

  return Array.map(Array.union(calledPaths(text, CALL_BY_PATH), across), (called) => {
    return {
      fix: 'Call the command by its name: `<command>` in a script of a manifest, `npx --no-install <command>` elsewhere. A step that is no command runs through its script: `npm run -s <script> --prefix <folder>`.',
      message: `${path} starts \`${called}\` by its path.`,
      subject: `${path} ${called}`,
    };
  });
};
