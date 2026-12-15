import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { entriesBelow, entryAt, fileAt, hasEntry, isUnpackagedName, textAt } from '#src/features/plugin/model/plugin-snapshot.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

describe('PluginSnapshot', () => {
  it('names the metadata and tooling that no package carries', () => {
    assert.isTrue(isUnpackagedName('._notes'));
    assert.isTrue(isUnpackagedName('.DS_Store'));
    assert.isTrue(isUnpackagedName('__MACOSX'));
    assert.isTrue(isUnpackagedName('node_modules'));
    assert.isFalse(isUnpackagedName('skills'));
  });

  it.effect('finds entries, files, text and folders by path', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf(
        {
          'a/b.md': 'hello',
          'bad.txt': new Uint8Array([0xff, 0xfe]),
        },
        [{ path: 'link', type: 'symlink' }],
      );

      const linkType = Option.map(entryAt(snapshot, 'link'), (entry) => {
        return entry.type;
      });

      const below = Array.map(entriesBelow(snapshot, 'a'), (entry) => {
        return entry.path;
      });

      assert.isTrue(hasEntry(snapshot, 'a'));
      assert.isFalse(hasEntry(snapshot, 'missing'));
      assert.deepStrictEqual(linkType, Option.some('symlink'));
      assert.isTrue(Option.isSome(fileAt(snapshot, 'a/b.md')));
      assert.isTrue(Option.isNone(fileAt(snapshot, 'a')));
      assert.isTrue(Option.isNone(fileAt(snapshot, 'missing')));
      assert.deepStrictEqual(textAt(snapshot, 'a/b.md'), Option.some('hello'));
      assert.deepStrictEqual(textAt(snapshot, 'bad.txt'), Option.none());
      assert.deepStrictEqual(textAt(snapshot, 'missing'), Option.none());
      assert.deepStrictEqual(below, ['a/b.md']);
    });
  });
});
