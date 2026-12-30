import { NodeServices } from '@effect/platform-node';
import { describe, layer } from '@effect/vitest';
import { Effect, Option, Struct } from 'effect';

import type { Deployment, GitHubRelease } from '#src/shared/model/github-records.ts';
import { makeWorld, RELEASED_COMMIT, type WorldSettings } from '#tests/helpers/fake-world.ts';
import { gitHubAnswering, type ScriptedRepository } from '#tests/helpers/github-answering.ts';
import { type GitHubFacts, gitHubReadContract, REFUSED_SECRETS_CASE } from '#tests/helpers/github-read-contract.ts';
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
 * The settings the fake and the scripted GitHub hold for a token that may not list the secrets.
 */
const SECRETS_REFUSED: WorldSettings = {
  ...SETTINGS,
  secrets: Option.none(),
};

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
});
