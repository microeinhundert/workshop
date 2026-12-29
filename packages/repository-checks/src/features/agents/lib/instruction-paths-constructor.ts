import { checkConstructor, type CheckContext, NoOptionsSchema, type TextFile } from '@microeinhundert/workspace-checks';
import { Array, Effect, HashSet, Option, pipe, String } from 'effect';

import { instructionFiles } from '#src/features/agents/lib/instruction-files.ts';
import { fillsPlaceholders } from '#src/features/agents/lib/path-placeholders.ts';
import { isChangelog, ownDocuments } from '#src/shared/lib/own-documents.ts';
import { foldersAbove, pathsFromAbove } from '#src/shared/lib/paths-from-above.ts';
import { proseLines } from '#src/shared/lib/prose-lines.ts';

/**
 * A backticked path to what instructs an agent or a workflow: `.agents/`, `.github/`, the agent documents, conventions
 * and ADRs, at the root or in a project, and a project's other documents and its `AGENTS.md`. A path of another kind
 * is judged only where it names a file of a workspace.
 */
const INSTRUCTION_PATH = /`((?:projects\/[^\s/`]+\/)?(?:\.agents|\.github|docs\/(?:adr|agents|conventions))(?:[./][^\s`]*)?|projects\/[^\s/`]+\/(?:AGENTS\.md|docs\/[^\s`]*))`/gu;

/**
 * A backticked path to a file of a workspace, written from the repository root or from a package's folder.
 */
const WORKSPACE_FILE = /`((?:apps|packages|projects|scripts|src|tests|tooling)\/[^\s`]*\.[a-z]\w*(?:[#:][^\s`]*)?)`/gu;

/**
 * The documents whose workspace files may be another repository's: a README, whose usage shows examples, the pages of a
 * docs site, and research, which names the files of what it tried.
 */
const EXAMPLE_DOCUMENT = /(?:^|\/)README\.md$|\/content\/|\/docs\/research\//u;

/**
 * What follows a path without being part of it: a section, a line or a range of lines, the slash of a folder.
 */
const PATH_TAIL = /(?:#.*|:\d+(?:-\d+)?|\/)$/u;

/**
 * A part of a path that stands for several: braces, a variable or an ellipsis, which the Check does not judge.
 */
const UNJUDGED = /[{}$…]/u;

/**
 * A placeholder. The path of a workspace file that holds one is a rule for files yet to be written.
 */
const PLACEHOLDER = /[<*]/u;

/**
 * How to repair a path that leads nowhere.
 */
const FIX = 'Name a path that exists, from the repository root or from a folder above the document, or take the sentence out.';

/**
 * Whether a path leads to a file or a folder git tracks, read from the root or from any folder above the document.
 */
const isTracked = (tracked: HashSet.HashSet<string>, from: string, path: string): boolean => {
  return Array.some(pathsFromAbove(from, path), (candidate) => {
    return HashSet.has(tracked, candidate) || HashSet.some(tracked, fillsPlaceholders(candidate));
  });
};

/**
 * The paths of one kind a line names, as written.
 */
const namedPaths = (text: string, kind: RegExp): readonly string[] => {
  return pipe(
    text,
    String.matchAll(kind),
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
 * The findings of some documents: each path one names, as `named` reads them off a line, that leads nowhere.
 */
const goneFindings = (tracked: HashSet.HashSet<string>, documents: readonly TextFile[], named: (text: string) => readonly string[]) => {
  return Array.flatMap(documents, ({ path: from, text }) => {
    return Array.flatMap(proseLines(text), ({ line, text: content }) => {
      const gone = Array.filter(named(content), (path) => {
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
 * The findings of the instruction files, and of the workspace files that any document but an example or a changelog
 * names.
 */
const pathFindings = ({ files, trackedPaths }: Pick<CheckContext, 'files' | 'trackedPaths'>) => {
  const tracked = HashSet.fromIterable(Array.appendAll(trackedPaths, Array.flatMap(trackedPaths, foldersAbove)));

  const documents = Array.filter(ownDocuments(files), ({ path }) => {
    return !EXAMPLE_DOCUMENT.test(path) && !isChangelog(path);
  });

  const instructions = goneFindings(tracked, instructionFiles(files), (text) => {
    return namedPaths(text, INSTRUCTION_PATH);
  });

  const workspaceFiles = goneFindings(tracked, documents, (text) => {
    return Array.filter(namedPaths(text, WORKSPACE_FILE), (path) => {
      return !PLACEHOLDER.test(path);
    });
  });

  return Array.dedupe([...instructions, ...workspaceFiles]);
};

/**
 * Builds the `instruction-paths` Check: every backticked path to instructions that an instruction file names leads to a
 * file or a folder git tracks, from the repository root or from a folder above the file. So does every backticked path
 * to a file of a workspace, in any document but a README, a changelog, research or a page of a docs site. A placeholder
 * (`<project>`, `*`) holds when some path to instructions fills it, and is not judged in a workspace file. It reports
 * each path that leads nowhere by the file's path and the line number; a link is left to `broken-link`.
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
