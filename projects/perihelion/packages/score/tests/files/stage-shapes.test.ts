import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, Option, Order, String } from 'effect';

import { Music } from '#src/shared/model/music.ts';
import { Score } from '#src/shared/model/score.ts';
import { readSchemaLines } from '#tests/helpers/schema-lines.ts';
import { COMMAND_PART, readStageLines } from '#tests/helpers/stage-lines.ts';

/**
 * Whether a line is of the part that another says a command takes, or of a value within it.
 */
const isWithin = (line: string, part: string) => {
  const path = String.replace(part, `: ${COMMAND_PART}`, '');

  return Array.some(['.', '<', '[', ':'], (next) => {
    return String.startsWith(line, String.concat(path, next));
  });
};

layer(NodeServices.layer)('The table of what the Stage reads', (it) => {
  it.effect.each([
    {
      document: 'the music of a Track',
      made: 'MakeMusic',
      schema: Music,
    },
    {
      document: 'a Score',
      made: 'MakeScore',
      schema: Score,
    },
  ])('has the fields, types and limits of $document', ({ made, schema }) => {
    return Effect.gen(function* () {
      const read = yield* readStageLines(made);
      const written = yield* readSchemaLines(schema);

      const ofCommands = Array.filter(read, String.endsWith(COMMAND_PART));

      // The Schema goes on into what a command takes, where the table ends.
      const compared = Array.map(written, (line) => {
        const ofCommand = Array.findFirst(ofCommands, (part) => {
          return isWithin(line, part);
        });

        return Option.getOrElse(ofCommand, Function.constant(line));
      });

      assert.deepStrictEqual(Array.sort(read, Order.String), Array.sort(Array.dedupe(compared), Order.String));
    });
  });
});
