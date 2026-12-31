import { Array, Console, Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { trialFlag } from '#src/app/cli/trial-flag.ts';
import { comparison } from '#src/features/comparing/lib/comparison.ts';
import { type Correction, writesOf } from '#src/features/comparing/model/correction.ts';
import { pageIdOf } from '#src/shared/api/page-id.ts';
import { databaseCallTexts } from '#src/shared/model/database-call.ts';
import type { PageId } from '#src/shared/model/page-id.ts';

/**
 * The file a collection was saved to.
 */
const savedFile = (collection: string) => {
  return Flag.File(collection).pipe(Flag.withDescription(`The file db_list saved ${collection} to, with as_file`));
};

/**
 * Prints the calls that put everything right that can be put right.
 */
const printWrites = Effect.fnUntraced(function* (corrections: readonly Correction[], slug: PageId) {
  const writes = writesOf(corrections);

  if (Array.isReadonlyArrayEmpty(writes)) {
    return yield* Console.error('Nothing to store.');
  }

  const calls = yield* databaseCallTexts(writes, slug);

  return yield* Effect.forEach(
    calls,
    (call) => {
      return Console.log(call);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * `compare`: holds the Dashboard against GitHub, and prints what is out of date and the call that puts it right.
 */
export const compareCommand = Command.make(
  'compare',
  {
    log: savedFile('log'),
    merges: savedFile('merges'),
    streams: savedFile('streams'),
    tasks: savedFile('tasks'),
    trial: trialFlag,
  },
  Effect.fn('compare')(function* ({ trial, ...files }) {
    const slug = yield* pageIdOf(trial);
    const corrections = yield* comparison(files);

    yield* Effect.forEach(
      corrections,
      ({ found }) => {
        return Console.error(found);
      },
      {
        concurrency: 1,
        discard: true,
      },
    );

    yield* printWrites(corrections, slug);
  }),
).pipe(Command.withDescription('Hold the Dashboard against GitHub, and print what is out of date and the arguments of db_write that put it right'));
