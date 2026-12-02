import { Number } from 'effect';

/**
 * Whether an HTTP status is a redirect, which outbound requests never follow.
 */
export const isRedirectStatus = Number.between({
  maximum: 399,
  minimum: 300,
});

/**
 * Whether an HTTP status reports success.
 */
export const isSuccessfulStatus = Number.between({
  maximum: 299,
  minimum: 200,
});
