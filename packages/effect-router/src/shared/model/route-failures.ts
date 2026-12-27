import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A route sends its visitor to another address instead of answering: a handler fails with it, and the browser goes
 * there as after React Router's own `redirect`.
 */
export class RouteRedirect extends Schema.TaggedError<
  RouteRedirect,
  {
    readonly brand: unique symbol;
  }
>()('RouteRedirect', {
  location: Schema.String,
}) {}

/**
 * A route has nothing at the address asked: the error boundary receives a 404.
 */
export class RouteNotFound extends Schema.TaggedError<
  RouteNotFound,
  {
    readonly brand: unique symbol;
  }
>()('RouteNotFound', {}) {}

/**
 * The params, the search or the form of a request are not what the route takes: the error boundary receives a 400 that
 * does not repeat the input. Its cause says why, for a handler that catches the failure. This package neither logs nor
 * reports that cause, since it may repeat what the visitor sent.
 */
export class RouteInputInvalid extends Schema.TaggedError<
  RouteInputInvalid,
  {
    readonly brand: unique symbol;
  }
>()('RouteInputInvalid', {
  cause: ServerOnlyCause,
  part: Schema.Literals(['form', 'params', 'search']),
}) {}

/**
 * The failures every handler may have without declaring them: React Router answers them itself.
 */
export type RouteControl = RouteInputInvalid | RouteNotFound | RouteRedirect;
