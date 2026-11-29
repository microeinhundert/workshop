import { Result } from 'effect';

import { signInServer } from '#src/features/sign-in/lib/sign-in-server.ts';

/**
 * A development server on plain HTTP, the server every local sign-in suite answers as.
 */
export const HTTP = Result.getOrThrow(signInServer(false));

/**
 * Headers of every answer the development server gives itself.
 */
export const NO_STORE = {
  'cache-control': 'private, no-store',
};
