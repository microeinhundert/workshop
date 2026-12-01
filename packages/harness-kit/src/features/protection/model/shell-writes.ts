import { invocations, type Location, parse } from '@studio/shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, Record, RegExp, Result, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { argvTargets } from '#src/features/protection/model/argv-writes.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import { candidateText, type LineValues, lineValues, type SubstitutedWrite, substitutedWrites, type WritingRedirection, writingRedirections } from '#src/features/protection/model/redirection-targets.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';
import { hiddenArithmetic } from '#src/shared/model/hidden-arithmetic.ts';

/**
 * What the hook reads of a Bash command: the files it would write, the redirections whose target a substitution
 * builds, a value it evaluates as arithmetic that hides a command substitution (`hiddenArithmetic`), and, when the
 * parser could not read all of it, the raw text, which a guard then matches and says so.
 */
export interface ShellWrites {
  readonly hidden: Option.Option<string>;
  readonly substituted: readonly SubstitutedWrite[];
  readonly unparsed: Option.Option<string>;
  readonly writes: readonly FileWrite[];
}

/**
 * A path joined onto a folder and normalised, as the shell resolves a relative path: `.` and `..` resolved, slashes
 * collapsed.
 */
const resolvePath = (folder: string, file: string) => {
  const joined = pipe(file, String.startsWith('/')) ? file : `${folder}/${file}`;

  const written = pipe(joined, String.split('/'));

  const kept = Array.reduce(written, Array.empty<string>(), (parts, segment) => {
    return Match.value(segment).pipe(
      Match.when('..', () => {
        return Array.dropRight(parts, 1);
      }),
      Match.whenOr('', '.', Function.constant(parts)),
      Match.orElse(() => {
        return Array.append(parts, segment);
      }),
    );
  });

  return `/${Array.join(kept, '/')}`;
};

/**
 * An argument with a leading `~` and the variables of the line's environment (`$NAME`, `${NAME}`) expanded; a variable
 * it does not know stays.
 */
const expanded = (location: Location, text: string) => {
  const home = Record.get(location.environment, 'HOME');

  const withHome = Option.match(home, {
    onNone: Function.constant(text),
    onSome: (folder) => {
      return pipe(text, String.replace(/^~(?=\/|$)/u, folder));
    },
  });

  return Array.reduce(Record.toEntries(location.environment), withHome, (current, [name, value]) => {
    const escaped = RegExp.escape(name);

    return pipe(current, String.replaceAll(new RegExp.RegExp(`\\$(?:\\{${escaped}\\}|${escaped}(?![A-Za-z0-9_]))`, 'gu'), value));
  });
};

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
 * (`tee ${d:0}`), each with the text a guard matches instead (`candidateText`).
 */
const commandSubstitutedWrites = (command: ChildProcess.Command, values: LineValues): readonly SubstitutedWrite[] => {
  return pipe(
    standardCommands(command),
    Array.flatMap(({ args, command: program }) => {
      return argvTargets(program, Array.filter(args, Predicate.isString));
    }),
    Array.filterMap(({ file, form }) => {
      if (!pipe(file, String.includes('$'))) {
        return Result.failVoid;
      }

      return Result.succeed({
        form,
        text: candidateText(file, values),
      });
    }),
  );
};

/**
 * The files a Bash command would write when run from `location`: through redirections (`>`, `>>`, `&>`, `>|`, also in
 * substitutions, groups and the scripts of `sh -c` and `eval`), `tee`, an in-place edit (`sed -i`, `perl -pi`), a copy or
 * move (`cp`, `mv`, `install`, `rsync`, `ln`, `dd of=`) and a removal (`rm`, `truncate`, `shred`), and the
 * redirections whose target a substitution builds. Text the parser cannot read completely gives what it recovered and
 * the raw text.
 */
export const shellWrites = (command: string, location: Location): ShellWrites => {
  const result = parse(command);
  const redirections = writingRedirections(result.script, location);
  const found = invocations(result.script, location);
  const values = lineValues(result.script, location.environment);

  return {
    hidden: hiddenArithmetic(result.script, result.source, found),
    substituted: [
      ...substitutedWrites(redirections, values),
      ...Array.flatMap(found, ({ command: run }) => {
        return commandSubstitutedWrites(run, values);
      }),
    ],
    unparsed: Option.as(Option.liftPredicate(result, Predicate.isTagged('Partial')), command),
    writes: [
      ...redirectionWrites(redirections, location),
      ...Array.flatMap(found, ({ command: run }) => {
        return commandWrites(run, location);
      }),
    ],
  };
};
