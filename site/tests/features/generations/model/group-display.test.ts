import { describe, it } from '@effect/vitest';
import { Cause, DateTime, Option, Predicate, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { expect } from 'vite-plus/test';

import { groupProgressText, isDeletable, itemStatusNote, latestGroupResult, previewUrl } from '@/features/generations/model/group-display';
import { MemberStatusSchema } from '@/features/generations/model/group-status';
import type { GroupItemSchema, GroupStateSchema } from '@/features/generations/model/group-views';
import { IdentifierSchema } from '@/shared/model/identity';

/**
 * A group member's state.
 */
type GroupItem = typeof GroupItemSchema.Type;

/**
 * A group's state.
 */
type GroupState = typeof GroupStateSchema.Type;

/**
 * Members with any status, with or without an image and a provider error.
 */
const Member = Schema.Struct({ error: Schema.NullOr(Schema.String), image_url: Schema.optionalKey(Schema.String), status: MemberStatusSchema });

/**
 * A group member with the given status, image and error.
 */
const member = (fields: Partial<GroupItem> & Pick<GroupItem, 'error' | 'status'>): GroupItem => {
  return { draft_id: IdentifierSchema.make('draft'), index: 0, request_id: IdentifierSchema.make('job-1'), ...fields };
};

/**
 * A settled four-image group with the given changes to its counts and progress.
 */
const group = (changes: Partial<GroupState> = {}): GroupState => {
  return {
    count: 4,
    counts: { active: 0, deleted: 0, failed: 0, queued: 0, ready: 4, unknown: 0 },
    cover_request_id: IdentifierSchema.make('job-1'),
    created: DateTime.makeUnsafe('2026-03-04T10:00:00.000Z'),
    draft_id: IdentifierSchema.make('draft'),
    items: [],
    kind: 'bulk',
    polling: { continue_polling: false, retry_after_seconds: null },
    prompt: 'A person in the scene',
    prompt_details: { source: 'submitted', text: 'A person in the scene' },
    request_id: IdentifierSchema.make('group'),
    resolution: '2k',
    status: 'Ready',
    submission_remaining: false,
    view_url: '/groups/group',
    ...changes,
  };
};

/**
 * Counts of a group where every member is accounted for by the given counts.
 */
const counts = (changes: Partial<GroupState['counts']>): GroupState['counts'] => {
  return { active: 0, deleted: 0, failed: 0, queued: 0, ready: 0, unknown: 0, ...changes };
};

describe('Group members', () => {
  it.prop('offers deletion for every member except deleted and queued ones', { status: MemberStatusSchema }, ({ status }) => {
    return isDeletable(member({ error: null, status })) === (status !== 'Deleted' && status !== 'Queued');
  });

  it.prop('previews a member image only once the member is ready', { fields: Member }, ({ fields }) => {
    return Option.isSome(previewUrl(member(fields))) === (fields.status === 'Ready' && Predicate.isString(fields.image_url));
  });

  it.each([
    ['BFL moderated the request.', member({ error: 'BFL moderated the request.', status: 'Unknown' })],
    ['This image was deleted.', member({ error: null, status: 'Deleted' })],
    ['Waiting to be submitted from your conversation.', member({ error: null, status: 'Queued' })],
    ['Submission outcome is uncertain. Do not resubmit this item.', member({ error: null, status: 'Unknown' })],
    ['Your image is being generated.', member({ error: null, status: 'Generating' })],
  ])('explains a member without an image as %j', (note, item) => {
    expect(itemStatusNote(item)).toBe(note);
  });
});

describe('Group progress', () => {
  it.each([
    [
      'queued submissions first',
      group({ counts: counts({ queued: 2, unknown: 1 }), poll_errors: [{ index: 0, message: 'timeout' }], submission_remaining: true }),
      '2 images are queued. Continue your ChatGPT conversation to submit the remaining items.',
    ],
    [
      'failed status checks next',
      group({ poll_errors: [{ index: 0, message: 'timeout' }], polling: { continue_polling: true, retry_after_seconds: 2 } }),
      'Some status checks could not complete. Saved images remain available; checking again…',
    ],
    ['active generation next', group({ counts: counts({ active: 3, ready: 1 }), poll_errors: [], polling: { continue_polling: true, retry_after_seconds: 2 } }), '1 of 4 ready. Updating automatically…'],
    ['uncertain submissions before failures', group({ counts: counts({ failed: 1, ready: 2, unknown: 1 }) }), 'Some submissions need attention. Their outcome is uncertain; do not submit them again.'],
    ['failures before deletion', group({ counts: counts({ failed: 1, ready: 3 }) }), '3 ready · 1 unsuccessful. No failed items are retried automatically.'],
    ['a fully deleted group', group({ counts: counts({ deleted: 4 }) }), 'All images in this group have been deleted.'],
    ['a ready group', group(), 'Your group is ready.'],
  ])('reports %s', (_case, state, text) => {
    expect(groupProgressText(state)).toBe(text);
  });
});

describe('Latest group result', () => {
  it('prefers live progress once it has produced a state', () => {
    const live = group({ counts: counts({ active: 3, ready: 1 }) });

    expect(AsyncResult.value(latestGroupResult(AsyncResult.success(group()), AsyncResult.success(live)))).toStrictEqual(Option.some(live));
  });

  it('falls back to the saved state before live progress produces one', () => {
    const saved = group();

    expect(AsyncResult.value(latestGroupResult(AsyncResult.success(saved), AsyncResult.initial()))).toStrictEqual(Option.some(saved));
  });

  it('reports a failed update while keeping the latest known state', () => {
    const saved = group();
    const result = latestGroupResult(AsyncResult.success(saved), AsyncResult.fail('offline'));

    expect([AsyncResult.error(result), AsyncResult.value(result)]).toStrictEqual([Option.some('offline'), Option.some(saved)]);
  });

  it('reports the live failure before the saved failure', () => {
    const result = latestGroupResult(AsyncResult.fail('saved offline'), AsyncResult.fail('live offline'));

    expect(AsyncResult.error(result)).toStrictEqual(Option.some('live offline'));
  });

  it.each([
    ['a defect in the live progress', AsyncResult.success<GroupState, string>(group()), AsyncResult.failure<GroupState, string>(Cause.die('broken stream'))],
    ['an interrupted live progress', AsyncResult.success<GroupState, string>(group()), AsyncResult.failure<GroupState, string>(Cause.interrupt())],
    ['a defect in the saved state', AsyncResult.failure<GroupState, string>(Cause.die('broken query')), AsyncResult.initial<GroupState, string>()],
    ['an interrupted saved state', AsyncResult.failure<GroupState, string>(Cause.interrupt()), AsyncResult.initial<GroupState, string>()],
  ])('reports %s as a failure', (_case, saved, progress) => {
    expect(AsyncResult.isFailure(latestGroupResult(saved, progress))).toBe(true);
  });

  it('keeps the saved state when the live progress fails without a typed error', () => {
    const saved = group();

    expect(AsyncResult.value(latestGroupResult(AsyncResult.success(saved), AsyncResult.failure(Cause.die('broken stream'))))).toStrictEqual(Option.some(saved));
  });

  it('knows nothing before either the saved state or live progress arrives', () => {
    expect(AsyncResult.isInitial(latestGroupResult(AsyncResult.initial(), AsyncResult.initial()))).toBe(true);
  });
});
