import { commandLineWalk, type Invocation, liveText, type Location, parse, type ParseResult } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, pipe, Predicate, Result, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { argvTargets } from '#src/features/protection/model/argv-writes.ts';
import { copiedFiles } from '#src/features/protection/model/copy-targets.ts';
import { expanded } from '#src/features/protection/model/expanded-text.ts';
import { isSupplied } from '#src/features/protection/model/fed-runs.ts';
import { interpreterInputs } from '#src/features/protection/model/input-files.ts';
import { fedRun, type InterpreterRun, interpreterRun } from '#src/features/protection/model/interpreter-runs.ts';
import { launcherFolderProblems } from '#src/features/protection/model/launcher-folders.ts';
import { lineResolution, type WalkedLine } from '#src/features/protection/model/line-resolution.ts';
import type { InterpreterInput } from '#src/features/protection/model/piped-input.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import { mergedInput } from '#src/features/protection/model/reader-inputs.ts';
import { candidateText, expandedRedirections, type ExpandedWrite, lineValues, type SubstitutedWrite, type WritingRedirection, writingRedirections } from '#src/features/protection/model/redirection-targets.ts';
import { findRuns, suppliedScriptProblems } from '#src/features/protection/model/supplied-scripts.ts';
import { literalTexts, resolvePath, type Unresolved } from '#src/features/protection/model/write-resolution.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

/**
 * A file a command copies, moves or links, as an absolute path, and where it may land.
 */
export interface CopiedFile {
  readonly source: string;
  readonly target: string;
}

/**
 * What the hook reads of a Bash command.
 */
export interface ShellWrites {
  /**
   * The files its `cp`, `mv`, `ln`, `install` and `rsync` commands put where, as the file read and the place it may
   * land.
   */
  readonly copies: readonly CopiedFile[];
  /**
   * Text a script of it evaluates that hides a command substitution (`hiddenCode`).
   */
  readonly hidden: Option.Option<string>;
  /**
   * The language interpreters it runs (`python3`, `node`, `perl`, …), also behind the prefix programs the walk unwraps
   * (`stdbuf`, `uv run`, `npx`, …), with the code they run as the line holds or names it (`interpreterRun`), which no
   * guard can read for what it writes, and, for each that reads its code from its input, or that `xargs` or a `coproc`
   * supplies, what reaches it (`InterpreterRun.input`, from `interpreterInputs` in `input-files.ts`): the text of the
   * bodies of the heredocs and here-strings on it, on a command that encloses it or on a command before it in its
   * pipeline, and the literal arguments of the `echo` and `printf` commands before it, also inside the scripts of
   * `sh -c` and `eval`, and the files: a `<` redirection onto it or onto a command that encloses it and the file
   * operands of the `cat` commands before it in its pipeline, each resolved from the folder its own command runs in,
   * told apart from what reaches another interpreter of the line; nothing another command of the line holds, unless the
   * tree does not say which command feeds it (a function body, `exec <<EOF`), when it is all the line holds.
   */
  readonly interpreters: readonly InterpreterRun[];
  /**
   * Those of the resolved paths that are patterns the shell expands (`rm dist/*`).
   */
  readonly patterns: readonly FileWrite[];
  /**
   * Every path a write whose target resolves (`write-resolution.ts`) may land on, from its own folder and from each
   * folder the line visits.
   */
  readonly resolved: readonly FileWrite[];
  /**
   * The writes whose target an expansion builds, with the text a guard matches instead.
   */
  readonly substituted: readonly SubstitutedWrite[];
  /**
   * When the parser could not read all of it, the raw text a guard then matches and says so: the text it runs as code
   * (`liveText`), without the bodies of heredocs that feed no interpreter, an unquoted body's substitutions kept.
   */
  readonly unparsed: Option.Option<string>;
  /**
   * What the parser could not read of it, at the first failure: the text it stopped at and its message, as
   * `` `(` (Expected …) ``; none for a command it read completely.
   */
  readonly unread: Option.Option<string>;
  /**
   * What it writes or runs that the guards cannot resolve, which they ask the user about, and the files that feed an
   * interpreter reading its code from its input that a variable, a pattern or a brace group names.
   */
  readonly unresolved: readonly Unresolved[];
  /**
   * The files it would write, as the walk names them, a target it cannot resolve as written.
   */
  readonly writes: readonly FileWrite[];
}

/**
 * The files the commands a line would run write, a pipe's commands one by one, each resolved from the folder its
 * command runs in (the line's own when the parser cannot follow it).
 */
const commandWrites = (command: ChildProcess.Command, location: Location): readonly FileWrite[] => {
  if (ChildProcess.isPipedCommand(command)) {
    return [...commandWrites(command.left, location), ...commandWrites(command.right, location)];
  }

  const folder = command.options.cwd ?? location.cwd;

  const args = Array.filterMap(command.args, (arg) => {
    if (!Predicate.isString(arg)) {
      return Result.failVoid;
    }

    return Result.succeed(expanded(location, arg));
  });

  return Array.map(argvTargets(command.command, args), ({ file, form, removal }) => {
    return {
      form,
      path: resolvePath(folder, file),
      removal,
    };
  });
};

/**
 * The copies, moves and links the commands a line would run make, a pipe's commands one by one, each resolved from the
 * folder its command runs in.
 */
const commandCopies = (command: ChildProcess.Command, location: Location): readonly CopiedFile[] => {
  if (ChildProcess.isPipedCommand(command)) {
    return [...commandCopies(command.left, location), ...commandCopies(command.right, location)];
  }

  const folder = command.options.cwd ?? location.cwd;

  const args = Array.filterMap(command.args, (arg) => {
    if (!Predicate.isString(arg)) {
      return Result.failVoid;
    }

    return Result.succeed(expanded(location, arg));
  });

  return Array.map(copiedFiles(command.command, args), ({ source, target }) => {
    return {
      source: resolvePath(folder, source),
      target: resolvePath(folder, target),
    };
  });
};

/**
 * The language interpreters the commands a line would run start, a pipe's commands one by one, each with the folder its
 * command runs in.
 */
const commandInterpreters = ({ command, wrappers }: Invocation, location: Location): readonly InterpreterRun[] => {
  return Array.flatMap(standardCommands(command), (stage) => {
    const { args, command: program, options } = stage;

    const texts = Array.filterMap(args, (arg) => {
      if (!Predicate.isString(arg)) {
        return Result.failVoid;
      }

      return Result.succeed(expanded(location, arg));
    });

    const run = interpreterRun(program, texts, options.cwd ?? location.cwd);

    return [...Option.toArray(isSupplied(wrappers) ? Option.map(run, fedRun) : run), ...findRuns(stage, location)];
  });
};

/**
 * The copies, moves and links the commands of a line make.
 */
const lineCopies = (invocations: readonly Invocation[], location: Location) => {
  return Array.flatMap(invocations, ({ command }) => {
    return commandCopies(command, location);
  });
};

/**
 * The files the commands of a line write.
 */
const lineCommandWrites = (invocations: readonly Invocation[], location: Location) => {
  return Array.flatMap(invocations, ({ command }) => {
    return commandWrites(command, location);
  });
};

/**
 * The language interpreters the commands of a line start, each that reads its code from its input with what reaches it
 * (`inputs` in the order of the walk, one for each such interpreter).
 */
const lineInterpreters = (invocations: readonly Invocation[], location: Location, inputs: readonly InterpreterInput[]) => {
  const runs = Array.flatMap(invocations, (invocation) => {
    return commandInterpreters(invocation, location);
  });

  return Array.mapAccum(runs, 0, (position, run): readonly [number, InterpreterRun] => {
    if (!run.stdin) {
      return [position, run];
    }

    const input = Option.getOrElse(Array.get(inputs, position), () => {
      return mergedInput(inputs);
    });

    return [
      position + 1,
      {
        ...run,
        input: {
          files: input.files,
          text: Array.join(input.text, '\n'),
        },
      },
    ];
  })[1];
};

/**
 * The files the given writing redirections write, each resolved from the folder its command runs in; a target whose
 * value the parser cannot tell is resolved as written from the line's folder.
 */
const redirectionWrites = (redirections: readonly WritingRedirection[], location: Location): readonly FileWrite[] => {
  return Array.map(redirections, ({ form, path, target }) => {
    return {
      form,
      path: Option.getOrElse(path, () => {
        return resolvePath(location.cwd, expanded(location, target));
      }),
      removal: false,
    };
  });
};

/**
 * The files the commands a line would run name to write by text holding an expansion the walk could not resolve
 * (`tee ${d:0}`).
 */
const commandExpandedWrites = ({ command, words }: Invocation): readonly ExpandedWrite[] => {
  const literals = literalTexts(words);

  return pipe(
    standardCommands(command),
    Array.flatMap(({ args, command: program }) => {
      return argvTargets(program, Array.filter(args, Predicate.isString));
    }),
    Array.filterMap(({ file, form }) => {
      if (!pipe(file, String.includes('$')) || Array.contains(literals, file)) {
        return Result.failVoid;
      }

      return Result.succeed({
        form,
        target: file,
      });
    }),
  );
};

/**
 * The writes of a line whose target an expansion builds, its redirections' and its commands', each with the text a
 * guard matches instead (`candidateText`); the line's assignments are read only when it has such a write.
 */
const lineSubstitutedWrites = ({ redirections, script, walk }: WalkedLine, location: Location): readonly SubstitutedWrite[] => {
  const built = [...expandedRedirections(redirections), ...Array.flatMap(walk.invocations, commandExpandedWrites)];

  if (Array.isReadonlyArrayEmpty(built)) {
    return [];
  }

  const values = lineValues(script, location.environment);

  return Array.map(built, ({ form, target }) => {
    return {
      form,
      target,
      text: candidateText(target, values),
    };
  });
};

/**
 * Where the parser stopped reading a command, at its first failure: the text of the failure's span, which names the
 * construct it could not read (an unquoted parenthesis), and the failure's message; none for a command it read
 * completely.
 */
const unreadAt = (command: string, result: ParseResult) => {
  if (!Predicate.isTagged(result, 'Partial')) {
    return Option.none<string>();
  }

  return Option.map(Array.head(result.failures), ({ message, span }) => {
    const text = pipe(command, String.slice(span.start, span.end), String.trim);

    if (String.isEmpty(text)) {
      return message;
    }

    return `\`${text}\` (${message})`;
  });
};

/**
 * What the hook reads of a Bash command run from `location` (`ShellWrites`), from one walk of its syntax tree: the
 * files it writes through redirections (`>`, `>>`, `&>`, `>|`, also in substitutions, groups and the scripts of `sh -c`
 * and `eval`), `tee`, an in-place edit (`sed -i`, `perl -pi`), a copy or move (`cp`, `mv`, `install`, `rsync`, `ln`,
 * `dd of=`), a removal (`rm`, `shred`), a change of a file's size, times, mode or owner (`truncate`, `touch`, `chmod`,
 * `chown`, `chgrp`), a list `find` writes (`-fprint`, `-fls`), where each may land, and what the guards cannot resolve
 * (`lineResolution`). Text the parser cannot read completely gives what it recovered and the raw text.
 */
export const shellWrites = (command: string, location: Location): ShellWrites => {
  const result = parse(command);
  const walk = commandLineWalk(result.script, location);
  const redirections = writingRedirections(walk.redirections);

  const line: WalkedLine = {
    redirections,
    script: result.script,
    walk,
  };

  const resolution = lineResolution(line, location);
  const fed = interpreterInputs(result.script, walk, location);

  return {
    copies: lineCopies(walk.invocations, location),
    hidden: resolution.hidden,
    interpreters: lineInterpreters(walk.invocations, location, fed.readers),
    patterns: resolution.patterns,
    resolved: resolution.resolved,
    substituted: lineSubstitutedWrites(line, location),
    unparsed: Option.map(Option.liftPredicate(result, Predicate.isTagged('Partial')), () => {
      return liveText(result);
    }),
    unread: unreadAt(command, result),
    unresolved: [...resolution.unresolved, ...fed.all.unresolved, ...suppliedScriptProblems(walk.invocations, location), ...launcherFolderProblems(walk.invocations, location)],
    writes: [...redirectionWrites(redirections, location), ...lineCommandWrites(walk.invocations, location)],
  };
};
