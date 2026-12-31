import { Option, pipe, String } from 'effect';

import { GeneratorFailed } from '#src/features/generator/model/content-failures.ts';
import { brokenMaterials } from '#src/features/generator/model/material-errors.ts';

/**
 * The error the Generator ends with (`PerihelionGenerateCommandlet.cpp`), which names its step, up to the log's next
 * line: it logs one alone, which the engine repeats in the summary at the log's end behind a category of its own.
 */
const GENERATOR_ERROR = /(?:^|\n)\[[^\]\n]+\]\[[^\]\n]+\]LogPerihelionGenerate: Error: (?<error>[\s\S]*?)\s*(?=\n\[\d{4}\.\d{2}\.\d{2}-|$)/u;

/**
 * The failure of a run of the Generator, read from the text of the run's log, whose place is given: the materials that
 * do not compile with the compiler's errors, or else the error the Generator ended with; none where the log has none.
 */
export const failedGenerator = (text: string, log: string) => {
  const failed = pipe(
    String.match(text, GENERATOR_ERROR),
    Option.flatMap(({ groups }) => {
      return Option.fromUndefinedOr(groups?.error);
    }),
    Option.map((message) => {
      return GeneratorFailed.make({
        message,
      });
    }),
  );

  return Option.firstSomeOf([brokenMaterials(text, log), failed]);
};
