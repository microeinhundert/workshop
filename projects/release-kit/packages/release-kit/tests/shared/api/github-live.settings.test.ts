import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Array, Effect, Option, pipe, String } from 'effect';

import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedHttp, refusal, REPOSITORY_URL, withGitHub } from '#tests/helpers/scripted-github.ts';
import { noContent, sentAddresses } from '#tests/helpers/scripted-settings.ts';

/**
 * A GitHub that answers the read of its Pages site with the given build type.
 */
const pagesAnswer = (buildType: null | string) => {
  return respondWith(() => {
    return jsonResponse(200, {
      build_type: buildType,
      html_url: 'https://acme.github.io/widgets/',
    });
  });
};

layer(NodeServices.layer)('GitHub over REST: settings', (it) => {
  it.effect('reads immutable releases as on where GitHub says enabled, off where it answers 404, and turns them on', () => {
    return Effect.gen(function* () {
      const enabled = respondWith(() => {
        return jsonResponse(200, {
          enabled: true,
          enforced_by_owner: false,
        });
      });

      const on = yield* withGitHub((gitHub) => {
        return gitHub.immutableReleases;
      }).pipe(overScriptedHttp(enabled));

      const off = yield* withGitHub((gitHub) => {
        return gitHub.immutableReleases;
      }).pipe(overScriptedHttp(refusal(404, 'Not Found')));

      const turned = noContent();

      yield* withGitHub((gitHub) => {
        return gitHub.enableImmutableReleases;
      }).pipe(overScriptedHttp(turned));

      assert.isTrue(on);
      assert.isFalse(off);
      assert.deepStrictEqual(sentAddresses(enabled), [`GET ${REPOSITORY_URL}/immutable-releases`]);
      assert.deepStrictEqual(sentAddresses(turned), [`PUT ${REPOSITORY_URL}/immutable-releases`]);
    });
  });

  it.effect('reads how GitHub Pages builds the site: by GitHub Actions, from a branch (also where GitHub names no build type), none where it answers 404', () => {
    return Effect.gen(function* () {
      const actions = pagesAnswer('workflow');

      const sources = yield* Effect.forEach(
        [actions, pagesAnswer('legacy'), pagesAnswer(null), refusal(404, 'Not Found')],
        (fetch) => {
          return withGitHub((gitHub) => {
            return gitHub.pagesSource;
          }).pipe(overScriptedHttp(fetch));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(sources, [Option.some('workflow'), Option.some('legacy'), Option.some('legacy'), Option.none()]);
      assert.deepStrictEqual(sentAddresses(actions), [`GET ${REPOSITORY_URL}/pages`]);
    });
  });

  it.effect.each([
    {
      expected: ['NPM_TOKEN', 'SHARED'],
      owner: 'Organization',
      reads: [`GET ${REPOSITORY_URL}`, `GET ${REPOSITORY_URL}/actions/secrets`, `GET ${REPOSITORY_URL}/actions/organization-secrets`],
      title: 'names the secrets of an organization’s repository and its organization’s shared with it, once each',
    },
    {
      expected: ['NPM_TOKEN'],
      owner: 'User',
      reads: [`GET ${REPOSITORY_URL}`, `GET ${REPOSITORY_URL}/actions/secrets`],
      title: 'names the secrets of a person’s repository without asking for an organization’s it has none of',
    },
  ])('$title', ({ expected, owner, reads }) => {
    return Effect.gen(function* () {
      const fetch = respondWith((url) => {
        if (url === REPOSITORY_URL) {
          return jsonResponse(200, {
            owner: {
              type: owner,
            },
          });
        }

        const names = pipe(url, String.includes('/organization-secrets')) ? ['NPM_TOKEN', 'SHARED'] : ['NPM_TOKEN'];

        return jsonResponse(200, {
          secrets: Array.map(names, (name) => {
            return {
              name,
            };
          }),
          total_count: names.length,
        });
      });

      const secrets = yield* withGitHub((gitHub) => {
        return gitHub.secretNames;
      }).pipe(overScriptedHttp(fetch));

      assert.deepStrictEqual(secrets, expected);
      assert.deepStrictEqual(sentAddresses(fetch), reads);
    });
  });

  it.effect('reads the repository’s visibility and the token’s person', () => {
    return Effect.gen(function* () {
      const fetch = respondWith((url) => {
        if (pipe(url, String.endsWith('/user'))) {
          return jsonResponse(200, {
            id: 41,
            login: 'octocat',
          });
        }

        return jsonResponse(200, {
          default_branch: 'main',
          visibility: 'public',
        });
      });

      const read = yield* withGitHub((gitHub) => {
        return Effect.all([gitHub.visibility, gitHub.viewer], {
          concurrency: 1,
        });
      }).pipe(overScriptedHttp(fetch));

      assert.deepStrictEqual(read, [
        'public',
        {
          id: 41,
          type: 'User',
        },
      ]);
      assert.deepStrictEqual(sentAddresses(fetch), [`GET ${REPOSITORY_URL}`, 'GET https://api.github.com/user']);
    });
  });

  it.effect('lists the ref policies an environment holds', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(200, {
          branch_policies: [
            {
              id: 4,
              name: 'main',
            },
          ],
          total_count: 1,
        });
      });

      const refs = yield* withGitHub((gitHub) => {
        return gitHub.refPolicies('widgets/prod');
      }).pipe(overScriptedHttp(fetch));

      assert.deepStrictEqual(refs, [
        {
          id: 4,
          name: 'main',
          type: 'branch',
        },
      ]);
      assert.deepStrictEqual(sentAddresses(fetch), [`GET ${REPOSITORY_URL}/environments/widgets%2Fprod/deployment-branch-policies`]);
    });
  });

  it.effect('names the admin permission a refused write needs', () => {
    return Effect.gen(function* () {
      const failure = yield* withGitHub((gitHub) => {
        return gitHub.enableImmutableReleases;
      }).pipe(overScriptedHttp(refusal(403, 'Must have admin rights to Repository.')), Effect.flip);

      assert.strictEqual(failure.message, 'GitHub answered 403: Must have admin rights to Repository., turning on immutable releases.');
      assert.include(failure.fix, '`administration: write`');
    });
  });
});
