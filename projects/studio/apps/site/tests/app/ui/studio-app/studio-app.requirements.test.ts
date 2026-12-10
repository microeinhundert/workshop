import type { Component, Router } from '@effect/ui';
import { describe, expectTypeOf, it } from '@effect/vitest';
import type { Clipboard } from '@microeinhundert/studio-ui/shared/ui/clipboard/clipboard.ts';
import type { DateTime } from 'effect';

import type { StudioApp } from '#src/app/ui/studio-app/studio-app.ts';
import type { ConnectionPage } from '#src/pages/connect/connection-page/connection-page.ts';
import type { GroupPage } from '#src/pages/groups/group-page/group-page.ts';
import type { GroupsPage } from '#src/pages/groups/groups-page/groups-page.ts';
import type { LibraryPage } from '#src/pages/library/library-page/library-page.ts';
import type { ResultPage } from '#src/pages/results/result-page/result-page.ts';
import type { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';

/**
 * What the pages that show the image viewer need on top of the RPC client: the navigation that downloads an image.
 */
type ViewsImages = Router.Load | StudioRpcClient;

/**
 * What the pages that patch the URL's search and show the image viewer need on top of the RPC client.
 */
type PatchesSearch = Router.PatchSearch | ViewsImages;

/**
 * A page or the root whose requirement widens to `unknown` (a headless view placed wrongly, say) fails its own line
 * here, instead of surfacing as "missing service `unknown`" in `pages-controller.ts`, `hydrate-entry.ts` and the app
 * tests.
 */
describe('Studio app requirements', () => {
  it('leaves each page with the services the entry provides, and the root with the routing services too', () => {
    expectTypeOf<Component.Requirements<typeof ConnectionPage>>().toEqualTypeOf<StudioRpcClient>();
    expectTypeOf<Component.Requirements<typeof GroupPage>>().toEqualTypeOf<DateTime.CurrentTimeZone | PatchesSearch>();
    expectTypeOf<Component.Requirements<typeof GroupsPage>>().toEqualTypeOf<DateTime.CurrentTimeZone | StudioRpcClient>();
    expectTypeOf<Component.Requirements<typeof LibraryPage>>().toEqualTypeOf<DateTime.CurrentTimeZone | PatchesSearch>();
    expectTypeOf<Component.Requirements<typeof ResultPage>>().toEqualTypeOf<DateTime.CurrentTimeZone | ViewsImages>();
    expectTypeOf<Component.Requirements<typeof StudioApp>>().toEqualTypeOf<Clipboard | DateTime.CurrentTimeZone | Router.Load | Router.PatchSearch | Router.Push | Router.Router | StudioRpcClient>();
  });
});
