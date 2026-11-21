import { HashSet } from 'effect';

/**
 * Path that signs the local account in and redirects back.
 */
export const SIGN_IN_PATH = '/signin-with-chatgpt';

/**
 * Path that signs the local account out and redirects back.
 */
export const SIGN_OUT_PATH = '/signout-with-chatgpt';

/**
 * Path of ChatGPT's sign-in callback, which only the Sites platform answers.
 */
export const CALLBACK_PATH = '/callback';

/**
 * Every path the Sites platform reserves for sign-in.
 */
const AUTH_PATHS = HashSet.make(SIGN_IN_PATH, SIGN_OUT_PATH, CALLBACK_PATH);

/**
 * Whether a path is reserved for sign-in, so that the application never serves it and no redirect returns to it.
 */
export const isAuthPath = (path: string) => {
  return HashSet.has(AUTH_PATHS, path);
};
