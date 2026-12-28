import { checkConstructor, type CheckContext, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, HashSet, Option, pipe, String } from 'effect';

import { instructionFiles } from '#src/features/agents/lib/instruction-files.ts';
import { isPathMatched } from '#src/features/agents/lib/path-placeholders.ts';
import { foldersAbove, pathsFromAbove } from '#src/shared/lib/paths-from-above.ts';
import { proseLines } from '#src/shared/lib/prose-lines.ts';

/**
 * A backticked path to what instructs an agent or a workflow: `.agents/`, `.github/`, the agent documents, conventions
 * and ADRs, at the root or in a project, and a project's other documents and its `AGENTS.md`. A path of another kind
 * may be written from a package's folder or belong to another repository, so it is not judged.
 */
const INSTRUCTION_PATH = /`((?:projects\/[^\s/`]+\/)?(?:\.agents|\.github|docs\/(?:adr|agents|conventions))(?:[./][^\s`]*)?|projects\/[^\s/`]+\/(?:AGENTS\.md|docs\/[^\s`]*))`/gu;

/**
 * What follows a path without being part of it: a section, a line, the slash of a folder.
 */
const PATH_TAIL = /(?:#.*|:\d+|\/)$/u;

/**
 * A part of a path that stands for several: braces, a variable or an ellipsis, which the Check does not judge.
 */
const UNJUDGED = /[{}$…]/u;

/**
 * How to repair a path that leads nowhere.
 */
const FIX = 'Name a path that exists, from the repository root or from a folder above the document, or take the sentence out.';

/**
 * Whether a path leads to a file or a folder git tracks, read from the root or from any folder above the document.
 */
const isTracked = (tracked: HashSet.HashSet<string>, from: string, path: string): boolean => {
  return Array.some(pathsFromAbove(from, path), (candidate) => {
    return (
      HashSet.has(tracked, candidate) ||
      HashSet.some(tracked, (known) => {
        return isPathMatched(candidate, known);
      })
    );
  });
};

/**
 * The instruction paths a line names, as written.
 */
const namedPaths = (text: string): readonly string[] => {
  return pipe(
    text,
    String.matchAll(INSTRUCTION_PATH),
    Array.fromIterable,
    Array.flatMap((match) => {
      return pipe(
        Option.fromUndefinedOr(match[1]),
        Option.filter((path) => {
          return !UNJUDGED.test(path);
        }),
        Option.toArray,
      );
    }),
  );
};

/**
 * The findings of the instruction files.
 */
const pathFindings = ({ files, trackedPaths }: Pick<CheckContext, 'files' | 'trackedPaths'>) => {
  const tracked = HashSet.fromIterable(Array.appendAll(trackedPaths, Array.flatMap(trackedPaths, foldersAbove)));

  return Array.flatMap(instructionFiles(files), ({ path: from, text }) => {
    return Array.flatMap(proseLines(text), ({ line, text: content }) => {
      const gone = Array.filter(namedPaths(content), (path) => {
        return !isTracked(tracked, from, String.replace(path, PATH_TAIL, ''));
      });

      return Array.map(gone, (path) => {
        return {
          fix: FIX,
          message: `Line ${line} of ${from} names \`${path}\`, which does not exist.`,
          subject: `${from}:${line}`,
        };
      });
    });
  });
};

/**
 * Builds the `instruction-paths` Check: every backticked path to instructions that an instruction file names leads to a
 * file or a folder git tracks, from the repository root or from a folder above the file. A placeholder (`<project>`,
 * `*`) holds when some path fills it. It reports each path that leads nowhere by the file's path and the line number; a
 * link is left to `broken-link`.
 */
export const INSTRUCTION_PATHS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(pathFindings(context));
      },
    };
  },
  name: 'instruction-paths',
  options: NoOptionsSchema,
});
