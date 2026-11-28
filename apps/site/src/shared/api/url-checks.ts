import { Array, pipe, String } from 'effect';

/**
 * Whether a URL embeds a username or password, which outbound URLs must never carry.
 */
export const hasCredentials = (url: URL) => {
  return String.isNonEmpty(url.username) || String.isNonEmpty(url.password);
};

/**
 * Whether a hostname ends with one of the given domain suffixes.
 */
export const hasHostSuffix = (hostname: string, suffixes: readonly string[]) => {
  return Array.some(suffixes, (suffix) => {
    return pipe(hostname, String.endsWith(suffix));
  });
};
