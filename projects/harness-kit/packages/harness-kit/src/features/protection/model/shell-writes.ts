import { commandLineWalk, type Invocation, type Location, parse } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, Predicate, Result } from 'effect';
import { ChildProcess } from 'effect/process';

import { argvTargets } from '#src/features/protection/model/argv-writes.ts';
import { expanded } from '#src/features/protection/model/expanded-text.ts';
import type { FileWrite } from '#src/features/protection/model/file-write.ts';
import { type WritingRedirection, writingRedirections } from '#src/features/protection/model/redirection-targets.ts';
import { resolvedPath } from '#src/shared/model/resolved-path.ts';

/**
 * What the hook reads of a Bash command: the files it would write.
 */
export interface ShellWrites {
  /**
   * The files it would write, as the walk names them, each resolved from the folder its command runs in; a target whose
   * value the walk cannot tell is resolved as written from the line's folder.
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
      path: resolvedPath(folder, file),
      removal,
    };
  });
};

/**
 * The files the commands of a line write; a command that runs on a remote host writes none here.
 */
const lineCommandWrites = (invocations: readonly Invocation[], location: Location) => {
  return Array.flatMap(invocations, ({ command, remote }) => {
    if (remote) {
      return [];
    }

    return commandWrites(command, location);
  });
};

/**
 * The files the given writing redirections write, each resolved from the folder its command runs in; a target whose
 * value the parser cannot tell is resolved as written from the line's folder. A redirection of a script that runs on a
 * remote host writes no file here.
 */
const redirectionWrites = (redirections: readonly WritingRedirection[], location: Location): readonly FileWrite[] => {
  return Array.filterMap(redirections, ({ form, path, remote, target }) => {
    if (remote) {
      return Result.failVoid;
    }

    return Result.succeed({
      form,
      path: Option.getOrElse(path, () => {
        return resolvedPath(location.cwd, expanded(location, target));
      }),
      removal: false,
    });
  });
};

/**
 * The files a Bash command run from `location` would write (`ShellWrites`), from one walk of its syntax tree: through
 * redirections (`>`, `>>`, `&>`, `>|`, also in substitutions, groups and the scripts of `sh -c` and `eval`), `tee`, an
 * in-place edit (`sed -i`, `perl -pi`, `awk -i inplace`), a copy or move (`cp`, `mv`, `install`, `rsync`, `ln`, `dd
 * of=`), a removal (`rm`, `shred`), a change of a file's size, times, mode or owner (`truncate`, `touch`, `chmod`,
 * `chown`, `chgrp`) and a list `find` writes (`-fprint`, `-fls`). Text the parser cannot read completely gives what it
 * recovered.
 */
export const shellWrites = (command: string, location: Location): ShellWrites => {
  const walk = commandLineWalk(parse(command).script, location);

  return {
    writes: [...redirectionWrites(writingRedirections(walk.redirections), location), ...lineCommandWrites(walk.invocations, location)],
  };
};
