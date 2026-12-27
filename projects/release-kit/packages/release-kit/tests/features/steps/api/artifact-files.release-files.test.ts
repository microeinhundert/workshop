import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';

import { writeArtifact } from '#src/features/steps/api/artifact-files.ts';
import type { FileArtifact } from '#src/features/steps/model/artifact.ts';
import { RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { handedOverFiles } from '#tests/helpers/files-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * A release file of `@acme/widgets` 1.3.0 under a name, as the build job made it of a file.
 */
const releaseFile = (name: string, file: string): FileArtifact => {
  return {
    commit: RELEASED_COMMIT,
    file: {
      file,
      name,
    },
    kind: 'files',
    version: '1.3.0',
    workspace: '@acme/widgets',
  };
};

layer(SCENARIO_SERVICES)('Artifact files of release files', (it) => {
  it.effect('hand over each release file under its own name, whatever file it was made of', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'dist/one/schema.json': 'one',
        'dist/two/schema.json': 'two',
      });

      const out = yield* temporaryDirectory({});

      yield* writeArtifact(out, releaseFile('one.json', path.join(folder, 'dist/one/schema.json')));
      yield* writeArtifact(out, releaseFile('two.json', path.join(folder, 'dist/two/schema.json')));

      const files = yield* handedOverFiles(out);

      assert.deepStrictEqual(files, {
        'one.json': 'one',
        'two.json': 'two',
      });
    });
  });

  it.effect('hand over a release file called `artifact.json` beside the `artifact.json` that describes it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'artifact.json': '{"widgets":true}',
      });

      const out = yield* temporaryDirectory({});

      yield* writeArtifact(out, releaseFile('artifact.json', path.join(folder, 'artifact.json')));

      const files = yield* handedOverFiles(out);

      assert.deepStrictEqual(files, {
        'artifact.json': '{"widgets":true}',
      });
    });
  });
});
