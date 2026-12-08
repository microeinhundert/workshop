import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedState } from '#src/features/observe/model/observed-state.ts';
import { firstPrereleaseProblems, preJsonProblems } from '#src/features/plan/model/prerelease-train.ts';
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
