/**
 * Prefix of the request headers through which the Sites platform names the signed-in ChatGPT user.
 */
export const IDENTITY_HEADER_PREFIX = 'oai-authenticated-user-';

/**
 * Email of the account the development server signs in, which it announces on start.
 */
export const LOCAL_EMAIL = 'seedy@sites.test';

/**
 * The identity headers of the local account, as the Sites platform sends them for a signed-in user. The full name is
 * plain ASCII, so its percent-encoded form is the name itself.
 */
export const LOCAL_IDENTITY: readonly (readonly [name: string, value: string])[] = [
  ['oai-authenticated-user-id', 'local_seedy'],
  ['oai-authenticated-user-email', LOCAL_EMAIL],
  ['oai-authenticated-user-full-name', 'Seedy'],
  ['oai-authenticated-user-full-name-encoding', 'percent-encoded-utf-8'],
];
