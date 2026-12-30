import { layer } from '@effect/vitest';
import { Layer, Option } from 'effect';

import { Npm } from '#src/shared/api/npm.ts';
import { LIVE_PLATFORM } from '#tests/helpers/live-platform.ts';
import { type NpmFacts, npmReadContract } from '#tests/helpers/platform-contracts.ts';

/**
 * What the public registry holds for good: `effect@3.0.0`, published from a
 * tarball, so with no commit recorded, and a `latest` tag whose version moves.
 */
const LIVE_FACTS: NpmFacts = {
  distTag: 'latest',
  distTagVersion: Option.none(),
  name: 'effect',
  published: {
    gitHead: Option.none(),
    shasum: Option.some('6494991da1f5ea0250960acd842d0812aed7bcc4'),
    status: 'published',
    version: '3.0.0',
  },
};

layer(Layer.provideMerge(Npm.layerNoDeps, LIVE_PLATFORM), {
  excludeTestServices: true,
})('the npm reads contract on the public registry', (it) => {
  it.effect.each(npmReadContract(LIVE_FACTS))('$title', ({ check }) => {
    return check;
  });
});
