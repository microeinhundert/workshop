import { Array, Number, Option, pipe, Result, String } from 'effect';

import { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';

/**
 * The oldest npm release-kit runs: the first whose `npm dist-tag` exchanges the job's OIDC token, so that a trusted
 * publisher's "Allow npm dist-tag" setting lets a lane move without a token.
 */
export const NPM_FLOOR = '11.21.0';

/**
 * How many minor versions one major version spans in a {@link releaseRank}, far more than npm ever releases.
 */
const MINORS_PER_MAJOR = 1000;

/**
 * The rank of a release by its major and minor version, which orders releases as their versions do.
 */
const releaseRank = (major: number, minor: number) => {
  return major * MINORS_PER_MAJOR + minor;
};

/**
 * The rank of {@link NPM_FLOOR}.
 */
const FLOOR_RANK = releaseRank(11, 21);

/**
 * The rank of the version `npm --version` printed, none where it printed no version.
 */
const reportedRank = (reported: string) => {
  return pipe(
    reported,
    String.trim,
    String.match(/^(\d+)\.(\d+)\.\d+/u),
    Option.flatMap((found) => {
      return Option.all([Option.flatMap(Array.get(found, 1), Number.parse), Option.flatMap(Array.get(found, 2), Number.parse)]);
    }),
    Option.map(([major, minor]) => {
      return releaseRank(major, minor);
    }),
  );
};

/**
 * Accepts the npm `npm --version` reported when it is {@link NPM_FLOOR} or later, and refuses an older one, or a
 * version it cannot read, naming the version needed.
 */
export const requireNpmFloor = (reported: string): Result.Result<void, NpmCommandFailed> => {
  const recent = Option.exists(reportedRank(reported), (rank) => {
    return rank >= FLOOR_RANK;
  });

  if (recent) {
    return Result.void;
  }

  return Result.fail(
    NpmCommandFailed.make({
      fix: `Install npm ${NPM_FLOOR} or later before release-kit runs: \`npm install --global npm@^${NPM_FLOOR}\`.`,
      message: `release-kit needs npm ${NPM_FLOOR} or later, whose \`npm dist-tag\` signs in with the job's OIDC token, but found npm ${String.trim(reported)}.`,
    }),
  );
};
