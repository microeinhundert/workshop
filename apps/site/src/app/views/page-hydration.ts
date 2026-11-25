import { Effect } from 'effect';

import type { LinkedView } from '#src/app/views/linked-view.ts';
import { LINKED_VIEWS } from '#src/app/views/linked-views.ts';
import { view } from '#src/app/views/view.ts';
import type { PageQuery } from '#src/shared/rpc/client/page-query.ts';
import { favoritesQuery, groupsQuery, groupStatusQuery, imagesQuery, resultInfoQuery } from '#src/shared/rpc/client/studio-queries.ts';

/**
 * Seeds a page query for the viewer: runs the linked view its RPC answers with for the payload, and dehydrates the
 * view under the query's key, so the page starts from exactly the answer its RPC would give.
 */
const seeding = <Payload, Success, Value, View extends Success>(query: PageQuery<Payload, Success>, linked: LinkedView<Payload, Value, View>) => {
  return Effect.fnUntraced(function* (payload: Payload) {
    const loaded = yield* view(linked, payload);

    return query.seed(payload, loaded);
  });
};

/**
 * The hydration of each seeded page, by page: what its client entry's `hydration` prop carries for its payload.
 */
export const PAGE_HYDRATION = {
  favorites: seeding(favoritesQuery, LINKED_VIEWS.listFavorites),
  group: seeding(groupStatusQuery, LINKED_VIEWS.groupStatus),
  groups: seeding(groupsQuery, LINKED_VIEWS.listGroups),
  images: seeding(imagesQuery, LINKED_VIEWS.listImages),
  result: seeding(resultInfoQuery, LINKED_VIEWS.resultInfo),
};
