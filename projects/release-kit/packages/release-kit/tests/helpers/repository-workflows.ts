import { Array, Boolean, Effect, FileSystem, Function, Option, pipe, Result, String, Tuple } from 'effect';

import { repositoryFile } from '#tests/helpers/repository-plan.ts';

/**
 * A scope a workflow's `permissions:` block names, with the level it grants or asks for.
 */
export type Permission = readonly [scope: string, level: string];

/**
 * The text of a workflow in the repository's `.github/workflows/`.
 */
export const workflowText = (name: string) => {
  return Effect.flatMap(repositoryFile(`.github/workflows/${name}`), (file) => {
    return FileSystem.FileSystem.use((fileSystem) => {
      return fileSystem.readFileString(file);
    });
  });
};

/**
 * The named groups of a regular expression's match on a line, when it matches.
 */
const lineGroups = (line: string, pattern: RegExp) => {
  return pipe(
    line,
    String.match(pattern),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
  );
};

/**
 * Whether a line belongs to a block whose opening line is indented by the given spaces: a blank line, or one indented
 * deeper.
 */
const insideBlock = (indent: number) => {
  const prefix = String.repeat(' ', indent + 1);

  return (line: string) => {
    return String.isEmpty(line) || String.startsWith(line, prefix);
  };
};

/**
 * The lines of each block the given line opens, those after it as long as they are indented deeper than `indent`
 * spaces (blank lines and comments included, which the readers below skip).
 */
const blocksAfter = (workflow: string, opening: string, indent: number): readonly (readonly string[])[] => {
  const lines = String.split(workflow, '\n');

  return Array.filterMap(lines, (line, index) => {
    if (line !== opening) {
      return Result.failVoid;
    }

    return Result.succeed(pipe(lines, Array.drop(index + 1), Array.takeWhile(insideBlock(indent))));
  });
};

/**
 * The scopes of the `permissions:` blocks the given line opens, each with its level, in order.
 */
const permissionsIn = (workflow: string, opening: string, indent: number): readonly Permission[] => {
  const pattern = new RegExp(`^ {${indent + 2}}(?<scope>[\\w-]+): (?<level>\\w+)$`, 'u');

  return Array.flatMap(Array.flatten(blocksAfter(workflow, opening, indent)), (line) => {
    return pipe(
      lineGroups(line, pattern),
      Option.map(({ level = '', scope = '' }) => {
        return Tuple.make(scope, level);
      }),
      Option.toArray,
    );
  });
};

/**
 * The scopes a workflow's top-level `permissions:` block grants: the ceiling of every job and called workflow.
 */
export const workflowPermissions = (workflow: string) => {
  return permissionsIn(workflow, 'permissions:', 0);
};

/**
 * The scopes the jobs of a workflow ask for in their own `permissions:` blocks.
 */
export const jobsPermissions = (workflow: string) => {
  return permissionsIn(workflow, '    permissions:', 4);
};

/**
 * The names of the keys one level inside each block the given line opens, at `indent + 2` spaces.
 */
export const keysIn = (workflow: string, opening: string, indent: number): readonly string[] => {
  const pattern = new RegExp(`^ {${indent + 2}}(?<key>[\\w-]+):`, 'u');

  return Array.flatMap(Array.flatten(blocksAfter(workflow, opening, indent)), (line) => {
    return pipe(
      lineGroups(line, pattern),
      Option.flatMapNullishOr(({ key }) => {
        return key;
      }),
      Option.toArray,
    );
  });
};

/**
 * The value of the first `<key>: <value>` line indented by the given spaces.
 */
export const valueOf = (text: string, indent: number, key: string) => {
  const prefix = `${String.repeat(' ', indent)}${key}: `;

  return pipe(
    String.split(text, '\n'),
    Array.findFirst((line) => {
      return String.startsWith(line, prefix);
    }),
    Option.map((line) => {
      return String.trim(String.slice(line, prefix.length));
    }),
  );
};

/**
 * The level the given permissions grant a scope, `none` where they do not name it.
 */
export const grantedLevel = (granted: readonly Permission[], scope: string) => {
  return pipe(
    Array.findFirst(granted, ([grantedScope]) => {
      return grantedScope === scope;
    }),
    Option.map(Tuple.get(1)),
    Option.getOrElse(Function.constant('none')),
  );
};

/**
 * Whether a granted level covers the level a job asks for: `write` covers `read`, and anything covers `none`.
 */
export const coversLevel = (granted: string, asked: string) => {
  return Boolean.some([asked === 'none', granted === asked, granted === 'write']);
};
