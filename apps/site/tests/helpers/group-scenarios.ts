import { Effect, MutableRef, Struct } from 'effect';

import { studio } from '#tests/helpers/studio-fixture.ts';
import type { ToolSuccess } from '#tests/helpers/tool-success.ts';

/**
 * A generation group as the bulk tools answer it.
 */
export type WireGroup = ToolSuccess<'compose_generate_bulk'>;

/**
 * One member of a generation group.
 */
export type WireGroupMember = WireGroup['items'][number];

/**
 * Prepares a draft and starts a generation group of the given size through the bulk tools.
 */
export const setup = Effect.fn('setup')(function* (count: number) {
  const fixture = yield* studio();
  const { ref } = yield* fixture.prepared;

  const args = {
    count,
    draftId: ref.draftId,
    requestId: 'group-request',
  };

  const group = yield* fixture.tool('compose_generate_bulk', args);

  return {
    args,
    fixture,
    group,
    ref: Struct.pick(args, ['draftId', 'requestId']),
  };
});

/**
 * Generation group whose members are polled to ready.
 */
export const readyGroup = Effect.fn('readyGroup')(function* (count: number) {
  const context = yield* setup(count);
  MutableRef.set(context.fixture.state.ready, true);
  const state = yield* context.fixture.tool('compose_poll_bulk', context.ref);

  return {
    ...context,
    state,
  };
});
