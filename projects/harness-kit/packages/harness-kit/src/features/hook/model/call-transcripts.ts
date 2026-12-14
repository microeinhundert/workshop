import { Context, type Effect, type MutableHashMap, Option } from 'effect';

/**
 * The transcripts one hook call has read, by path: each read once, by whichever Policy asks first, its text none when
 * it cannot be read.
 */
export type ReadTranscripts = MutableHashMap.MutableHashMap<string, Effect.Effect<Option.Option<string>>>;

/**
 * The transcripts the hook call under way has read, which the dispatcher provides afresh for each call
 * (`decideEach`), so the stop checks of one call share one read of a transcript that grows for as long as its session
 * lasts. None outside a dispatched call (a Policy run on its own), where every reader reads for itself.
 */
export const CallTranscripts = Context.Reference<Option.Option<ReadTranscripts>>('@microeinhundert/harness-kit/features/hook/model/call-transcripts/CallTranscripts', {
  defaultValue: Option.none,
});
