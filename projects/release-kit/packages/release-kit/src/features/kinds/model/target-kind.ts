import { Function, Match, Option, pipe, Predicate, Result, String } from 'effect';
import { Url } from 'effect/http';

import type { Lane, LaneSource, Target } from '#src/features/config/model/release-config.ts';

/**
 * The kind of a target, `files`, `npm` or `pages`.
 */
type TargetKindName = Target['kind'];

/**
 * Whether a lane source feeds snapshots (`push` or `pull_request`) rather than versioned releases or manual runs.
 */
const isSnapshotSource = (source: LaneSource) => {
  return Predicate.isObject(source) || source === 'pull_request';
};

/**
 * Why a Pages target declines a lane: it deploys a release's site
 * build, which a snapshot (no tag, no GitHub Release) has none of.
 */
const declinedByPages = (lane: Lane): Option.Option<string> => {
  if (!isSnapshotSource(lane.source)) {
    return Option.none();
  }

  return Option.some("Pages deploys a release's site build, which a snapshot has none of");
};

/**
 * Why a `files` target declines a lane: its files are attached to a GitHub Release, which only a versioned release has,
 * and stay at one address, so nothing is promoted into a lane that follows another.
 */
const declinedByFiles = (lane: Lane): Option.Option<string> => {
  if (lane.source !== 'release') {
    return Option.some('it is released into `release` lanes only, since its files are attached to a GitHub Release');
  }

  return Option.map(Option.fromUndefinedOr(lane.after), (after) => {
    return `the lane follows \`${after}\`, and a published file keeps its address, so there is nothing to promote`;
  });
};

/**
 * Why a kind declines a lane, whatever a target's `lanes` names ({@link declinedByPages}, {@link declinedByFiles});
 * none where the kind can carry the lane. An npm target can carry any.
 */
export const declinedBy = (kind: TargetKindName, lane: Lane): Option.Option<string> => {
  return Match.value(kind).pipe(
    Match.when('files', () => {
      return declinedByFiles(lane);
    }),
    Match.when('npm', Function.constant(Option.none())),
    Match.when('pages', () => {
      return declinedByPages(lane);
    }),
    Match.exhaustive,
  );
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
 * The platform handle a Pages Deployment records: the release asset
 * it deployed, `<tag>/<asset>`, which a rollback deploys again.
 */
export const siteHandle = (tag: string, workspace: string, version: string) => {
  return `${tag}/${siteAssetName(workspace, version)}`;
};

/**
 * The base path GitHub Pages serves a site under, from the address its configuration gives (`html_url`): the address's
 * path without its trailing slash, `/widgets` for `https://acme.github.io/widgets/`, empty for a custom domain's root,
 * as `actions/configure-pages` gives it. None for an address that is no URL.
 */
export const pagesBasePath = (url: string): Option.Option<string> => {
  return pipe(
    Result.getSuccess(Url.fromString(url)),
    Option.map((parsed) => {
      return String.replace(parsed.pathname, /\/$/u, '');
    }),
  );
};
