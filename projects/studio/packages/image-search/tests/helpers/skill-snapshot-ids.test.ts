import { assert, describe, it } from '@effect/vitest';

import { claimsOf } from '#tests/helpers/skill-snapshot-ids.ts';

/**
 * A skill reference whose section on snapshot IDs is followed by another section with rows of the same kinds.
 */
const TWO_SECTIONS = [
  '# Scenes',
  '',
  '| Provider | Where | Example |',
  '| Commons | before | `commons:0` |',
  '',
  '## Snapshot IDs',
  '',
  '| Provider | Where | Example |',
  '| --- | --- | --- |',
  '| Commons | file page | `commons:1` |',
  '',
  '| Message | Reading |',
  '| --- | --- |',
  '| use commons:1 | Scene `commons:1` |',
  '| `photo 1` | No snapshot ID: ask which |',
  '',
  '## Which scene?',
  '',
  '| Flickr | photo page | `flickr:2` |',
  '| use flickr:2 | Scene `flickr:2` |',
  '| `later` | No snapshot ID |',
].join('\n');

describe('Skill snapshot ID claims', () => {
  it('reads the rows of the section on snapshot IDs up to the next heading of its level', () => {
    const claims = claimsOf(TWO_SECTIONS);

    assert.deepStrictEqual(claims, {
      examples: ['commons:1'],
      nonIds: ['photo 1'],
      read: ['commons:1'],
    });
  });

  it('reads to the end of a document whose last section is the one on snapshot IDs', () => {
    const claims = claimsOf('## Snapshot IDs\n\n| Openverse | page | `openverse:3` |');

    assert.deepStrictEqual(claims, {
      examples: ['openverse:3'],
      nonIds: [],
      read: [],
    });
  });
});
