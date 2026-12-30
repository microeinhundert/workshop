import { checkConstructor, NoOptionsSchema, type TextFile } from '@microeinhundert/workspace-checks';
import { Array, Effect, String } from 'effect';

import { strayCommentLines } from '#src/features/workspace/lib/stylesheet-comments.ts';
import { ownFiles } from '#src/shared/lib/own-files.ts';

/**
 * The findings of a stylesheet: each comment that does not take the form of a TypeScript doc comment.
 */
const stylesheetFindings = ({ path, text }: TextFile) => {
  return Array.map(strayCommentLines(text), (line) => {
    return {
      fix: 'Write it as a TypeScript doc comment: `/**` and ` */` alone on their lines, each line of text after ` * `.',
      message: `The comment on line ${line} of ${path} does not take the form of a TypeScript doc comment.`,
      subject: `${path}:${line}`,
    };
  });
};

/**
 * Builds the `stylesheet-comments` Check: every comment of a stylesheet takes the form of a TypeScript doc comment.
 * Oxlint reads no CSS, so no lint rule can hold it. The vendored skills are left out.
 */
export const STYLESHEET_COMMENTS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        const stylesheets = Array.filter(ownFiles(context.files), ({ path }) => {
          return String.endsWith(path, '.css');
        });

        return Effect.succeed(Array.flatMap(stylesheets, stylesheetFindings));
      },
    };
  },
  name: 'stylesheet-comments',
  options: NoOptionsSchema,
});
