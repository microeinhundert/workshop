import { assert, describe, it } from '@effect/vitest';
import { DateTime, Option, Predicate, Schema } from 'effect';

import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { groupDay, isLiveMember, previewUrl } from '#src/features/generations/model/group-display.ts';
import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { NEW_YORK } from '#tests/helpers/viewer-zone.ts';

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
  status: GenerationStatusSchema,
});

/**
 * A group member with the given status, image and error.
 */
const member = (fields: Partial<GroupItem> & Pick<GroupItem, 'status'>): GroupItem => {
  return {
    draftId: DraftIdSchema.make('draft'),
    error: Option.none(),
    index: 0,
    requestId: RequestIdSchema.make('job-1'),
    ...fields,
  };
};

describe('Group display', () => {
  describe('Group member display', () => {
    it.prop(
      'offers the star and deletion for every member except deleted ones',
      {
        status: GenerationStatusSchema,
      },
      ({ status }) => {
        return (
          isLiveMember(
            member({
              status,
            }),
          ) ===
          (status !== 'Deleted')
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
  });

  describe('Group day', () => {
    it('reads the day a group was made in UTC, late in the evening too', () => {
      assert.strictEqual(
        groupDay(
          {
            created: DateTime.makeUnsafe('2026-11-18T23:05:00Z'),
          },
          Option.none(),
        ),
        'Nov 18, 2026',
      );
    });

    it('reads the day in the viewer’s zone once it is known, so an evening in the Americas stays on its own day', () => {
      assert.strictEqual(
        groupDay(
          {
            created: DateTime.makeUnsafe('2026-11-19T03:05:00Z'),
          },
          Option.some(NEW_YORK),
        ),
        'Nov 18, 2026',
      );
    });
  });
});
