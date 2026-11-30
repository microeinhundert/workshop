import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { SCENE_PRESETS, SceneSchema, sceneSynonyms } from '#src/shared/model/scene.ts';

describe('Scene presets', () => {
  it('has one preset for every scene', () => {
    const scenes = Array.map(SCENE_PRESETS, (preset) => {
      return preset.scene;
    });

    assert.deepStrictEqual(scenes, [...SceneSchema.literals]);
  });

  it('names the gastronomy synonyms in German and English', () => {
    const synonyms = sceneSynonyms('gastronomy');

    assert.includeMembers([...synonyms], ['Biergarten', 'Straßencafé', 'café terrace']);
  });

  it.each(SCENE_PRESETS)('gives $label German and English synonyms', (preset) => {
    assert.deepStrictEqual([Array.isReadonlyArrayNonEmpty(preset.german), Array.isReadonlyArrayNonEmpty(preset.english)], [true, true]);
  });
});
