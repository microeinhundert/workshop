import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Predicate } from 'effect';

import { readHarnessKitReference } from '#src/shared/lib/harness-kit-sources.ts';

layer(NodeServices.layer)('readHarnessKitReference', (it) => {
  it.effect("fails with what builds harness-kit's reference when its bundle has none", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const dist = yield* fileSystem.makeTempDirectoryScoped();
      const failure = yield* Effect.flip(readHarnessKitReference(dist));

      assert.strictEqual(failure._tag, 'HarnessKitReferenceMissing');
      assert.isTrue(Predicate.isTagged(failure.cause, 'NotFound'));
      assert.include(failure.message, "reference.json is missing: harness-kit's build writes it, so build the kit first (npm run build --prefix projects/harness-kit/packages/harness-kit; the root prepare script builds it on npm ci).");
    });
  });

  it.effect("fails with what builds harness-kit's reference when an older build wrote it in another shape", () => {
    return Effect.gen(function* () {
      const dist = yield* temporaryDirectory({
        'reference.json': {
          policies: [],
        },
      });

      const failure = yield* Effect.flip(readHarnessKitReference(dist));

      assert.strictEqual(failure._tag, 'HarnessKitReferenceStale');
      assert.include(failure.message, `${dist}/reference.json is not the reference these docs read`);
      assert.include(failure.message, 'Missing key');
      assert.include(failure.message, 'npm run build --prefix projects/harness-kit/packages/harness-kit');
    });
  });
});
