import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';

import { classifySource, dependencyViolation, workspaceRole } from '#src/shared/lib/dependency-violation.ts';
import { LAYERED_ARCHITECTURE } from '#tests/helpers/layered-architecture.ts';

describe('Dependency violations', () => {
  it.each([
    {
      source: 'src/features/drafts/lib/save-draft.ts',
      specifier: '#src/features/drafts/model/draft.ts',
    },
    {
      source: 'src/features/drafts/lib/save-draft.ts',
      specifier: '#src/shared/model/identifier.ts',
    },
    {
      source: 'src/features/drafts/lib/save-draft.ts',
      specifier: 'effect',
    },
    {
      source: 'src/features/drafts/ui/draft-form.ts',
      specifier: '@effect/ui',
    },
    {
      source: 'src/features/drafts/model/draft.ts',
      specifier: '@microeinhundert/kernel/model/identifier.ts',
    },
    {
      source: 'src/shared/rpc/contract.ts',
      specifier: '#src/features/drafts/model/draft-view.ts',
    },
    {
      source: 'src/app/main.ts',
      specifier: '#src/features/drafts/api/r2-drafts.ts',
    },
    {
      source: 'src/app/main.ts',
      specifier: 'any-package',
    },
    {
      source: 'src/features/drafts/lib/save-draft.ts',
      specifier: './neighbour.ts',
    },
    {
      source: 'scripts/build.ts',
      specifier: '#src/app/main.ts',
    },
  ])('lets $source import $specifier', ({ source, specifier }) => {
    const violation = dependencyViolation(LAYERED_ARCHITECTURE, source, specifier);

    assertNone(violation);
  });

  it.each([
    {
      reason: 'src/app/main.ts belongs to a higher layer (src/app).',
      source: 'src/features/drafts/model/draft.ts',
      specifier: '#src/app/main.ts',
    },
    {
      reason: 'domain code may not depend on application code (src/features/drafts/lib/save-draft.ts).',
      source: 'src/features/drafts/model/draft.ts',
      specifier: '#src/features/drafts/lib/save-draft.ts',
    },
    {
      reason: 'domain code may not import @effect/ui.',
      source: 'src/features/drafts/model/draft.ts',
      specifier: '@effect/ui',
    },
    {
      reason: 'outbound code may not depend on presentation code (src/shared/ui/button.ts).',
      source: 'src/features/drafts/api/r2-drafts.ts',
      specifier: '#src/shared/ui/button.ts',
    },
    {
      reason: 'domain code may not import @microeinhundert/kernel/api/bucket.ts.',
      source: 'src/features/drafts/model/draft.ts',
      specifier: '@microeinhundert/kernel/api/bucket.ts',
    },
    {
      reason: '#src/features/drafts/styles.css is outside the source architecture.',
      source: 'src/features/drafts/lib/save-draft.ts',
      specifier: '#src/features/drafts/styles.css',
    },
  ])('explains why $source may not import $specifier', ({ reason, source, specifier }) => {
    const violation = dependencyViolation(LAYERED_ARCHITECTURE, source, specifier);

    assertSome(violation, reason);
  });

  it.each([
    {
      expected: {
        layer: 0,
        role: 'contract',
      },
      path: 'src/shared/rpc/contract.ts',
    },
    {
      expected: {
        layer: 1,
        role: 'presentation',
      },
      path: 'src/features/drafts/ui/draft-form.ts',
    },
    {
      expected: {
        layer: 2,
        role: 'composition',
      },
      path: 'src/app/main.ts',
    },
  ])('classifies $path', ({ expected, path }) => {
    const source = classifySource(LAYERED_ARCHITECTURE, path);

    assertSome(source, expected);
  });

  it('gives a workspace package module the role the architecture declares for it', () => {
    const role = workspaceRole(LAYERED_ARCHITECTURE, '@microeinhundert/kernel/model/identifier.ts');

    assertSome(role, 'domain');
  });

  it.each([
    {
      specifier: '@microeinhundert/kernel/api/bucket.ts',
    },
    {
      specifier: 'effect',
    },
  ])('gives $specifier no workspace role', ({ specifier }) => {
    const role = workspaceRole(LAYERED_ARCHITECTURE, specifier);

    assertNone(role);
  });

  it.each([
    {
      path: 'src/features/drafts/styles.css',
    },
    {
      path: 'src/unknown/model/draft.ts',
    },
    {
      path: 'tests/features/drafts/model/draft.test.ts',
    },
  ])('leaves $path outside the architecture', ({ path }) => {
    const source = classifySource(LAYERED_ARCHITECTURE, path);

    assertNone(source);
  });
});
