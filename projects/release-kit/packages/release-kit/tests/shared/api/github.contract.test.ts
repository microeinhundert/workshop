import { NodeServices } from '@effect/platform-node';
import { describe, layer } from '@effect/vitest';
import { Config, Effect, Function, Layer, Option, Struct } from 'effect';
import { HttpClientRequest } from 'effect/http';

import { GitHub } from '#src/shared/api/github.ts';
import type { Deployment, GitHubRelease } from '#src/shared/model/github-records.ts';
import { makeWorld, RELEASED_COMMIT, type WorldSettings } from '#tests/helpers/fake-world.ts';
import { gitHubAnswering, type ScriptedRepository } from '#tests/helpers/github-answering.ts';
import { type GitHubFacts, gitHubReadContract, REFUSED_SECRETS_CASE } from '#tests/helpers/github-read-contract.ts';
import { LIVE_PLATFORM, liveContractsRun } from '#tests/helpers/live-contracts.ts';
import { attachedAsset, halfUploadedAsset } from '#tests/helpers/release-assets.ts';
import { overScriptedHttp } from '#tests/helpers/scripted-github.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * The address GitHub Pages serves the fake's and the scripted repository at.
 */
const PAGES_URL = 'https://acme.github.io/widgets/';

/**
 * The contents of the draft release's whole asset.
 */
const TARBALL = 'the packed widgets';

/**
 * The draft release the fake and the scripted GitHub hold, with one asset whole and one whose upload broke off.
 */
const DRAFT: GitHubRelease = {
  assets: [
    Struct.assign(attachedAsset(7, 'acme-widgets-1.3.0.tgz'), {
      digest: Option.some('sha256:5e1f0c3a9d2b7e6f4a8c1d0b9e2f7a6c5d4b3a2918e7f6d5c4b3a29180f7e6d5'),
    }),
    Struct.assign(halfUploadedAsset(7, 'acme-widgets-1.3.0.sbom.json'), {
      id: 701,
      uploader: Option.none(),
    }),
  ],
  body: 'Widgets 1.3.0',
  draft: true,
  id: 7,
  name: '@acme/widgets@1.3.0',
  prerelease: false,
  tag: '@acme/widgets@1.3.0',
};

/**
 * The Deployment the fake and the scripted GitHub hold.
 */
const DEPLOYMENT: Deployment = {
  environment: 'widgets/stable',
  id: 11,
  payload: {
    handle: '@acme/widgets@1.3.0',
    run: '4242',
    target: '@acme/widgets',
    version: '1.3.0',
  },
  ref: '@acme/widgets@1.3.0',
  statuses: [
    {
      description: 'Approved',
      state: 'success',
    },
  ],
};

/**
 * The settings the fake and the scripted GitHub hold: one environment that accepts only its custom refs, with a team
 * and a person to review, a wait timer and a branch and a tag policy, beside one that accepts any ref.
 */
const SETTINGS: WorldSettings = {
  environments: [
    {
      name: 'widgets/prod',
      preventSelfReview: true,
      refMode: 'custom',
      refs: [
        {
          id: 3,
          name: 'main',
          type: 'branch',
        },
        {
          id: 4,
          name: '@acme/widgets@*',
          type: 'tag',
        },
      ],
      reviewers: [
        {
          id: 17,
          type: 'Team',
        },
        {
          id: 41,
          type: 'User',
        },
      ],
      waitTimer: 5,
    },
    {
      name: 'widgets/next',
      preventSelfReview: false,
      refMode: 'any',
      refs: [],
      reviewers: [],
      waitTimer: 0,
    },
  ],
  immutableReleases: true,
  pages: Option.some('workflow'),
  secrets: Option.some(['NPM_TOKEN']),
  viewer: 41,
  visibility: 'public',
};

/**
 * What the fake and the scripted GitHub hold, so both answer every case of the contract.
 */
const KNOWN_FACTS: GitHubFacts = {
  asset: Option.some({
    contents: TARBALL,
    name: 'acme-widgets-1.3.0.tgz',
    release: DRAFT.id,
  }),
  defaultBranch: Option.some('main'),
  deployment: Option.some(DEPLOYMENT),
  draft: Option.some(DRAFT),
  pagesUrl: Option.some(PAGES_URL),
  settings: Option.some(SETTINGS),
  tag: Option.some({
    commit: RELEASED_COMMIT,
    name: '@acme/widgets@1.2.0',
  }),
};

/**
 * Nothing known ahead of the live repository: its contract runs the cases that need no facts.
 */
const NO_FACTS: GitHubFacts = {
  asset: Option.none(),
  defaultBranch: Option.none(),
  deployment: Option.none(),
  draft: Option.none(),
  pagesUrl: Option.none(),
  settings: Option.none(),
  tag: Option.none(),
};

/**
 * What the scripted repository holds: the same facts as the fake's world.
 */
const SCRIPTED: ScriptedRepository = {
  assetContents: {
    [DRAFT.id * 100]: TARBALL,
  },
  defaultBranch: 'main',
  deployments: [DEPLOYMENT],
  pagesUrl: PAGES_URL,
  releases: [DRAFT],
  settings: SETTINGS,
  tags: {
    '@acme/widgets@1.2.0': RELEASED_COMMIT,
  },
};

/**
 * The read that tells whether the live repository answers: `GITHUB_REPOSITORY` read with the run's token, where it has
 * one, on `GITHUB_API_URL`; none where the run names no repository.
 */
const repositoryProbe = Effect.gen(function* () {
  const repository = yield* Config.option(Config.String('GITHUB_REPOSITORY'));
  const token = yield* Config.option(Config.Redacted('GITHUB_TOKEN'));
  const apiUrl = yield* Config.String('GITHUB_API_URL').pipe(Config.withDefault('https://api.github.com'));

  return Option.map(repository, (name) => {
    const request = HttpClientRequest.get(`${apiUrl}/repos/${name}`);

    return Option.match(token, {
      onNone: Function.constant(request),
      onSome: (bearer) => {
        return HttpClientRequest.bearerToken(request, bearer);
      },
    });
  });
});

/**
 * The settings the fake and the scripted GitHub hold for a token that may not list the secrets.
 */
const SECRETS_REFUSED: WorldSettings = {
  ...SETTINGS,
  secrets: Option.none(),
};

/**
 * The read that tells whether the run's token may list the live repository's secrets: the listing itself, none where
 * the run names no repository.
 */
const secretsProbe = Effect.map(repositoryProbe, (request) => {
  return Option.map(request, HttpClientRequest.appendUrl('/actions/secrets'));
});

/**
 * Whether the contract runs against the live repository too: an opted-in run without a network, behind a proxy that
 * refuses GitHub, or without the credentials a private repository needs skips it.
 */
const live = await liveContractsRun(repositoryProbe);

/**
 * Whether the live run's token may list the repository's secrets, as a maintainer's admin token may and a job's
 * workflow token may not; the refused read's case runs against the live repository only where it may not.
 */
const liveSecretsListed = await liveContractsRun(secretsProbe);

describe('the GitHub reads contract', () => {
  layer(NodeServices.layer)('on the fake', (it) => {
    it.effect.each(gitHubReadContract(KNOWN_FACTS))('$title', ({ check }) => {
      return Effect.gen(function* () {
        const world = yield* makeWorld((empty) => {
          return {
            ...empty,
            assetContents: {
              [`${DRAFT.id}/acme-widgets-1.3.0.tgz`]: TARBALL,
            },
            defaultBranch: SCRIPTED.defaultBranch,
            deployments: SCRIPTED.deployments,
            pagesUrl: PAGES_URL,
            releases: SCRIPTED.releases,
            settings: SETTINGS,
            tags: SCRIPTED.tags,
          };
        });

        yield* inWorld(world, 'contract')(check);
      });
    });
  });

  layer(NodeServices.layer)('on the live service over scripted HTTP', (it) => {
    it.effect.each(gitHubReadContract(KNOWN_FACTS))('$title', ({ check }) => {
      return overScriptedHttp(gitHubAnswering(SCRIPTED))(check);
    });
  });

  layer(NodeServices.layer)('on the fake, to a token that may not list the secrets', (it) => {
    it.effect(REFUSED_SECRETS_CASE.title, () => {
      return Effect.gen(function* () {
        const world = yield* makeWorld((empty) => {
          return {
            ...empty,
            settings: SECRETS_REFUSED,
          };
        });

        yield* inWorld(world, 'contract')(REFUSED_SECRETS_CASE.check);
      });
    });
  });

  layer(NodeServices.layer)('on the live service over scripted HTTP, to a token that may not list the secrets', (it) => {
    it.effect(REFUSED_SECRETS_CASE.title, () => {
      return overScriptedHttp(
        gitHubAnswering({
          ...SCRIPTED,
          settings: SECRETS_REFUSED,
        }),
      )(REFUSED_SECRETS_CASE.check);
    });
  });

  describe.runIf(live)('on the live service against GITHUB_REPOSITORY, opted in with RELEASE_KIT_LIVE_CONTRACTS=1', () => {
    layer(Layer.provideMerge(GitHub.layerNoDeps, LIVE_PLATFORM), {
      excludeTestServices: true,
    })('reads only', (it) => {
      it.effect.each(gitHubReadContract(NO_FACTS))('$title', ({ check }) => {
        return check;
      });

      // Skipped where the run's token may list the secrets (a maintainer's admin token): no read is refused to it.
      it.effect.skipIf(liveSecretsListed)(REFUSED_SECRETS_CASE.title, () => {
        return REFUSED_SECRETS_CASE.check;
      });
    });
  });
});
