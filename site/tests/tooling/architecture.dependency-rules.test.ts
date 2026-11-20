import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Option } from 'effect';

import { classifySource, dependencyViolation } from '#tooling/architecture.ts';

describe('Architecture dependency rules', () => {
  it.each([
    { source: 'src/shared/rpc/studio-rpcs.ts', specifier: '@/features/generations/model/gallery-views' },
    { source: 'src/shared/rpc/studio-rpcs.ts', specifier: '@/shared/model/studio-failures' },
    { source: 'src/features/connections/ui/connection.tsx', specifier: '@/shared/rpc/studio-rpcs' },
    { source: 'src/app/rpc/rpc-handlers.ts', specifier: '@/shared/rpc/studio-rpcs' },
    { source: 'src/app/views/page-hydration.ts', specifier: '@/shared/rpc/studio-queries' },
    { source: 'src/app/views/view-links.ts', specifier: '@/shared/routes/studio-routes' },
  ])('lets $source import $specifier', ({ source, specifier }) => {
    const violation = dependencyViolation(source, specifier);

    assertNone(violation);
  });

  it.each([
    { source: 'src/shared/rpc/studio-rpcs.ts', specifier: '@/features/generations/lib/generation-service' },
    { source: 'src/shared/rpc/studio-rpcs.ts', specifier: '@/shared/routes/studio-routes' },
    { source: 'src/shared/rpc/studio-rpcs.ts', specifier: 'remix/component' },
    { source: 'src/shared/routes/studio-routes.ts', specifier: '@/features/generations/model/gallery-views' },
    { source: 'src/features/generations/model/gallery-views.ts', specifier: '@/shared/rpc/studio-rpcs' },
  ])('keeps $source from importing $specifier', ({ source, specifier }) => {
    const violation = dependencyViolation(source, specifier);

    assert.isTrue(Option.isSome(violation));
  });

  it('classifies the RPC contract as a contract and the RPC server as inbound', () => {
    const contract = classifySource('src/shared/rpc/studio-rpcs.ts');
    const server = classifySource('src/app/rpc/rpc-server.ts');

    assertSome(contract, { layer: 0, role: 'contract' });
    assertSome(server, { layer: 5, role: 'inbound' });
  });
});
