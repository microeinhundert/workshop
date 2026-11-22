import { assert, describe, it } from '@effect/vitest';
import { Option, Predicate, Schema } from 'effect';

import { isLiveMember, itemStatusNote, memberTone, previewUrl } from '#src/features/generations/model/group-display.ts';
import { MemberStatusSchema } from '#src/features/generations/model/group-status.ts';
import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import { IdentifierSchema } from '#src/shared/model/identifiers.ts';

/**
 * A group member's state.
 */
type GroupItem = typeof GroupItemSchema.Type;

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

describe('Group member display', () => {
  it.prop(
    'offers the star and deletion for every member except deleted and queued ones',
    {
      status: MemberStatusSchema,
    },
    ({ status }) => {
      return (
        isLiveMember(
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
});
