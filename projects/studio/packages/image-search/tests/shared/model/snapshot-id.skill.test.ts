import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Path, Schema } from 'effect';

import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { claimsOf } from '#tests/helpers/skill-snapshot-ids.ts';

/**
 * The plugin skill's reference on snapshot IDs, relative to the repository root.
 */
const SNAPSHOT_SCENES = ['projects', 'studio', 'apps', 'plugin', 'skills', 'flux-person-compose-studio', 'references', 'snapshot-scenes.md'];

/**
 * Whether a text is a snapshot id.
 */
const isSnapshotId = Schema.is(SnapshotIdSchema);

layer(NodeServices.layer)('Plugin skill snapshot IDs', (it) => {
  it.effect('gives only examples and readings that decode as snapshot IDs, and non-IDs that do not', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* workspaceRoot(import.meta.dirname);
      const markdown = yield* fileSystem.readFileString(path.join(root, ...SNAPSHOT_SCENES));
      const { examples, nonIds, read } = claimsOf(markdown);

      assert.lengthOf(examples, 3, 'the table gives one example per provider');
      assert.isTrue(Array.isReadonlyArrayNonEmpty(read), 'the skill reads no ID out of a message');
      assert.isTrue(Array.isReadonlyArrayNonEmpty(nonIds), 'the skill names no text that is no ID');

      Array.forEach([...examples, ...read], (id) => {
        assert.isTrue(isSnapshotId(id), `${id} is in the skill as an ID but SnapshotIdSchema rejects it`);
      });
      Array.forEach(nonIds, (text) => {
        assert.isFalse(isSnapshotId(text), `${text} is in the skill as no ID but SnapshotIdSchema accepts it`);
      });
    });
  });
});
