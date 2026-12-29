import { silencesLintRule, unreasonedSuppressions } from '@microeinhundert/oxlint-config/suppression-comments';
import { checkConstructor, NoOptionsSchema, type TextFile } from '@microeinhundert/workspace-checks';
import { Array, Effect, String, Struct } from 'effect';

import { commentsOf, type FileComments } from '#src/features/workspace/lib/source-comments.ts';
import { ownFiles } from '#src/shared/lib/own-files.ts';

/**
 * The lint rule that asks for the reasons in TypeScript and JavaScript.
 */
const LINT_RULE = 'require-suppression-reason';

/**
 * What a file holds that has a comment to silence a tool, so the comments of every other file need no reading.
 */
const MENTION = /disable|ignore|@ts-|@effect-diagnostics|NOLINT|clang-format off/u;

/**
 * Whether the lint rule reports what the comments of a file lack: it reads the TypeScript and JavaScript of the
 * workspaces, given by their folders, and reports nothing where a comment silences it.
 */
const isLinted = (path: string, { comments, language }: FileComments, folders: readonly string[]): boolean => {
  const isInWorkspace = Array.some(folders, (folder) => {
    return String.startsWith(path, `${folder}/`);
  });

  if (language !== 'script' || !isInWorkspace) {
    return false;
  }

  return !Array.some(comments, (comment) => {
    return silencesLintRule(comment, LINT_RULE);
  });
};

/**
 * The findings of a file's comments of one language: each that
 * silences a tool and gives no reason, or that they could not be read.
 */
const commentFindings = (path: string, { comments, isWhole, language }: FileComments) => {
  if (!isWhole) {
    return [
      {
        fix: 'Write it as code that parses.',
        message: `${path} does not parse, so nothing reads its comments.`,
        subject: path,
      },
    ];
  }

  return Array.map(unreasonedSuppressions(comments, language), ({ comment, directive, remedy }) => {
    return {
      fix: `${remedy} Better, fix what the tool reports.`,
      message: `Line ${comment.firstLine} of ${path} silences a tool with \`${directive}\` and gives no reason.`,
      subject: `${path}:${comment.firstLine}`,
    };
  });
};

/**
 * The findings of one file.
 */
const fileFindings = ({ path, text }: TextFile, folders: readonly string[]) => {
  if (!MENTION.test(text)) {
    return [];
  }

  const unlinted = Array.filter(commentsOf(path, text), (read) => {
    return !isLinted(path, read, folders);
  });

  return Array.flatMap(unlinted, (read) => {
    return commentFindings(path, read);
  });
};

/**
 * Builds the `suppression-reasons` Check: a comment that silences a tool gives its reason, by the list of
 * `house/require-suppression-reason`. That rule reports the TypeScript and JavaScript of the workspaces, so the Check
 * reads every other file, and of those the ones with a comment that silences the rule itself, whatever its reason: an
 * `oxlint-disable` that names the rule, or none. The vendored skills are left out.
 */
export const SUPPRESSION_REASONS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        const folders = Array.map(context.workspaces, Struct.get('folder'));

        const findings = Array.flatMap(ownFiles(context.files), (file) => {
          return fileFindings(file, folders);
        });

        return Effect.succeed(findings);
      },
    };
  },
  name: 'suppression-reasons',
  options: NoOptionsSchema,
});
