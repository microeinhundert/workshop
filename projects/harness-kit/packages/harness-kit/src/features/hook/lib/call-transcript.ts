import { Effect, FileSystem, MutableHashMap, Option } from 'effect';

import { CallTranscripts } from '#src/features/hook/model/call-transcripts.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * The text of the transcript at the given path, none when it is missing or cannot be read. Within a dispatched hook
 * call it is read once (`CallTranscripts`): the lookup and the insert of a new read happen in one synchronous step, so
 * the Policies of the call, which run concurrently, share the first one's read.
 */
export const transcriptText = Effect.fn('transcriptText')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const callTranscripts = yield* CallTranscripts;
  const read = absentWhenUnreadable(fileSystem.readFileString(file));

  if (Option.isNone(callTranscripts)) {
    return yield* read;
  }

  const held = callTranscripts.value;
  const fresh = yield* Effect.cached(read);

  const entry = yield* Effect.sync(() => {
    return Option.getOrElse(MutableHashMap.get(held, file), () => {
      MutableHashMap.set(held, file, fresh);

      return fresh;
    });
  });

  return yield* entry;
});
