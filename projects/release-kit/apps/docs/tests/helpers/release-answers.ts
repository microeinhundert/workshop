import { Array, pipe, Record, type Schema, Struct } from 'effect';

import { type PlatformAnswers, uploadAddress } from '#tests/helpers/stand-in-github.ts';

/**
 * A GitHub Release as an example has it: its tag, whether it is a draft and the names of its files.
 */
interface ReleaseFacts {
  readonly assets?: readonly string[];
  readonly draft: boolean;
  readonly tag: string;
}

/**
 * GitHub's answer for a file of a Release, whole.
 */
const assetBody = (name: string, id: number) => {
  return {
    created_at: '2026-03-02T09:14:00Z',
    digest: 'sha256:5d41402abc4b2a76b9719d911017c5925d41402abc4b2a76b9719d911017c592',
    id,
    name,
    size: 1024,
    state: 'uploaded',
    uploader: {
      login: 'octocat',
    },
  };
};

/**
 * GitHub's answer for a Release.
 */
export const releaseBody = (release: ReleaseFacts, id: number) => {
  const { assets = [], draft, tag } = release;

  return {
    assets: Array.map(assets, assetBody),
    body: '',
    draft,
    id,
    name: tag,
    prerelease: false,
    tag_name: tag,
    upload_url: uploadAddress(id),
  };
};

/**
 * A file of a version, with who builds it.
 */
interface BuiltFile {
  readonly builder: 'person' | 'workflow';
  readonly name: string;
}

/**
 * A Deployment of a version into a lane as an example has it, with the files of the version where it has some.
 */
interface DeploymentFacts {
  readonly environment: string;
  readonly files?: readonly BuiltFile[];
  readonly state: 'pending' | 'success';
  readonly target: string;
  readonly version: string;
}

/**
 * The payload release-kit records a Deployment with.
 */
const payloadOf = ({ files = [], target, version }: DeploymentFacts) => {
  const payload = {
    handle: `${target}@${version}`,
    run: '4242',
    target,
    version,
  };

  if (Array.isReadonlyArrayEmpty(files)) {
    return payload;
  }

  return Struct.assign(payload, {
    files,
    kind: 'files',
  });
};

/**
 * A Deployment with the number GitHub gives it.
 */
interface NumberedDeployment {
  readonly facts: DeploymentFacts;
  readonly id: number;
}

/**
 * GitHub's answer for a Deployment.
 */
const deploymentBody = ({ facts, id }: NumberedDeployment) => {
  return {
    environment: facts.environment,
    id,
    payload: payloadOf(facts),
    ref: `${facts.target}@${facts.version}`,
  };
};

/**
 * The name and the answer of the statuses of a Deployment: the one it is in.
 */
const statusesEntry = ({ facts, id }: NumberedDeployment): readonly [string, Schema.Json] => {
  return [
    `GET /deployments/${id}/statuses`,
    [
      {
        description: '',
        state: facts.state,
      },
    ],
  ];
};

/**
 * GitHub's answers for the Deployments of an example, the newest first:
 * a listing for each environment, and the statuses of each Deployment.
 */
export const deploymentAnswers = (deployments: readonly DeploymentFacts[]): PlatformAnswers => {
  const numbered = Array.map(deployments, (facts, index) => {
    return {
      facts,
      id: deployments.length - index,
    };
  });

  const listings = pipe(
    numbered,
    Array.groupBy(({ facts }) => {
      return `GET /deployments?environment=${facts.environment}`;
    }),
    Record.map((listed): Schema.Json => {
      return Array.map(listed, deploymentBody);
    }),
  );

  return Struct.assign(listings, Record.fromIterableWith(numbered, statusesEntry));
};

/**
 * GitHub's answer for a tag at a commit.
 */
export const tagAnswer = (tag: string, commit: string) => {
  return {
    [`GET /git/ref/tags/${tag}`]: {
      object: {
        sha: commit,
        type: 'commit',
      },
    },
  };
};

/**
 * The registry's answers for `@acme/widgets`: its published versions and its dist-tags.
 */
export const registryAnswers = (versions: readonly string[], distTags: Schema.JsonObject) => {
  return {
    'NPM /-/package/@acme/widgets/dist-tags': distTags,
    'NPM /@acme/widgets': {
      versions: Record.fromIterableWith(versions, (version) => {
        return [
          version,
          {
            dist: {
              shasum: 'b5d4045c3f466fa91fe2cc6abe79232a1a57cdf1',
            },
          },
        ];
      }),
    },
  };
};
