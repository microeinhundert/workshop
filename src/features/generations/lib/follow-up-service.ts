import { Context, Effect, HashSet, Layer, Option } from 'effect';

import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { requireUnvisitedRevision } from '@/features/generations/lib/guards';
import type { Generation } from '@/features/generations/model/generation';
import { domain } from '@/shared/lib/effects';
import { GenerationRef } from '@/shared/model/identity';
import { Ids, type Operation, Time } from '@/shared/model/ports';
import type { ParentRef, ReferenceSet } from '@/shared/model/types';

/**
 * Shown when a revision in the follow-up chain is gone, so the original references cannot be recovered.
 */
const UNAVAILABLE_HISTORY = 'Original reference history is unavailable; start from the original uploaded photos';

/**
 * Shown when a follow-up edit targets a generation that is missing or not finished.
 */
const SELECT_COMPLETED = 'Select a completed generation from this draft';

/**
 * Parses the stored parent pointer of a revision into a validated generation reference.
 */
const parentRef = (parent: ParentRef) => {
  return domain(() => {
    return GenerationRef.make(parent.draft_id, parent.request_id);
  });
};

/**
 * Records a revision as visited while walking a follow-up chain, failing on cycles or excessive depth.
 */
const markVisited = (ref: GenerationRef, visited: HashSet.HashSet<string>) => {
  return domain(() => {
    return requireUnvisitedRevision(ref, visited);
  });
};

/**
 * Generation lookups the revision walk uses to load each parent.
 */
type RevisionAccess = (typeof GenerationAccess)['Service'];

/**
 * Walks parent revisions back to the generation that used the originally uploaded photos and returns its
 * scene, so edits never compound artefacts from earlier generated images.
 */
const originalScene = (access: RevisionAccess, generation: Generation, visited: HashSet.HashSet<string>): Operation<ReferenceSet['scene']> => {
  return Effect.gen(function* () {
    const input = generation.inputSnapshot;

    const parentPointer = Option.filter(Option.fromNullOr(input.parent), () => {
      return input.reference_mode !== 'original';
    });

    if (Option.isNone(parentPointer)) {
      return input.scene;
    }

    const ref = yield* parentRef(parentPointer.value);
    const next = yield* markVisited(ref, visited);
    const parent = yield* access.generation(ref, UNAVAILABLE_HISTORY);

    return yield* originalScene(access, parent, next);
  });
};

/**
 * Restores the original references of a generation: its own person and optional references, with the
 * scene of the revision that used the originally uploaded photos.
 */
const originalReferences = Effect.fn('FollowUps.originalReferences')(function* (access: RevisionAccess, generation: Generation) {
  const { person, references = [] } = generation.inputSnapshot;
  const scene = yield* originalScene(access, generation, HashSet.empty());
  const original: ReferenceSet = { person, references, scene };

  return original;
});

/**
 * Builds the follow-up service from draft and generation access plus ID and time sources.
 */
const make = Effect.gen(function* () {
  const draftAccess = yield* DraftAccess;
  const drafts = yield* DraftService;
  const generationAccess = yield* GenerationAccess;
  const ids = yield* Ids;
  const time = yield* Time;

  /**
   * Branches a new child draft that applies the instruction to a completed generation.
   */
  const edit = Effect.fn('FollowUps.edit')(function* (ref: GenerationRef, instruction: string) {
    const composition = yield* draftAccess.composition(ref.draftId);
    const generation = yield* generationAccess.generation(ref, SELECT_COMPLETED);
    yield* domain(() => {
      return generation.requireReady(SELECT_COMPLETED);
    });
    const references = yield* originalReferences(generationAccess, generation);
    const id = yield* ids.next;
    const now = yield* time.timestamp;

    const child = yield* domain(() => {
      return composition.branch({ id, instruction, now, parent: generation.ref, references, source: generation.inputSnapshot });
    });

    return yield* drafts.save(child);
  });

  return { edit };
});

/**
 * Branches a new draft from a completed generation, restoring its original uploaded references.
 */
export class FollowUpService extends Context.Service<FollowUpService, Effect.Success<typeof make>>()('Studio/FollowUps') {
  static readonly layer = Layer.effect(FollowUpService, make);
}
