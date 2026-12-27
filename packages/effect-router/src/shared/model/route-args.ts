import type { RouterContextProvider } from 'react-router';

/**
 * What React Router hands a route's loader, action and middleware that a handler reads.
 */
export interface RouteArgs {
  readonly context: Pick<RouterContextProvider, 'get'>;
  /**
   * What the address holds in place of the pattern's names, such as `:id`.
   */
  readonly params: { readonly [Name in string]: string | undefined };
  readonly request: Request;
  /**
   * The address asked, without what React Router adds to it for its own requests.
   */
  readonly url: URL;
}
