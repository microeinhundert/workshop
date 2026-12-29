import { checkConstructor, NoOptionsSchema, type TextFile } from '@microeinhundert/workspace-checks';
import { Array, Effect, pipe, String } from 'effect';

import { instructionFiles, isNestedInstructions } from '#src/features/agents/lib/instruction-files.ts';
import { instructionSentences, isAddingToRoot } from '#src/features/agents/lib/instruction-sentences.ts';

/**
 * How to open a nested `AGENTS.md`.
 */
const FIX = 'Say before the first section that the file adds to the root: "Adds to the root `AGENTS.md`."';

/**
 * The start of a document's first section.
 */
const FIRST_SECTION = /^## /mu;

/**
 * Whether the opening of a document, all before its first section, says that it adds to the root `AGENTS.md`.
 */
const opensOnRoot = ({ text }: TextFile): boolean => {
  const opening = pipe(String.split(text, FIRST_SECTION), Array.headNonEmpty);

  return Array.some(instructionSentences(opening), ({ text: sentence }) => {
    return isAddingToRoot(sentence);
  });
};

/**
 * Builds the `nested-instructions` Check: every `AGENTS.md` below the repository root says
 * before its first section that it adds to the root's, so an agent that starts at the nested one
 * reads both and none reads it as the whole. It reports each file that does not by its path.
 */
export const NESTED_INSTRUCTIONS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        const silent = Array.filter(instructionFiles(context.files), (file) => {
          return isNestedInstructions(file.path) && !opensOnRoot(file);
        });

        return Effect.succeed(
          Array.map(silent, ({ path }) => {
            return {
              fix: FIX,
              message: `${path} does not say in its opening that it adds to the root AGENTS.md.`,
              subject: path,
            };
          }),
        );
      },
    };
  },
  name: 'nested-instructions',
  options: NoOptionsSchema,
});
