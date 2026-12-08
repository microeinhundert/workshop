import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Predicate, Record, String, Tuple } from 'effect';

import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import { followers, followOnChangeset, followsProblems, isFollowable, tagVersion } from '#src/features/plan/model/follow-on.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';

/**
 * A workspace of the given name shipping with the given packages.
 */
const workspaceOf = (name: string, dependencies: readonly string[] = []): Workspace => {
  return {
    folder: `packages/${name}`,
    manifest: {
      dependencies: Record.fromEntries(
        Array.map(dependencies, (dependency) => {
          return Tuple.make(dependency, '^1.0.0');
        }),
      ),
      name,
      version: '1.0.0',
    },
    name,
  };
};

/**
 * The repository's workspaces: widgets, and gadgets and the site, which ship with widgets.
 */
const WORKSPACES = [workspaceOf('@acme/widgets'), workspaceOf('@acme/gadgets', ['@acme/widgets']), workspaceOf('@acme/site', ['@acme/gadgets'])];

/**
 * A Project of the given name shipping the given targets.
 */
const projectOf = (name: string, targets: readonly [Target, ...Target[]]): ReleaseConfig => {
  return {
    lanes: {
      prod: {
        approval: true,
        source: 'release',
      },
    },
    name,
    targets,
    verify: {
      workflow: 'ci.yml',
    },
  };
};

/**
 * An npm target of the given workspace, following the given packages.
 */
const npmTarget = (workspace: string, follows: readonly string[] = []): Target => {
  return {
    follows,
    kind: 'npm',
    tag: `${String.replace(workspace, '@acme/', '')}@{version}`,
    workspace,
  };
};

/**
 * `@acme/widgets` as an npm target tagged by the given template, Changesets' when none is given.
 */
const widgetsTagged = (tag?: string): Target => {
  if (Predicate.isUndefined(tag)) {
    return {
      kind: 'npm',
      workspace: '@acme/widgets',
    };
  }

  return {
    kind: 'npm',
    tag,
    workspace: '@acme/widgets',
  };
};

/**
 * The widgets Project.
 */
const WIDGETS = projectOf('widgets', [npmTarget('@acme/widgets')]);

describe('Follow-on releases', () => {
  it.each([
    {
      follows: ['@acme/widgets'],
      problems: [],
      title: "another Project's target that feeds the follower",
      workspace: '@acme/gadgets',
    },
    {
      follows: ['@acme/widgets'],
      problems: [],
      title: 'a target feeding the follower through another workspace',
      workspace: '@acme/site',
    },
    {
      follows: ['@acme/gadgets'],
      problems: ['`@acme/gadgets` follows `@acme/gadgets`, a target of its own Project `gadgets`: the targets of one Project release together; remove it from `follows`'],
      title: "a target of the follower's own Project",
      workspace: '@acme/gadgets',
    },
    {
      follows: ['@acme/missing'],
      problems: ["`@acme/gadgets` follows `@acme/missing`, which no other Project's targets ship: name a target of another Project, or remove it from `follows`"],
      title: "a package no other Project's targets ship",
      workspace: '@acme/gadgets',
    },
    {
      follows: ['@acme/widgets'],
      problems: ['`@acme/widgets-docs` follows `@acme/widgets`, which does not feed it: make `@acme/widgets-docs` ship with `@acme/widgets` (a `dependencies` entry), or remove it from `follows`'],
      title: 'a target that does not feed the follower',
      workspace: '@acme/widgets-docs',
    },
  ])('a `follows` entry naming $title', ({ follows, problems, workspace }) => {
    const follower = projectOf('gadgets', [npmTarget(workspace, follows)]);

    assert.deepStrictEqual(followsProblems(follower, [WIDGETS], [...WORKSPACES, workspaceOf('@acme/widgets-docs')]), problems);
  });

  it.each([
    {
      draft: false,
      followable: true,
      prerelease: false,
      title: 'a published stable release',
      version: '1.3.0',
    },
    {
      draft: true,
      followable: false,
      prerelease: false,
      title: 'a release awaiting approval (a draft)',
      version: '1.3.0',
    },
    {
      draft: false,
      followable: false,
      prerelease: true,
      title: 'a published prerelease',
      version: '1.3.0-next.0',
    },
    {
      draft: false,
      followable: false,
      prerelease: false,
      title: 'a snapshot version, whatever its flags',
      version: '0.0.0-pr-12-20261208',
    },
  ])('$title starts a follow-on: $followable', ({ draft, followable, prerelease, version }) => {
    assert.strictEqual(
      isFollowable(
        {
          draft,
          prerelease,
        },
        version,
      ),
      followable,
    );
  });

  it.each([
    {
      tag: 'widgets@1.3.0',
      target: npmTarget('@acme/widgets'),
      version: Option.some('1.3.0'),
    },
    {
      tag: '@acme/widgets@1.3.0',
      target: widgetsTagged(),
      version: Option.some('1.3.0'),
    },
    {
      tag: 'v1.3.0-widgets',
      target: widgetsTagged('v{version}-widgets'),
      version: Option.some('1.3.0'),
    },
    {
      tag: 'v-widgets',
      target: widgetsTagged('v{version}-widgets'),
      version: Option.none(),
    },
    {
      tag: 'gadgets@1.3.0',
      target: npmTarget('@acme/widgets'),
      version: Option.none(),
    },
  ])('reads the version $version from the tag $tag', ({ tag, target, version }) => {
    assert.deepStrictEqual(tagVersion(target, tag), version);
  });

  it("makes a patch changeset of the follower, kept in memory, whose one changelog line links the followed release's GitHub Release", () => {
    const changeset = followOnChangeset('acme/widgets', '@acme/gadgets', {
      tag: 'widgets@1.3.0',
      version: '1.3.0',
      workspace: '@acme/widgets',
    });

    assert.deepStrictEqual(changeset, {
      id: 'follow-on/@acme/gadgets/widgets@1.3.0',
      releases: [
        {
          name: '@acme/gadgets',
          type: 'patch',
        },
      ],
      summary: 'Follows [`@acme/widgets` 1.3.0](https://github.com/acme/widgets/releases/tag/widgets%401.3.0).',
    });
  });

  it("lists the targets of other Projects following a workspace, each with its Project's name", () => {
    const gadgets = projectOf('gadgets', [npmTarget('@acme/gadgets', ['@acme/widgets']), npmTarget('@acme/site')]);

    assert.deepStrictEqual(followers([WIDGETS, gadgets], '@acme/widgets'), [
      {
        project: 'gadgets',
        workspace: '@acme/gadgets',
      },
    ]);
  });
});
