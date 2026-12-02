import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Effect, Schema } from 'effect';

import { SceneProvenanceSchema } from '#src/shared/model/scene-provenance.ts';
import { generationPath } from '#tests/helpers/addresses.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Where the scene of the generation under test came from: a share-alike Commons photograph.
 */
const PROVENANCE: typeof SceneProvenanceSchema.Type = {
  attribution: 'Zoë Example / Wikimedia Commons',
  checkedOn: '2026-11-28',
  licence: {
    kind: 'cc-by-sa',
    name: 'CC BY-SA 4.0',
  },
  provider: 'commons',
  shareAlike: true,
  snapshotId: SnapshotIdSchema.make('commons:1'),
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Photo_1.jpg',
  variant: 'original',
};

/**
 * The provenance as the JSON text a record stores it as.
 */
const encodeProvenance = Schema.encodeEffect(Schema.fromJsonString(SceneProvenanceSchema));

describe('The credit of a downloaded result', () => {
  it.effect('carries the scene’s credit and share-alike warning as response headers of the original download', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const provenance = yield* encodeProvenance(PROVENANCE);
      yield* fixture.database.sql`UPDATE generations SET body = json_set(body, '$.input.scene.provenance', json(${provenance})) WHERE kind = 'generation'`;

      const response = yield* fixture.get(generationPath('download', ref));

      assert.deepStrictEqual(
        [response.status, response.headers.get('x-scene-attribution'), response.headers.get('x-scene-source'), decodeURIComponent(response.headers.get('x-scene-warning') ?? '')],
        [
          200,
          'Zo%C3%AB%20Example%20%2F%20Wikimedia%20Commons',
          'https%3A%2F%2Fcommons.wikimedia.org%2Fwiki%2FFile%3APhoto_1.jpg',
          'This scene is under a share-alike licence, so the composite carries share-alike obligations: share it under the same licence and credit the scene as above.',
        ],
      );
    });
  });

  it.effect('carries no credit header when the scene came from no snapshot', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;

      const response = yield* fixture.get(generationPath('download', ref));

      assert.isNull(response.headers.get('x-scene-attribution'));
    });
  });
});
