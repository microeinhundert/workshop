import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect } from 'effect';

import { ownDocuments } from '#src/features/docs/lib/own-documents.ts';
import { spacedYieldLines } from '#src/features/docs/lib/spaced-yields.ts';

/**
 * How to keep an example's `yield*`: a generator around it, inside which the formatter reads it as a delegation.
 */
const FIX = 'Wrap the example in `Effect.gen(function* () { … })`, so `vp fmt` reads its `yield*` inside a generator and leaves it as written.';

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
