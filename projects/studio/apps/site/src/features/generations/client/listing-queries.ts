import { Query } from '@effect/ui';
import { Duration } from 'effect';

import { ListingPageSchema } from '#src/features/generations/model/listing-views.ts';
import { GENERATIONS_TAG, SAVED_GENERATION_TAGS } from '#src/shared/client/rpc/query-tags.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';
import { LibraryStartSchema } from '#src/shared/model/library-query.ts';
import { ListingStartSchema } from '#src/shared/model/listing-start.ts';

/**
 * One page of the favorites from the start its arguments name, narrowed to the prompts that hold the words of its
 * search. A listing page replaces the one before it, as the library's pagination links do, so the cursor is an argument
 * of an ordinary query, not an infinite one. Pages stay fresh until a command invalidates a tag they carry.
 */
export class ListFavorites extends Query.Service<ListFavorites>()('@microeinhundert/studio-site/features/generations/client/listing-queries/ListFavorites', {
  args: LibraryStartSchema,
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: ListingPageSchema,
  tags: SAVED_GENERATION_TAGS,
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (start) => {
        return studioRpcClient.ListFavorites(start);
      };
    }),
  );
}

/**
 * One page of every live image from the start its arguments name, narrowed to the prompts that hold the words of its
 * search.
 */
export class ListImages extends Query.Service<ListImages>()('@microeinhundert/studio-site/features/generations/client/listing-queries/ListImages', {
  args: LibraryStartSchema,
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: ListingPageSchema,
  tags: SAVED_GENERATION_TAGS,
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (start) => {
        return studioRpcClient.ListImages(start);
      };
    }),
  );
}

/**
 * One page of the groups from the start its arguments name. A group card shows no favorite mark, so only the
 * generations tag invalidates it.
 */
export class ListGroups extends Query.Service<ListGroups>()('@microeinhundert/studio-site/features/generations/client/listing-queries/ListGroups', {
  args: ListingStartSchema,
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: ListingPageSchema,
  tags: [GENERATIONS_TAG],
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (start) => {
        return studioRpcClient.ListGroups(start);
      };
    }),
  );
}
