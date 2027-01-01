import { problemsOf } from '@microeinhundert/owner-dashboard-documents';
import { Array, Effect, Option } from 'effect';

import { type WantedWrite, writeOf } from '#src/features/writing/model/wanted-write.ts';
import { CommandRefused } from '#src/shared/model/command-failures.ts';

/**
 * The write as the database takes it, once nothing is wrong with it.
 */
export const checkedWrite = Effect.fn('checkedWrite')(function* (wanted: WantedWrite) {
  const {
    fields,
    isOwnerSaid,
    path: [collection],
    version,
  } = wanted;

  const problems = yield* problemsOf({
    collection,
    fields,
    isNew: Option.isNone(version),
    isOwnerSaid,
  });

  if (Array.isReadonlyArrayNonEmpty(problems)) {
    return yield* CommandRefused.make({
      message: `This cannot be stored in ${collection}:\n${Array.join(problems, '\n')}`,
    });
  }

  return writeOf(wanted);
});
