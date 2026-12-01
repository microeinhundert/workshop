import { Effect } from 'effect';

import { BflScript } from '#src/features/bfl/lib/bfl-script.ts';
import type { PlannedCase } from '#src/features/plan/model/plan.ts';
import { seedSite } from '#src/features/seeding/api/seed-site.ts';
import { siteDevServer } from '#src/features/site/api/site-dev-server.ts';
import { freshSiteState } from '#src/features/site/api/site-state.ts';
import { standInOrigin } from '#src/features/stand-in/lib/stand-in-server.ts';

/**
 * The state a Site starts from: the scenario its builders seed and the BFL behaviour selected after the seeding.
 */
export type SeededState = Pick<PlannedCase, 'bflBehaviour' | 'scenario'>;

/**
 * Runs `use` against a Site of its own: starts it on `port` against the stand-in, with its local storage in an empty
 * state folder of its own (never the one a run beside it opens) and its clock starting at a fixed instant, so the dates
 * it shows are the same on every day, seeds the scenario, whose builders script the fake BFL as they need, and selects
 * the BFL behaviour. The Site stops and its state folder is removed when `use` ends, so every run starts from the same
 * state.
 */
export const onFreshSite = Effect.fn('onFreshSite')(function* <Success, Failure, Requirements>(state: SeededState, port: number, use: (siteOrigin: string) => Effect.Effect<Success, Failure, Requirements>) {
  const bflScript = yield* BflScript;
  const standIn = yield* standInOrigin;

  const stateFolder = yield* freshSiteState;

  const site = yield* siteDevServer({
    devTools: false,
    fixedClock: true,
    port,
    standInOrigin: standIn,
    stateFolder,
  });

  yield* seedSite(
    {
      siteOrigin: site.origin,
      standInOrigin: standIn,
    },
    state.scenario,
  );
  yield* bflScript.select(state.bflBehaviour);

  return yield* use(site.origin);
}, Effect.scoped);
