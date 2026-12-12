import { checkConstructor, NoOptionsSchema, type TextFile } from '@microeinhundert/workspace-checks';
import { Array, Effect, Function, Option, pipe, String } from 'effect';

import { spacedYieldLines, vendoredSkillFolders } from '#src/features/docs/lib/spaced-yields.ts';

/**
 * The lock of the vendored skills, relative to the repository root, whose folders the Check leaves out.
 */
const SKILLS_LOCK = 'skills-lock.json';

/**
 * How to keep an example's `yield*`: a generator around it, inside which the formatter reads it as a delegation.
 */
const FIX = 'Wrap the example in `Effect.gen(function* () { … })`, so `vp fmt` reads its `yield*` inside a generator and leaves it as written.';

/**
 * Whether a path is a Markdown or MDX document.
 */
const isDocument = (path: string): boolean => {
  return pipe(path, String.endsWith('.md')) || pipe(path, String.endsWith('.mdx'));
};

/**
 * The documents a Check reads: the Markdown and MDX files outside the folders of the skills `skills-lock.json` vendors.
 */
const ownDocuments = (files: readonly TextFile[]): readonly TextFile[] => {
  const vendored = pipe(
    Array.findFirst(files, ({ path }) => {
      return path === SKILLS_LOCK;
    }),
    Option.match({
      onNone: Function.constant<readonly string[]>([]),
      onSome: ({ text }) => {
        return vendoredSkillFolders(text);
      },
    }),
  );

  return Array.filter(files, ({ path }) => {
    return (
      isDocument(path) &&
      !Array.some(vendored, (folder) => {
        return pipe(path, String.startsWith(folder));
      })
    );
  });
};

/**
 * Builds the `spaced-yields` Check: no code block of a Markdown or MDX document outside the vendored skills holds
 * `yield * `, the form `vp fmt` (oxfmt) prints a top-level `yield*` of a code block in, since outside a generator
 * `yield` is an identifier and the line reads as a multiplication. It reports each such line, by the document's path
 * and the line number.
 */
export const SPACED_YIELDS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(
          Array.flatMap(ownDocuments(context.files), ({ path, text }) => {
            return Array.map(spacedYieldLines(text), (line) => {
              return {
                fix: FIX,
                message: `Line ${line} of ${path} holds \`yield * \`: \`vp fmt\` spaced a \`yield*\` written outside a generator into a multiplication.`,
                subject: `${path}:${line}`,
              };
            });
          }),
        );
      },
    };
  },
  name: 'spaced-yields',
  options: NoOptionsSchema,
});
