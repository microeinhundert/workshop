import { allPipelines, type AnyRedirection, commandLineWalk, type Invocation, liveText, type Location, parse, programName, type Script, wordText } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, Result, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { argvTargets } from '#src/features/protection/model/argv-writes.ts';
import { copiedFiles } from '#src/features/protection/model/copy-targets.ts';
import { expanded } from '#src/features/protection/model/expanded-text.ts';
import { inputFiles } from '#src/features/protection/model/input-files.ts';
import { type InterpreterRun, interpreterRun } from '#src/features/protection/model/interpreter-runs.ts';
import { lineResolution, type WalkedLine } from '#src/features/protection/model/line-resolution.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import { candidateText, expandedRedirections, type ExpandedWrite, lineValues, type SubstitutedWrite, type WritingRedirection, writingRedirections } from '#src/features/protection/model/redirection-targets.ts';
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
 * What the hook reads of a Bash command:
 *
 * - `writes`: the files it would write, as the walk names them, a target it cannot resolve as written.
 * - `resolved`: every path a write whose target resolves (`write-resolution.ts`) may land on, from its own folder and
 *   from each folder the line visits; `patterns`: those that are patterns the shell expands (`rm dist/*`).
 * - `interpreters`: the language interpreters it runs (`python3`, `node`, `perl`, …) with the code they run as the line
 *   holds or names it (`interpreterRun`), which no guard can read for what it writes.
 * - `input`: the text that reaches a command as its input: the bodies of its heredocs, its here-strings and the
 *   literal arguments of the `echo` and `printf` commands it runs, which feed an interpreter its code.
 * - `copies`: the files its `cp`, `mv`, `ln`, `install` and `rsync` commands put where, as the file read and the place it may land.
 * - `inputFiles`: the files that reach a command that reads its code from its input: a `<` redirection onto it and the
 *   file operands of the `cat` commands before it in its pipeline.
 * - `unresolved`: what it writes or runs that the guards cannot resolve, which they ask the user about.
 * - `substituted`: the writes whose target an expansion builds, with the text a guard matches instead.
 * - `hidden`: text a script of it evaluates that hides a command substitution (`hiddenCode`).
 * - `unparsed`: when the parser could not read all of it, the raw text a guard then matches and says so: the text it
 *   runs as code (`liveText`), without the bodies of heredocs that feed no interpreter, an unquoted body's
 *   substitutions kept.
 */
export interface ShellWrites {
  readonly copies: readonly CopiedFile[];
  readonly hidden: Option.Option<string>;
  readonly input: string;
  readonly inputFiles: readonly string[];
  readonly interpreters: readonly InterpreterRun[];
  readonly patterns: readonly FileWrite[];
  readonly resolved: readonly FileWrite[];
  readonly substituted: readonly SubstitutedWrite[];
  readonly unparsed: Option.Option<string>;
  readonly unresolved: readonly Unresolved[];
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
const commandInterpreters = (command: ChildProcess.Command, location: Location): readonly InterpreterRun[] => {
  return Array.flatMap(standardCommands(command), ({ args, command: program, options }) => {
    const texts = Array.filterMap(args, (arg) => {
      if (!Predicate.isString(arg)) {
        return Result.failVoid;
      }

      return Result.succeed(expanded(location, arg));
    });

    return Option.toArray(interpreterRun(program, texts, options.cwd ?? location.cwd));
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
 * The language interpreters the commands of a line start.
 */
const lineInterpreters = (invocations: readonly Invocation[], location: Location) => {
  return Array.flatMap(invocations, ({ command }) => {
    return commandInterpreters(command, location);
  });
};

/**
 * The text a redirection hands its command as input: a heredoc's body, a here-string's word; none for a file.
 */
const redirectedText = (redirection: AnyRedirection): readonly string[] => {
  return Match.valueTags(redirection, {
    Heredoc: ({ body }) => {
      return Option.toArray(body);
    },
    HereString: ({ word }) => {
      return [wordText(word)];
    },
    Redirection: Function.constant([]),
  });
};

/**
 * The text the arguments of an `echo` or `printf` command give, which a pipe feeds the next command.
 */
const echoedText = ({ command }: Invocation): readonly string[] => {
  return Array.flatMap(standardCommands(command), ({ args, command: program }) => {
    if (!Array.contains(['echo', 'printf'], programName(program))) {
      return [];
    }

    return Array.filter(args, Predicate.isString);
  });
};

/**
 * The text a line hands to its commands as input: its heredoc bodies and here-strings, and the arguments of its `echo`
 * and `printf` commands.
 */
const inputText = (script: Script, invocations: readonly Invocation[]) => {
  const redirected = Array.flatMap(allPipelines(script), ({ commands }) => {
    return Array.flatMap(commands, (command) => {
      if (Predicate.isTagged(command, 'FunctionDefinition')) {
        return [];
      }

      return Array.flatMap(command.redirections, redirectedText);
    });
  });

  return Array.join([...redirected, ...Array.flatMap(invocations, echoedText)], '\n');
};

/**
 * The files the given writing redirections write, each resolved from the folder its command runs in; a target whose value the
 * parser cannot tell is resolved as written from the line's folder.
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
 * The writes of a line whose target an expansion builds, its redirections' and its commands', each with the text a guard
 * matches instead (`candidateText`); the line's assignments are read only when it has such a write.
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
      text: candidateText(target, values),
    };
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

  return {
    copies: lineCopies(walk.invocations, location),
    hidden: resolution.hidden,
    input: inputText(result.script, walk.invocations),
    inputFiles: inputFiles(result.script, location),
    interpreters: lineInterpreters(walk.invocations, location),
    patterns: resolution.patterns,
    resolved: resolution.resolved,
    substituted: lineSubstitutedWrites(line, location),
    unparsed: Option.map(Option.liftPredicate(result, Predicate.isTagged('Partial')), () => {
      return liveText(result);
    }),
    unresolved: resolution.unresolved,
    writes: [...redirectionWrites(redirections, location), ...lineCommandWrites(walk.invocations, location)],
  };
};
