import { checkConstructor, NoOptionsSchema, type TextFile } from '@microeinhundert/workspace-checks';
import { Array, Effect, pipe, Record, Result, String } from 'effect';

import { instructionFiles } from '#src/features/agents/lib/instruction-files.ts';
import { instructionSentences, isAddingToRoot } from '#src/features/agents/lib/instruction-sentences.ts';

/**
 * The fewest characters of a sentence the Check compares: a shorter one is a phrase that two files may well share.
 */
const LEAST = 60;

/**
 * How to bring a repeated sentence back to one place.
 */
const FIX = 'Keep the sentence in the file that owns the rule, the workspace level for one that holds for every project, and point to it from the others.';

/**
 * A sentence of an instruction file with the place it stands in.
 */
interface Placed {
  readonly path: string;
  readonly place: string;
  readonly sentence: string;
}

/**
 * The sentences of the instruction files that are long enough to compare, but for the one that opens a nested
 * `AGENTS.md`, which every one of them says.
 */
const placedSentences = (files: readonly TextFile[]): readonly Placed[] => {
  return Array.flatMap(instructionFiles(files), ({ path, text }) => {
    return Array.filterMap(instructionSentences(text), ({ line, text: sentence }) => {
      if (String.length(sentence) < LEAST || isAddingToRoot(sentence)) {
        return Result.failVoid;
      }

      return Result.succeed({
        path,
        place: `${path}:${line}`,
        sentence,
      });
    });
  });
};

/**
 * The finding for the places of one sentence, a failure where they all lie in one file.
 */
const requireRepeated = (placed: readonly [Placed, ...Placed[]]) => {
  const first = Array.headNonEmpty(placed);

  const isInOneFile = Array.every(placed, ({ path }) => {
    return path === first.path;
  });

  if (isInOneFile) {
    return Result.failVoid;
  }

  const places = Array.map(placed, ({ place }) => {
    return place;
  });

  return Result.succeed({
    fix: FIX,
    message: `One sentence stands in ${Array.join(places, ', ')}: "${first.sentence}"`,
    subject: first.place,
  });
};

/**
 * Builds the `repeated-sentences` Check: no sentence of 60 characters or more stands in two of the files that instruct
 * an agent, since a rule changed in one place would still be read as it was in the other. Upper and lower case, links,
 * emphasis and the marks of code make no difference; a sentence put in other words is not found. It reports each
 * sentence once, by the first place, with all of them.
 */
export const REPEATED_SENTENCES_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        const findings = pipe(
          placedSentences(context.files),
          Array.groupBy(({ sentence }) => {
            return String.toLowerCase(sentence);
          }),
          Record.values,
          Array.filterMap(requireRepeated),
        );

        return Effect.succeed(findings);
      },
    };
  },
  name: 'repeated-sentences',
  options: NoOptionsSchema,
});
