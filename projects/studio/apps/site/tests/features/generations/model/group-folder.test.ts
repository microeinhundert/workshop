import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { folderKey, folderSummary, isFolderGenerating } from '#src/features/generations/model/group-folder.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { groupCard } from '#tests/helpers/listing-cards.ts';
import { NEW_YORK } from '#tests/helpers/viewer-zone.ts';

describe('Group folder', () => {
  it('gives the day a finished group was made', () => {
    const card = groupCard('group');

    assert.isFalse(isFolderGenerating(card));
    assert.strictEqual(folderSummary(card, Option.none()), 'Nov 18, 2026');
  });

  it('gives the day in the viewer’s zone once it is known', () => {
    const card = groupCard('group');

    assert.strictEqual(folderSummary(card, Option.some(NEW_YORK)), 'Nov 17, 2026');
  });

  it('counts the ready images of a group still generating', () => {
    const card = groupCard('group', 1);

    assert.isTrue(isFolderGenerating(card));
    assert.strictEqual(folderSummary(card, Option.none()), '1 of 4 ready');
  });

  it('tells apart the folders of groups of different drafts started by the same request id', () => {
    const card = groupCard('group');

    const keys = [
      folderKey(card),
      folderKey({
        ...card,
        draftId: DraftIdSchema.make('other'),
      }),
    ];

    assert.deepStrictEqual(keys, ['draft-group', 'other-group']);
  });
});
