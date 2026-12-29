import { Console, Effect } from 'effect';
import { Command, Flag } from 'effect/cli';
import { FetchHttpClient } from 'effect/http';

import { docsDrift } from '#src/app/cli/docs-drift.ts';
import { PAGES_ORIGIN } from '#src/app/vite/site-location.ts';
import { npmRegistry } from '#src/shared/api/npm-registry.ts';

/**
 * The address of the deployment that is checked.
 */
const siteFlag = Flag.String('site').pipe(Flag.withDescription('The address the docs are served at, without a slash at its end'), Flag.withDefault(PAGES_ORIGIN));

/**
 * Checks the deployment at the given address against the registry, and prints the release each sub-site describes.
 */
const checkDrift = Effect.fn('checkDrift')(function* ({ site }: { readonly site: string }) {
  const registry = yield* npmRegistry;
  const lines = yield* docsDrift(site, registry);

  yield* Effect.forEach(
    lines,
    (line) => {
      return Console.log(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * `drift`: fails where the docs online describe another version of a package than npm's latest.
 */
export const driftCommand = Command.make(
  'drift',
  {
    site: siteFlag,
  },
  checkDrift,
).pipe(Command.withDescription("Check that the docs online describe the versions npm's latest names"), Command.provide(FetchHttpClient.layer));
