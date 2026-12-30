import type { Finding, TextFile } from '@microeinhundert/workspace-checks';
import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Option, pipe, Predicate, Record, Result, String } from 'effect';

/**
 * The name of each command that a module makes.
 */
const MADE = /Command\.make\(\s*'(?<name>[^']+)'/gu;

/**
 * The names of the commands that the text of a module makes.
 */
const madeIn = (text: string): readonly string[] => {
  return pipe(
    text,
    String.matchAll(MADE),
    Array.fromIterable,
    Array.map(({ groups }) => {
      return Option.fromUndefinedOr(groups?.name);
    }),
    Array.getSomes,
  );
};

/**
 * The path in a workspace of a file below its folder.
 */
const pathIn = (folder: string, path: string): string => {
  return pipe(path, String.slice(folder.length + 1));
};

/**
 * A module of a command line, by its path in the workspace, with the names of the commands it makes.
 */
interface CommandModule {
  readonly made: readonly string[];
  readonly module: string;
}

/**
 * The modules of a workspace's `src/app/` that make a command.
 */
const commandModules = ({ folder }: Workspace, files: readonly TextFile[]): readonly CommandModule[] => {
  return Array.filterMap(files, ({ path, text }) => {
    if (!String.startsWith(path, `${folder}/src/app/`)) {
      return Result.failVoid;
    }

    const made = madeIn(text);

    if (Array.isReadonlyArrayEmpty(made)) {
      return Result.failVoid;
    }

    return Result.succeed({
      made,
      module: pathIn(folder, path),
    });
  });
};

/**
 * The names a workspace's manifest gives its command line.
 */
const namesOf = ({ manifest: { bin } }: Workspace): readonly string[] => {
  if (Predicate.isUndefined(bin) || Predicate.isString(bin)) {
    return [];
  }

  return Record.keys(bin);
};

/**
 * What of the form a module of commands breaks: its name, or that the command line's own holds a subcommand too.
 */
const moduleProblem = (workspace: Workspace, { made, module }: CommandModule): Option.Option<Omit<Finding, 'subject'>> => {
  const { folder } = workspace;
  const listed = Array.join(made, '`, `');

  const own = Array.findFirst(made, (name) => {
    return module === `src/app/cli/${name}-command.ts`;
  });

  if (Option.isNone(own)) {
    return Option.some({
      fix: 'Give each command the module `src/app/cli/<name>-command.ts`, by the name `Command.make` gives it; `cli.ts` only runs the tree.',
      message: `${folder}/${module} makes \`${listed}\`, but is not the module of a command it makes.`,
    });
  }

  if (made.length > 1 && Array.contains(namesOf(workspace), own.value)) {
    return Option.some({
      fix: 'Give each subcommand a module of its own, `src/app/cli/<name>-command.ts`.',
      message: `${folder}/${module} makes \`${listed}\`, though the module of the command line's own name only lists its subcommands.`,
    });
  }

  return Option.none();
};

/**
 * The suite of the module that runs the command line, or one part of it: `cli.test.ts`, `cli.output.test.ts`.
 */
const ENTRY_SUITE = /^tests\/app\/cli(?:\.[a-z\d-]+)*\.test\.ts$/u;

/**
 * The finding of a command line that no suite starts: the tests of its commands
 * never load its entry, so one that does not start would pass them all.
 */
const untestedEntry = ({ folder }: Workspace, files: readonly TextFile[]): readonly Finding[] => {
  const isTested = Array.some(files, ({ path }) => {
    return String.startsWith(path, `${folder}/`) && ENTRY_SUITE.test(pathIn(folder, path));
  });

  if (isTested) {
    return [];
  }

  return [
    {
      fix: `Add ${folder}/tests/app/cli.test.ts, which starts it with \`commandLineRuns(import.meta.dirname)\` of \`@microeinhundert/test-kit\`.`,
      message: `No suite of ${folder} starts its command line, src/app/cli.ts.`,
      subject: `${folder} src/app/cli.ts`,
    },
  ];
};

/**
 * The findings of the modules a workspace's command line is written in: every command
 * has the module of its name, and a suite starts the entry. A module may make several
 * where one of them is the group of the others, which is then the one it is named after.
 */
export const moduleFindings = (workspace: Workspace, files: readonly TextFile[]): readonly Finding[] => {
  const hasCommandLine = Array.some(files, ({ path }) => {
    return path === `${workspace.folder}/src/app/cli.ts`;
  });

  if (!hasCommandLine) {
    return [];
  }

  const problems = Array.getSomes(
    Array.map(commandModules(workspace, files), (commandModule) => {
      return Option.map(moduleProblem(workspace, commandModule), (problem) => {
        return {
          ...problem,
          subject: `${workspace.folder} ${commandModule.module}`,
        };
      });
    }),
  );

  return Array.appendAll(problems, untestedEntry(workspace, files));
};
