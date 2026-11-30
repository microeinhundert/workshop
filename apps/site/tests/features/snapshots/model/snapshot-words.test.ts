import { assert, describe, it } from '@effect/vitest';

import { sceneLabel, wordConstraintsOf, wordRelaxationsOf } from '#src/features/snapshots/model/snapshot-words.ts';
import { DEFAULT_SNAPSHOT_QUERY, type SnapshotQuery } from '#src/shared/model/snapshot-query.ts';

describe('Snapshot words', () => {
  it('reads a scene as its chip does', () => {
    assert.strictEqual(sceneLabel('holiday-travel'), 'Holiday and travel');
  });

  it('names the scene and the free text a search holds', () => {
    const constraints = wordConstraintsOf({
      ...DEFAULT_SNAPSHOT_QUERY,
      scene: 'gastronomy',
      text: 'Sommer',
    });

    assert.deepStrictEqual(constraints, ['Scene: Gastronomy', 'Search words: Sommer']);
  });

  it('names no words for a search without any', () => {
    assert.deepStrictEqual(wordConstraintsOf(DEFAULT_SNAPSHOT_QUERY), []);
  });

  it('offers to drop the scene and the free text, each leaving the other', () => {
    const query: SnapshotQuery = {
      ...DEFAULT_SNAPSHOT_QUERY,
      scene: 'events',
      text: 'Sommer',
    };

    assert.deepStrictEqual(wordRelaxationsOf(query), [
      {
        label: 'Drop the scene “Events”',
        relaxed: {
          ...DEFAULT_SNAPSHOT_QUERY,
          text: 'Sommer',
        },
      },
      {
        label: 'Drop the search words “Sommer”',
        relaxed: {
          ...DEFAULT_SNAPSHOT_QUERY,
          scene: 'events',
        },
      },
    ]);
  });
});
