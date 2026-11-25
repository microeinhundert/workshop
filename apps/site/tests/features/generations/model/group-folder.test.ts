import { assert, describe, it } from '@effect/vitest';

import { folderSummary, isFolderGenerating } from '#src/features/generations/model/group-folder.ts';
import { groupCard } from '#tests/helpers/listing-cards.ts';

describe('Group folder', () => {
  it('gives the day a finished group was made', () => {
    const card = groupCard('group');

    assert.isFalse(isFolderGenerating(card));
    assert.strictEqual(folderSummary(card), 'Nov 18, 2026');
  });

  it('counts the ready images of a group still generating', () => {
    const card = groupCard('group', 1);

    assert.isTrue(isFolderGenerating(card));
    assert.strictEqual(folderSummary(card), '1 of 4 ready');
  });
});
