import { Option, pipe, Predicate, Result, String } from 'effect';
import { Url } from 'effect/http';

import type { Lane, LaneSource, Target } from '#src/features/config/model/release-config.ts';

/**
 * The kind of a target, `npm` or `pages`.
 */
export type TargetKindName = Target['kind'];

/**
 * Whether a lane source feeds snapshots (`push` or `pull_request`) rather than versioned releases or manual runs.
 */
const isSnapshotSource = (source: LaneSource) => {
  return Predicate.isObject(source) || source === 'pull_request';
};

/**
 * Why a kind declines a lane, whatever a target's `lanes` names: a Pages target declines snapshot lanes, since it
 * deploys a release's site build, which a snapshot (no tag, no GitHub Release) has none of. None where the kind can
 * carry the lane; an npm target can carry any.
 */
export const declinedBy = (kind: TargetKindName, lane: Lane): Option.Option<string> => {
  if (kind !== 'pages' || !isSnapshotSource(lane.source)) {
    return Option.none();
  }

  return Option.some("Pages deploys a release's site build, which a snapshot has none of");
};

/**
 * The name a Pages release's site build goes by as a GitHub Release asset: `<package name>-<version>-site.tar.gz`, the
 * package name's scope folded in (`@acme/site` → `acme-site`), as npm names a tarball.
 */
export const siteAssetName = (workspace: string, version: string) => {
  const unscoped = pipe(workspace, String.replace(/^@/u, ''), String.replace('/', '-'));

  return `${unscoped}-${version}-site.tar.gz`;
};

/**
 * The platform handle a Pages Deployment records: the release asset it deployed, `<tag>/<asset>`, which a rollback
 * deploys again.
 */
export const siteHandle = (tag: string, workspace: string, version: string) => {
  return `${tag}/${siteAssetName(workspace, version)}`;
};

/**
 * The base path GitHub Pages serves a site under, from the address its configuration gives (`html_url`): the address's
 * path without its trailing slash, `/widgets` for `https://acme.github.io/widgets/`, empty for a custom domain's root, as
 * `actions/configure-pages` gives it. None for an address that is no URL.
 */
export const pagesBasePath = (url: string): Option.Option<string> => {
  return pipe(
    Result.getSuccess(Url.fromString(url)),
    Option.map((parsed) => {
      return String.replace(parsed.pathname, /\/$/u, '');
    }),
  );
};
