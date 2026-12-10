import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { classifySource, dependencyViolation } from '@microeinhundert/architecture-lint/dependency-violation';
import { Option } from 'effect';

import { SITE_ARCHITECTURE } from '#tooling/architecture.ts';

describe('Architecture dependency rules', () => {
  it.each([
    {
      source: 'src/shared/model/rpc/studio-rpcs.ts',
      specifier: '#src/features/generations/model/listing-views.ts',
    },
    {
      source: 'src/shared/model/rpc/studio-rpcs.ts',
      specifier: '#src/shared/model/studio-failures.ts',
    },
    {
      source: 'src/pages/connect/connection-page/connection-page.ts',
      specifier: '#src/shared/model/rpc/studio-rpcs.ts',
    },
    {
      source: 'src/app/rpc/rpc-handlers.ts',
      specifier: '#src/shared/model/rpc/studio-rpcs.ts',
    },
    {
      source: 'src/features/connections/client/connection-queries.ts',
      specifier: '#src/shared/client/rpc/studio-rpc-client.ts',
    },
    {
      source: 'src/shared/client/rpc/studio-rpc-client.ts',
      specifier: '#src/shared/model/rpc/studio-rpcs.ts',
    },
    {
      source: 'src/shared/client/rpc/studio-rpc-client.ts',
      specifier: '#src/shared/model/routes/server-route.ts',
    },
    {
      source: 'src/app/views/view-links.ts',
      specifier: '#src/shared/model/routes/file-route.ts',
    },
    {
      source: 'src/pages/groups/group-page/group-page.ts',
      specifier: '#src/features/results/ui/group-hero/group-hero.ts',
    },
    {
      source: 'src/pages/groups/group-page/group-page-queries.ts',
      specifier: '#src/features/generations/client/listing-queries.ts',
    },
    {
      source: 'src/app/ui/studio-app/studio-app.ts',
      specifier: '#src/pages/groups/group-page/group-page.ts',
    },
    {
      source: 'src/pages/results/result-page/result-page-content.ts',
      specifier: '#src/shared/model/routes/studio-route.ts',
    },
    {
      source: 'src/app/ui/studio-dock/studio-dock.ts',
      specifier: '#src/shared/model/routes/studio-route.ts',
    },
    {
      source: 'src/features/results/ui/library-viewer/library-viewer.ts',
      specifier: '#src/shared/model/routes/studio-route.ts',
    },
    {
      source: 'src/shared/model/routes/studio-route.ts',
      specifier: '#src/shared/model/library-query.ts',
    },
  ])('lets $source import $specifier', ({ source, specifier }) => {
    const violation = dependencyViolation(SITE_ARCHITECTURE, source, specifier);

    assertNone(violation);
  });

  it.each([
    {
      source: 'src/shared/model/rpc/studio-rpcs.ts',
      specifier: '#src/features/generations/lib/generation-service.ts',
    },
    {
      source: 'src/shared/model/rpc/studio-rpcs.ts',
      specifier: '#src/shared/model/routes/server-route.ts',
    },
    {
      source: 'src/shared/model/rpc/studio-rpcs.ts',
      specifier: '@effect/ui',
    },
    {
      source: 'src/shared/model/rpc/studio-rpcs.ts',
      specifier: '#src/shared/client/rpc/studio-rpc-client.ts',
    },
    {
      source: 'src/features/generations/model/listing-views.ts',
      specifier: '#src/shared/api/r2-user-storage.ts',
    },
    {
      source: 'src/features/generations/model/listing-views.ts',
      specifier: '#src/shared/model/rpc/studio-rpcs.ts',
    },
    {
      source: 'src/features/results/ui/group-hero/group-hero.ts',
      specifier: '#src/pages/groups/group-page/group-page.ts',
    },
    {
      source: 'src/shared/ui/page-header/page-header.ts',
      specifier: '#src/pages/library/library-page/library-page-messages.ts',
    },
    {
      source: 'src/shared/model/routes/studio-route.ts',
      specifier: '#src/pages/library/library-page/library-page.ts',
    },
  ])('keeps $source from importing $specifier', ({ source, specifier }) => {
    const violation = dependencyViolation(SITE_ARCHITECTURE, source, specifier);

    assert.isTrue(Option.isSome(violation));
  });

  it('classifies the RPC contract as a contract, the RPC client as presentation and the RPC server as inbound', () => {
    const contract = classifySource(SITE_ARCHITECTURE, 'src/shared/model/rpc/studio-rpcs.ts');
    const client = classifySource(SITE_ARCHITECTURE, 'src/shared/client/rpc/studio-rpc-client.ts');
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
      layer: 7,
      role: 'inbound',
    });
  });
});
