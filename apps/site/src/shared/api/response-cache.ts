import { Context, type Effect, type Option } from 'effect';

/**
 * A cache of provider responses, keyed by the address of the request that fetched them. Neither operation fails: a
 * cache that cannot be reached answers as an empty one, so a request still reaches its provider.
 */
export interface ResponseCachePort {
  /**
   * The response kept for the key, none when there is none or it has expired.
   */
  readonly lookup: (key: string) => Effect.Effect<Option.Option<Response>>;
  /**
   * Keeps a response under the key for as long as its `Cache-Control: max-age` says.
   */
  readonly store: (key: string, response: Response) => Effect.Effect<void>;
}

/**
 * The cache the Snapshot Finder's provider requests go through, implemented by an adapter (`WorkersResponseCache`).
 */
export class ResponseCache extends Context.Service<ResponseCache, ResponseCachePort>()('@microeinhundert/studio-site/shared/api/response-cache/ResponseCache') {}
