import { assert, describe, it } from '@effect/vitest';

import { folderSummary, isFolderGenerating } from '#src/features/generations/model/group-folder.ts';
import { groupCard } from '#tests/helpers/gallery-cards.ts';

describe('Group folder', () => {
  it('counts the images of a finished group', () => {
    const card = groupCard('group');

    assert.isFalse(isFolderGenerating(card));
    assert.strictEqual(folderSummary(card), '4 images');
  });

  it('counts the ready images of a group still generating', () => {
    const card = groupCard('group', 1);

    assert.isTrue(isFolderGenerating(card));
    assert.strictEqual(folderSummary(card), '1 of 4 ready');
  });
});
