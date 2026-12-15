import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path, Schema } from 'effect';

import { REQUIRED_CHECKS_FILE, RequiredChecksSchema } from '#src/features/merge-gate/model/required-checks.ts';

layer(NodeServices.layer)('The required checks file', (it) => {
  it.effect('lies at its path from the repository root and names at least one check', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = path.resolve(import.meta.dirname, '../../../../../..');
      const text = yield* fileSystem.readFileString(path.join(root, REQUIRED_CHECKS_FILE));
      const required = yield* Schema.decodeEffect(Schema.fromJsonString(RequiredChecksSchema))(text);

      assert.isAbove(required.names.length, 0);
    });
  });
});
