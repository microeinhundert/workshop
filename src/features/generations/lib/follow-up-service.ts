import { Context, Effect, HashSet, Layer } from 'effect';

import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { requireUnvisitedRevision } from '@/features/generations/lib/guards';
import type { Generation } from '@/features/generations/model/generation';
import { domain } from '@/shared/lib/effects';
import { GenerationRef } from '@/shared/model/identity';
import { Ids, Time } from '@/shared/model/ports';
import type { ParentRef, ReferenceSet } from '@/shared/model/types';

const UNAVAILABLE_HISTORY = 'Original reference history is unavailable; start from the original uploaded photos';

const SELECT_COMPLETED = 'Select a completed generation from this draft';

const parentRef = (parent: ParentRef) => {
  return domain(() => {
    return GenerationRef.make(parent.draft_id, parent.request_id);
  });
};

const markVisited = (ref: GenerationRef, visited: HashSet.HashSet<string>) => {
  return domain(() => {
    return requireUnvisitedRevision(ref, visited);
  });
};

const make = Effect.gen(function* () {
  const draftAccess = yield* DraftAccess;
  const drafts = yield* DraftService;
  const generationAccess = yield* GenerationAccess;
  const ids = yield* Ids;
  const time = yield* Time;

  const originalReferences = Effect.fn('FollowUps.originalReferences')(function* (initial: Generation) {
    const { person, references = [] } = initial.inputSnapshot;
    let generation = initial;
    let visited = HashSet.empty<string>();
    while (true) {
      const input = generation.inputSnapshot;
      if (input.parent === null || input.reference_mode === 'original') {
        const original: ReferenceSet = { person, references, scene: input.scene };
        return original;
      }
      const ref = yield* parentRef(input.parent);
      visited = yield* markVisited(ref, visited);
      generation = yield* generationAccess.generation(ref, UNAVAILABLE_HISTORY);
    }
  });

  const edit = Effect.fn('FollowUps.edit')(function* (ref: GenerationRef, instruction: string) {
    const composition = yield* draftAccess.composition(ref.draftId);
    const generation = yield* generationAccess.generation(ref, SELECT_COMPLETED);
    yield* domain(() => {
      return generation.requireReady(SELECT_COMPLETED);
    });
    const references = yield* originalReferences(generation);
    const id = yield* ids.next;
    const now = yield* time.timestamp;
    const child = yield* domain(() => {
      return composition.branch({ id, instruction, now, parent: generation.ref, references, source: generation.inputSnapshot });
    });
    return yield* drafts.save(child);
  });

  return { edit };
});

/** Branches a new draft from a completed generation, restoring its original uploaded references. */
export class FollowUpService extends Context.Service<FollowUpService, Effect.Success<typeof make>>()('Studio/FollowUps') {
  static readonly layer = Layer.effect(FollowUpService, make);
}
