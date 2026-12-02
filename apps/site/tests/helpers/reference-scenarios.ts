import type { WireArguments } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Array, Effect, MutableRef } from 'effect';

import { CAPTION, imageFile } from '#tests/helpers/draft-inputs.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import type { ToolSuccess } from '#tests/helpers/tool-success.ts';

/**
 * Tool arguments that attach the outfit image as an optional reference, with changes.
 */
export const upload = (id: string, changes: WireArguments = {}): WireArguments => {
  return {
    draftId: id,
    file: imageFile('outfit'),
    purpose: 'Use this outfit',
    referenceKey: 'outfit',
    role: 'reference',
    ...changes,
  };
};

/**
 * Keys of a draft's optional references, in saved order.
 */
export const referenceKeys = (draft: Pick<ToolSuccess<'compose_update'>, 'references'>) => {
  return Array.map(draft.references, (item) => {
    return item.key;
  });
};

/**
 * Key and purpose of each of a draft's optional references, in saved order.
 */
export const referencePurposes = (draft: Pick<ToolSuccess<'compose_update'>, 'references'>) => {
  return Array.map(draft.references, (item) => {
    return [item.key, item.purpose];
  });
};

/**
 * Ready-to-generate draft with an outfit reference that its prompt reviews.
 */
export const prepared = Effect.gen(function* () {
  const fixture = yield* studio();
  const { draft, ref } = yield* fixture.prepared;
  yield* fixture.attachReference(draft.id);
  yield* fixture.tool('compose_update', {
    draftId: draft.id,
    prompt: `${CAPTION} Use the outfit in <ref_image_2>.`,
  });

  return {
    draft,
    fixture,
    ref,
  };
});

/**
 * Prepared outfit draft whose first generation completed.
 */
export const completed = Effect.gen(function* () {
  const context = yield* prepared;
  yield* context.fixture.tool('compose_generate', context.ref);
  MutableRef.set(context.fixture.state.ready, true);
  yield* context.fixture.tool('compose_poll', context.ref);

  return context;
});

/**
 * Starts a fresh version of a completed outfit generation.
 */
export const freshVersion = ({ draft, fixture, ref }: Effect.Success<typeof completed>) => {
  return fixture.tool('compose_edit', {
    draftId: draft.id,
    instruction: 'Change the pose',
    requestId: ref.requestId,
  });
};
