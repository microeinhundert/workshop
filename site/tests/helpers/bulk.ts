import { Array, Effect, MutableRef, Option } from 'effect';

import { studio } from './studio.ts';
import type { ToolSuccess } from './tool-results.ts';

/**
 * Prepares a draft and starts a bulk group of the given size.
 */
export const setup = Effect.fn('setup')(function* (count: number) {
  const fixture = yield* studio();
  const { ref } = yield* fixture.prepared;
  const args = { count, draft_id: ref.draft_id, request_id: 'bulk-request' };
  const group = yield* fixture.tool('compose_generate_bulk', args);

  return { args, fixture, group, ref: { draft_id: args.draft_id, request_id: args.request_id } };
});

/**
 * A started bulk group and its fixture.
 */
export type BulkSetup = Effect.Success<ReturnType<typeof setup>>;

/**
 * A generation group as the bulk tools answer it.
 */
export type Group = ToolSuccess<'compose_generate_bulk'>;

/**
 * One member of a generation group.
 */
export type GroupMember = Group['items'][number];

/**
 * Last member of a group, the one still queued after the first submission window.
 */
export const lastItem = (group: Group) => {
  return Option.getOrThrow(Array.last(group.items));
};

/**
 * The generation reference of a group member, as the single-generation tools address it.
 */
export const memberRef = (item: GroupMember) => {
  return { draft_id: item.draft_id, request_id: item.request_id };
};

/**
 * Bulk group whose members are polled to ready.
 */
export const readyGroup = Effect.fn('readyGroup')(function* (count: number) {
  const context = yield* setup(count);
  MutableRef.set(context.fixture.state.ready, true);
  const state = yield* context.fixture.tool('compose_poll_bulk', context.ref);

  return { ...context, state };
});
