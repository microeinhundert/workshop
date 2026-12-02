import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';

import { mirroredSources } from '#src/shared/lib/mirrored-sources.ts';

describe('the mirrored source of a test file', () => {
  it.each([
    {
      sources: ['src/shared/model/identifiers.ts'],
      testFile: 'tests/shared/model/identifiers.test.ts',
    },
    {
      sources: ['src/app/http/studio-router.ts'],
      testFile: 'tests/app/http/studio-router.routing.test.ts',
    },
    {
      sources: ['src/features/results/ui/result-details/result-details.ts'],
      testFile: 'tests/features/results/ui/result-details/result-details.scene.test.ts',
    },
    {
      sources: ['tooling/lint/rules/no-mutation.ts'],
      testFile: 'tests/tooling/lint/rules/no-mutation.test.ts',
    },
    {
      sources: ['tooling/architecture.ts'],
      testFile: 'tests/tooling/architecture.test.ts',
    },
    {
      sources: ['scripts/database/operator-endpoints.ts'],
      testFile: 'tests/scripts/database/operator-endpoints.test.ts',
    },
    {
      sources: ['tests/helpers/chat-image-source.ts'],
      testFile: 'tests/helpers/chat-image-source.test.ts',
    },
  ])('maps $testFile to the module it tests', ({ sources, testFile }) => {
    const mirrored = mirroredSources(testFile);

    assertSome(mirrored, sources);
  });

  it.each([
    {
      file: 'tests/helpers/studio-fixture.ts',
    },
    {
      file: 'tests/app/http/routing.spec.ts',
    },
    {
      file: 'src/app/worker.test.ts',
    },
    {
      file: 'tests/files/topbar-height.test.ts',
    },
    {
      file: 'tests/files/css/topbar-height.test.ts',
    },
  ])('ignores $file, which is not a test file or tests a file that is no module', ({ file }) => {
    const mirrored = mirroredSources(file);

    assertNone(mirrored);
  });
});
