import { type Invocation, type Location, programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, Predicate, String } from 'effect';
import type { ChildProcess } from 'effect/process';

import { expanded } from '#src/features/protection/model/expanded-text.ts';
import type { Unresolved } from '#src/features/protection/model/write-resolution.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';
import { FOLDER_OPTIONS, launchedAs } from '#src/shared/model/package-launchers.ts';

/**
 * Text the shell expands to something the line does not give: a variable, a substitution, a pattern, a brace list.
 */
const EXPANDED_TEXT = /[$`*?[{]/u;

/**
 * Whether the value of a folder option is one the guards cannot read: a word the parser holds as no plain text, or text
 * with an expansion left in it.
 */
const unreadable = (value: ChildProcess.StandardCommand['args'][number] | undefined, location: Location) => {
  return !Predicate.isString(value) || EXPANDED_TEXT.test(expanded(location, value));
};

/**
 * Whether the arguments give the folder option a value the guards cannot read: in the next word or attached to the
 * option.
 */
const unreadableFolder = (args: ChildProcess.StandardCommand['args'], location: Location) => {
  return Array.some(args, (arg, index) => {
    if (!Predicate.isString(arg)) {
      return false;
    }

    const [name, ...attached] = String.split(arg, '=');

    if (!Array.contains(FOLDER_OPTIONS, name)) {
      return false;
    }

    if (Array.isReadonlyArrayNonEmpty(attached)) {
      return EXPANDED_TEXT.test(expanded(location, Array.join(attached, '=')));
    }

    return unreadable(args[index + 1], location);
  });
};

/**
 * Why a package launcher whose folder option holds an expansion is asked about: the files it resolves are those of a
 * folder the line does not name.
 */
const problem = (stage: ChildProcess.StandardCommand, location: Location): readonly Unresolved[] => {
  const strings = Array.filter(stage.args, Predicate.isString);

  if (Option.isNone(launchedAs([programName(stage.command), ...strings])) || !unreadableFolder(stage.args, location)) {
    return [];
  }

  return [
    {
      text: `${stage.command} ${Array.join(strings, ' ')}`,
      why: 'the folder a package launcher runs its command in is named by an expansion, so harness-kit cannot tell which files the command resolves',
    },
  ];
};

/**
 * The package launchers of a walk whose `--directory` option names a folder the line does not give.
 */
export const launcherFolderProblems = (invocations: readonly Invocation[], location: Location): readonly Unresolved[] => {
  return Array.flatMap(invocations, ({ command }) => {
    return Array.flatMap(standardCommands(command), (stage) => {
      return problem(stage, location);
    });
  });
};
