import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Cause, DateTime, Option, Predicate, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { groupProgressText, groupSummary, isDeletable, itemStatusNote, latestGroupResult, memberTone, previewUrl } from '#src/features/generations/model/group-display.ts';
import { MemberStatusSchema } from '#src/features/generations/model/group-status.ts';
import type { GroupItemSchema, GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { IdentifierSchema } from '#src/shared/model/identifiers.ts';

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
const Member = Schema.Struct({
  error: Schema.Option(Schema.String),
  imageUrl: Schema.optionalKey(Schema.String),
  status: MemberStatusSchema,
});

/**
 * A group member with the given status, image and error.
 */
const member = (fields: Partial<GroupItem> & Pick<GroupItem, 'status'>): GroupItem => {
  return {
    draftId: IdentifierSchema.make('draft'),
    error: Option.none(),
    index: 0,
    requestId: IdentifierSchema.make('job-1'),
    ...fields,
  };
};

/**
 * A settled four-image group with the given changes to its counts and progress.
 */
const group = (changes: Partial<GroupState> = {}): GroupState => {
  return {
    count: 4,
    counts: {
      active: 0,
      deleted: 0,
      failed: 0,
      queued: 0,
      ready: 4,
      unknown: 0,
    },
    coverRequestId: Option.some('job-1'),
    created: DateTime.makeUnsafe('2026-03-04T10:00:00.000Z'),
    draftId: IdentifierSchema.make('draft'),
    input: {
      prompt: 'A person in the scene',
    },
    items: [],
    kind: 'bulk',
    polling: {
      continuePolling: false,
    },
    promptDetails: {
      source: 'submitted',
      text: 'A person in the scene',
    },
    requestId: IdentifierSchema.make('group'),
    resolution: '2k',
    status: 'Ready',
    submissionRemaining: false,
    viewUrl: '/groups/group',
    ...changes,
  };
};

/**
 * Counts of a group where every member is accounted for by the given counts.
 */
const counts = (changes: Partial<GroupState['counts']>): GroupState['counts'] => {
  return {
    active: 0,
    deleted: 0,
    failed: 0,
    queued: 0,
    ready: 0,
    unknown: 0,
    ...changes,
  };
};

describe('Group display', () => {
  it.prop(
    'offers deletion for every member except deleted and queued ones',
    {
      status: MemberStatusSchema,
    },
    ({ status }) => {
      return (
        isDeletable(
          member({
            status,
          }),
        ) === (status !== 'Deleted' && status !== 'Queued')
      );
    },
  );

  it.prop(
    'previews a member image only once the member is ready',
    {
      fields: Member,
    },
    ({ fields }) => {
      return Option.isSome(previewUrl(member(fields))) === (fields.status === 'Ready' && Predicate.isString(fields.imageUrl));
    },
  );

  it.each([
    {
      item: member({
        error: Option.some('BFL moderated the request.'),
        status: 'Unknown',
      }),
      note: 'BFL moderated the request.',
    },
    {
      item: member({
        status: 'Deleted',
      }),
      note: 'This image was deleted.',
    },
    {
      item: member({
        status: 'Queued',
      }),
      note: 'Waiting to be submitted from your conversation.',
    },
    {
      item: member({
        status: 'Unknown',
      }),
      note: 'Submission outcome is uncertain. Do not resubmit this item.',
    },
    {
      item: member({
        status: 'Generating',
      }),
      note: 'Your image is being generated.',
    },
  ])('explains a member without an image as $note', ({ item, note }) => {
    assert.strictEqual(itemStatusNote(item), note);
  });

  it.each([
    {
      status: 'Ready',
      tone: 'ready',
    },
    {
      status: 'Generating',
      tone: 'neutral',
    },
    {
      status: 'Queued',
      tone: 'neutral',
    },
    {
      status: 'Submitting',
      tone: 'neutral',
    },
    {
      status: 'Deleted',
      tone: 'neutral',
    },
    {
      status: 'Content Moderated',
      tone: 'error',
    },
    {
      status: 'Rejected',
      tone: 'error',
    },
    {
      status: 'Unknown',
      tone: 'error',
    },
  ] as const)('shows a $status member in the $tone tone', ({ status, tone }) => {
    assert.strictEqual(
      memberTone(
        member({
          status,
        }),
      ),
      tone,
    );
  });

  it.each([
    {
      state: group({
        count: 1,
        counts: counts({
          ready: 1,
        }),
      }),
      text: '1 image · 1 ready · 2k resolution',
    },
    {
      state: group(),
      text: '4 images · 4 ready · 2k resolution',
    },
  ])('summarizes a group as $text', ({ state, text }) => {
    assert.strictEqual(groupSummary(state), text);
  });

  it.each([
    {
      case: 'a single queued submission',
      state: group({
        counts: counts({
          queued: 1,
        }),
        submissionRemaining: true,
      }),
      text: '1 image is queued. Continue your ChatGPT conversation to submit the remaining items.',
    },
    {
      case: 'queued submissions first',
      state: group({
        counts: counts({
          queued: 2,
          unknown: 1,
        }),
        pollErrors: [
          {
            index: 0,
            message: 'timeout',
          },
        ],
        submissionRemaining: true,
      }),
      text: '2 images are queued. Continue your ChatGPT conversation to submit the remaining items.',
    },
    {
      case: 'failed status checks next',
      state: group({
        pollErrors: [
          {
            index: 0,
            message: 'timeout',
          },
        ],
        polling: {
          continuePolling: true,
          retryAfterSeconds: 2,
        },
      }),
      text: 'Some status checks could not complete. Saved images remain available; checking again…',
    },
    {
      case: 'active generation next',
      state: group({
        counts: counts({
          active: 3,
          ready: 1,
        }),
        pollErrors: [],
        polling: {
          continuePolling: true,
          retryAfterSeconds: 2,
        },
      }),
      text: '1 of 4 ready. Updating automatically…',
    },
    {
      case: 'uncertain submissions before failures',
      state: group({
        counts: counts({
          failed: 1,
          ready: 2,
          unknown: 1,
        }),
      }),
      text: 'Some submissions need attention. Their outcome is uncertain; do not submit them again.',
    },
    {
      case: 'failures before deletion',
      state: group({
        counts: counts({
          failed: 1,
          ready: 3,
        }),
      }),
      text: '3 ready · 1 unsuccessful. No failed items are retried automatically.',
    },
    {
      case: 'a fully deleted group',
      state: group({
        counts: counts({
          deleted: 4,
        }),
      }),
      text: 'All images in this group have been deleted.',
    },
    {
      case: 'a ready group',
      state: group(),
      text: 'Your group is ready.',
    },
  ])('reports the progress of $case', ({ state, text }) => {
    assert.strictEqual(groupProgressText(state), text);
  });

  it('prefers live progress once it has produced a state', () => {
    const live = group({
      counts: counts({
        active: 3,
        ready: 1,
      }),
    });

    const result = latestGroupResult(AsyncResult.success(group()), AsyncResult.success(live));

    assertSome(AsyncResult.value(result), live);
  });

  it('falls back to the saved state before live progress produces one', () => {
    const saved = group();

    const result = latestGroupResult(AsyncResult.success(saved), AsyncResult.initial());

    assertSome(AsyncResult.value(result), saved);
  });

  it('reports a failed update while keeping the latest known state', () => {
    const saved = group();

    const result = latestGroupResult(AsyncResult.success(saved), AsyncResult.fail('offline'));

    assertSome(AsyncResult.error(result), 'offline');
    assertSome(AsyncResult.value(result), saved);
  });

  it('reports the live failure before the saved failure', () => {
    const result = latestGroupResult(AsyncResult.fail('saved offline'), AsyncResult.fail('live offline'));

    assertSome(AsyncResult.error(result), 'live offline');
  });

  it.each([
    {
      case: 'a defect in the live progress',
      progress: AsyncResult.failure<GroupState, string>(Cause.die('broken stream')),
      saved: AsyncResult.success<GroupState, string>(group()),
    },
    {
      case: 'an interrupted live progress',
      progress: AsyncResult.failure<GroupState, string>(Cause.interrupt()),
      saved: AsyncResult.success<GroupState, string>(group()),
    },
    {
      case: 'a defect in the saved state',
      progress: AsyncResult.initial<GroupState, string>(),
      saved: AsyncResult.failure<GroupState, string>(Cause.die('broken query')),
    },
    {
      case: 'an interrupted saved state',
      progress: AsyncResult.initial<GroupState, string>(),
      saved: AsyncResult.failure<GroupState, string>(Cause.interrupt()),
    },
  ])('reports $case as a failure', ({ progress, saved }) => {
    const result = latestGroupResult(saved, progress);

    assert.isTrue(AsyncResult.isFailure(result));
  });

  it('keeps the saved state when the live progress fails without a typed error', () => {
    const saved = group();

    const result = latestGroupResult(AsyncResult.success(saved), AsyncResult.failure(Cause.die('broken stream')));

    assertSome(AsyncResult.value(result), saved);
  });

  it('knows nothing before either the saved state or live progress arrives', () => {
    const result = latestGroupResult(AsyncResult.initial(), AsyncResult.initial());

    assert.isTrue(AsyncResult.isInitial(result));
  });
});
