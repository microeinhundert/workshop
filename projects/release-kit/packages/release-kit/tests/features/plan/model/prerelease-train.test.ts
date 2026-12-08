import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedState } from '#src/features/observe/model/observed-state.ts';
import { firstPrereleaseProblems, preJsonProblems, preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import type { ChangesetsPreState } from '#src/shared/model/changeset.ts';
import { stateWith, UNRELEASED } from '#tests/helpers/observed-widgets.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

/**
 * A Project in a `beta` prerelease train.
 */
const TRAIN_CONFIG: ReleaseConfigInput = {
  ...VALID_CONFIG,
  lanes: {
    beta: {
      approval: true,
      source: 'release',
    },
    prod: {
      approval: true,
      source: 'release',
    },
  },
  prerelease: 'beta',
};

/**
 * A row of the pre tag table: a version, and the pre tag read from it.
 */
interface PreTagRow {
  readonly preTag: Option.Option<string>;
  readonly title: string;
  readonly version: string;
}

/**
 * A row of the pre.json table: what `.changeset/pre.json` holds, and the problems found.
 */
interface PreJsonRow {
  readonly preJson: Option.Option<ChangesetsPreState>;
  readonly problems: readonly string[];
  readonly title: string;
}

/**
 * A row of the first-prerelease table: a configuration and an observed state, and the problems found.
 */
interface FirstPrereleaseRow {
  readonly config: ReleaseConfigInput;
  readonly problems: readonly string[];
  readonly state: ObservedState;
  readonly title: string;
}

describe('Prerelease train', () => {
  it.each<PreTagRow>([
    {
      preTag: Option.none(),
      title: 'reads no pre tag in a stable version',
      version: '1.2.0',
    },
    {
      preTag: Option.some('beta'),
      title: "reads a prerelease's first identifier as its pre tag",
      version: '1.3.0-beta.0',
    },
    {
      preTag: Option.none(),
      title: 'reads no pre tag in the build metadata of a stable version',
      version: '1.2.0+sha-abc',
    },
    {
      preTag: Option.some('rc'),
      title: 'reads the pre tag before the build metadata of a prerelease',
      version: '1.2.0-rc.1+build-7',
    },
    {
      preTag: Option.some('1'),
      title: 'reads a numeric first identifier as its digits',
      version: '1.2.0-1',
    },
  ])('$title', ({ preTag, version }) => {
    assert.deepStrictEqual(preTagOf(version), preTag);
  });

  it.each<PreJsonRow>([
    {
      preJson: Option.none(),
      problems: [],
      title: 'finds nothing without a `.changeset/pre.json`',
    },
    {
      preJson: Option.some({
        mode: 'pre',
        tag: 'beta',
      }),
      problems: ["`.changeset/pre.json` puts the whole repository in Changesets' pre mode (tag `beta`), which release-kit never reads: delete it, and start the train with `prerelease: 'beta'` in the `release.config.ts` of the Project it is for"],
      title: "refuses Changesets' pre mode, naming the configuration field",
    },
    {
      preJson: Option.some({
        mode: 'exit',
        tag: 'beta',
      }),
      problems: ["`.changeset/pre.json` puts the whole repository in Changesets' pre mode (tag `beta`), which release-kit never reads: delete it, and start the train with `prerelease: 'beta'` in the `release.config.ts` of the Project it is for"],
      title: 'refuses a pre mode Changesets was told to exit, which its file still holds',
    },
  ])('$title', ({ preJson, problems }) => {
    assert.deepStrictEqual(preJsonProblems(preJson), problems);
  });

  it.effect.each<FirstPrereleaseRow>([
    {
      config: TRAIN_CONFIG,
      problems: [],
      state: stateWith(UNRELEASED),
      title: 'finds nothing for a target the registry holds a stable version of',
    },
    {
      config: VALID_CONFIG,
      problems: [],
      state: stateWith(
        Struct.assign(UNRELEASED, {
          published: [],
        }),
      ),
      title: 'finds nothing for a new package outside a train',
    },
    {
      config: TRAIN_CONFIG,
      problems: [
        "`@acme/widgets` has no stable version on the registry, and npm makes a package's first version `latest`, so the `beta` train would publish a prerelease as `latest`: release a stable version of it first, or remove `prerelease` from the configuration",
      ],
      state: stateWith(
        Struct.assign(UNRELEASED, {
          published: ['1.0.0-beta.0', '1.0.0-beta.1'],
        }),
      ),
      title: 'refuses a train for a target whose published versions are all prereleases',
    },
  ])('$title', ({ config, problems, state }) => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(config);

      assert.deepStrictEqual(firstPrereleaseProblems(decoded, state), problems);
    });
  });
});
