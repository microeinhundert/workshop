import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { classifySource, dependencyViolation } from '@studio/architecture-lint/dependency-violation';
import { Option } from 'effect';

import { SITE_ARCHITECTURE } from '#tooling/architecture.ts';

describe('Architecture dependency rules', () => {
  it.each([
    {
      source: 'src/shared/rpc/contract/studio-rpcs.ts',
      specifier: '#src/features/generations/model/listing-views.ts',
    },
    {
      source: 'src/shared/rpc/contract/studio-rpcs.ts',
      specifier: '#src/shared/model/studio-failures.ts',
    },
    {
      source: 'src/features/connections/pages/connection-page/connection-page.ts',
      specifier: '#src/shared/rpc/contract/studio-rpcs.ts',
    },
    {
      source: 'src/app/rpc/rpc-handlers.ts',
      specifier: '#src/shared/rpc/contract/studio-rpcs.ts',
    },
    {
      source: 'src/features/connections/client/connection-queries.ts',
      specifier: '#src/shared/rpc/client/studio-rpc-client.ts',
    },
    {
      source: 'src/shared/rpc/client/studio-rpc-client.ts',
      specifier: '#src/shared/rpc/contract/studio-rpcs.ts',
    },
    {
      source: 'src/shared/rpc/client/studio-rpc-client.ts',
      specifier: '#src/shared/routes/studio-routes.ts',
    },
    {
      source: 'src/app/views/view-links.ts',
      specifier: '#src/shared/routes/studio-routes.ts',
    },
  ])('lets $source import $specifier', ({ source, specifier }) => {
    const violation = dependencyViolation(SITE_ARCHITECTURE, source, specifier);

    assertNone(violation);
  });

  it.each([
    {
      source: 'src/shared/rpc/contract/studio-rpcs.ts',
      specifier: '#src/features/generations/lib/generation-service.ts',
    },
    {
      source: 'src/shared/rpc/contract/studio-rpcs.ts',
      specifier: '#src/shared/routes/studio-routes.ts',
    },
    {
      source: 'src/shared/rpc/contract/studio-rpcs.ts',
      specifier: '@effect/ui',
    },
    {
      source: 'src/shared/rpc/contract/studio-rpcs.ts',
      specifier: '#src/shared/rpc/client/studio-rpc-client.ts',
    },
    {
      source: 'src/features/generations/model/listing-views.ts',
      specifier: '#src/shared/api/r2-user-storage.ts',
    },
    {
      source: 'src/features/generations/model/listing-views.ts',
      specifier: '#src/shared/rpc/contract/studio-rpcs.ts',
    },
  ])('keeps $source from importing $specifier', ({ source, specifier }) => {
    const violation = dependencyViolation(SITE_ARCHITECTURE, source, specifier);

    assert.isTrue(Option.isSome(violation));
  });

  it('classifies the RPC contract as a contract, the RPC client as presentation and the RPC server as inbound', () => {
    const contract = classifySource(SITE_ARCHITECTURE, 'src/shared/rpc/contract/studio-rpcs.ts');
    const client = classifySource(SITE_ARCHITECTURE, 'src/shared/rpc/client/studio-rpc-client.ts');
    const server = classifySource(SITE_ARCHITECTURE, 'src/app/rpc/rpc-server.ts');

    assertSome(contract, {
      layer: 0,
      role: 'contract',
    });
    assertSome(client, {
      layer: 0,
      role: 'presentation',
    });
    assertSome(server, {
      layer: 5,
      role: 'inbound',
    });
  });
});
