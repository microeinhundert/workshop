import { assert, describe, it } from '@effect/vitest';

import { scenePresetOf, SceneSchema, sceneSynonyms } from '#src/shared/model/scene.ts';

describe('Scene presets', () => {
  it('names the gastronomy synonyms in German and English', () => {
    const synonyms = sceneSynonyms('gastronomy');

    assert.includeMembers([...synonyms], ['Biergarten', 'Straßencafé', 'café terrace']);
  });

  it('lists the German synonyms before the English ones', () => {
    const synonyms = sceneSynonyms('domestic');

    assert.deepStrictEqual(synonyms, [...scenePresetOf('domestic').german, ...scenePresetOf('domestic').english]);
  });

  it.each(SceneSchema.literals)('gives %s German and English synonyms', (scene) => {
    const { english, german } = scenePresetOf(scene);

    assert.deepStrictEqual([german.length > 0, english.length > 0], [true, true]);
  });
});
