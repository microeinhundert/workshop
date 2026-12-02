import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { localSignIn } from '#src/features/sign-in/lib/local-sign-in.ts';
import { type HeaderEdit, SIGN_IN_OUTCOME } from '#src/features/sign-in/model/sign-in-outcome.ts';
import { HTTP } from '#tests/helpers/sign-in-servers.ts';
import { siteRequest } from '#tests/helpers/site-requests.ts';

/**
 * Header edits that give a forwarded request the local account's identity.
 */
const LOCAL_IDENTITY_EDITS: readonly HeaderEdit[] = [
  ['oai-authenticated-user-id', Option.some('local_seedy')],
  ['oai-authenticated-user-email', Option.some('seedy@sites.test')],
  ['oai-authenticated-user-full-name', Option.some('Seedy')],
  ['oai-authenticated-user-full-name-encoding', Option.some('percent-encoded-utf-8')],
];

describe('Local sign-in', () => {
  it('forwards a signed-out request from this machine unchanged', () => {
    const outcome = localSignIn(siteRequest('/library'), HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Forward({
        edits: [],
      }),
    );
  });

  it('forwards a signed-in browser as the local account, without the sign-in cookie', () => {
    const request = siteRequest('/library', {
      headers: {
        cookie: 'theme=dark; __sites_local_auth=1',
      },
    });

    const outcome = localSignIn(request, HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Forward({
        edits: [['cookie', Option.some('theme=dark')], ...LOCAL_IDENTITY_EDITS],
      }),
    );
  });

  it('drops the Cookie header when the sign-in cookie was its only cookie', () => {
    const request = siteRequest('/library', {
      headers: {
        cookie: '__sites_local_auth=',
      },
    });

    const outcome = localSignIn(request, HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Forward({
        edits: [['cookie', Option.none()]],
      }),
    );
  });

  it('drops identity headers a client sends itself', () => {
    const request = siteRequest('/library', {
      headers: {
        'oai-authenticated-user-id': 'someone-else',
      },
    });

    const outcome = localSignIn(request, HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Forward({
        edits: [['oai-authenticated-user-id', Option.none()]],
      }),
    );
  });

  it('forwards a signed-in request from another machine without any identity', () => {
    const request = siteRequest('/library', {
      headers: {
        cookie: '__sites_local_auth=1',
        'oai-authenticated-user-id': 'someone-else',
      },
      remoteAddress: '192.168.1.20',
    });

    const outcome = localSignIn(request, HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Forward({
        edits: [['oai-authenticated-user-id', Option.none()]],
      }),
    );
  });
});
