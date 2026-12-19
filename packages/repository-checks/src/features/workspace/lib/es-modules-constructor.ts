import { checkConstructor, NoOptionsSchema, type TextFile } from '@microeinhundert/workspace-checks';
import { Array, Effect, String } from 'effect';

import { ownFiles } from '#src/features/docs/lib/own-documents.ts';
import { commonJsLines, isCommonJsModule } from '#src/features/workspace/lib/es-modules.ts';

/**
 * The fix for a CommonJS module.
 */
const MODULE_FIX = 'Write it as an ES module: `.mjs`, or `.ts` inside a workspace package.';

/**
 * Whether a file is a changelog, which records what was, CommonJS included.
 */
const isChangelog = String.endsWith('CHANGELOG.md');

/**
 * The findings of one file: the file itself where it is a CommonJS module, then each construct on each of its lines.
 */
const fileFindings = ({ path, text }: TextFile) => {
  const module = isCommonJsModule(path)
    ? [
        {
          fix: MODULE_FIX,
          message: `${path} is a CommonJS module.`,
          subject: path,
        },
      ]
    : [];

  const lines = Array.map(commonJsLines(path, text), ({ construct, fix, line }) => {
    return {
      fix,
      message: `Line ${line} of ${path} holds \`${construct}\`, which runs CommonJS.`,
      subject: `${path}:${line}`,
    };
  });

  return [...module, ...lines];
};

/**
 * Builds the `es-modules` Check: the repository writes ES modules only (`AGENTS.md`, "Commands and permissions"). It
 * reports a `.cjs` file, and each `require(…)` call, `module.exports`, `node -p` and `.cjs` name in a shell script, a
 * workflow, a JavaScript module, a package manifest or a document's code, outside the vendored skills and the
 * changelogs, which record what was. Lint reports CommonJS in TypeScript, so this Check leaves it alone.
 */
export const ES_MODULES_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        const files = Array.filter(ownFiles(context.files), ({ path }) => {
          return !isChangelog(path);
        });

        return Effect.succeed(Array.flatMap(files, fileFindings));
      },
    };
  },
  name: 'es-modules',
  options: NoOptionsSchema,
});
