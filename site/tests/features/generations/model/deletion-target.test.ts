import { describe, expect, it } from 'vite-plus/test';

import { generationDeletion, groupDeletion, leavesPage } from '@/features/generations/model/deletion-target';
import { IdentifierSchema } from '@/shared/model/identity';

describe('Deletion targets', () => {
  it.each([
    { leaves: false, page: 'gallery', target: groupDeletion({ count: 2, draft_id: IdentifierSchema.make('draft'), request_id: IdentifierSchema.make('group') }) },
    { leaves: true, page: 'group', target: groupDeletion({ count: 2, draft_id: IdentifierSchema.make('draft'), request_id: IdentifierSchema.make('group') }) },
    { leaves: false, page: 'group', target: generationDeletion({ draft_id: IdentifierSchema.make('draft'), request_id: IdentifierSchema.make('job') }) },
  ] as const)('leaves the $page page after deleting a $target._tag: $leaves', ({ leaves, page, target }) => {
    expect(leavesPage(target, page)).toBe(leaves);
  });
});
