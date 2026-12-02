import { Context, Effect, FileSystem, Layer, type Option, Path } from 'effect';
import { HttpClient } from 'effect/http';
import { ChildProcessSpawner } from 'effect/process';

import { runSpec } from '#src/features/browser/api/spec-run.ts';
import { onFreshSite, type SeededState } from '#src/features/run/lib/fresh-site.ts';

/**
 * A spec to run on a Site: its file by its path inside this package, the folder its report and artifacts go to, and
 * any environment variables of its own, and any extra arguments for `playwright test`.
 */
export interface SiteSpec {
  readonly args?: readonly string[];
  readonly output: string;
  readonly spec: string;
  readonly variables?: {
    readonly [key: string]: string;
  };
}

/**
 * The platform a Site and its spec run on, which the layer is built with; the stand-in they run against comes from
 * the command.
 */
type Platform = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | HttpClient.HttpClient | Path.Path;

/**
 * Specs run on Sites of their own: each Site is started on `port`, seeded with `state` and stopped around its one spec
 * ({@link onFreshSite}), which runs in a recorded browser.
 */
const make = Effect.gen(function* () {
  const platform = yield* Effect.map(Effect.context<Platform>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, HttpClient.HttpClient, Path.Path));

  return {
    run: (state: SeededState, port: Option.Option<number>, spec: SiteSpec) => {
      return onFreshSite(state, port, (siteOrigin) => {
        return runSpec({
          ...spec,
          siteOrigin,
        });
      }).pipe(Effect.provide(platform));
    },
  };
});

/**
 * Where the commands run their specs: on the Site's dev server and in Playwright, against the command's stand-in.
 */
export class SiteSpecs extends Context.Service<SiteSpecs>()('@microeinhundert/studio-browser-tests/features/run/lib/site-specs/SiteSpecs', {
  make,
}) {
  /**
   * Specs on the Site's dev server, in Playwright.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
