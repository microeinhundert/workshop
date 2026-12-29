import { Effect, Option, String } from 'effect';

import { failedRun, hasSucceeded, type NpmRun } from '#src/shared/api/npm-cli.ts';
import { isCredentialRefusal, npmAttempt, type NpmContext } from '#src/shared/api/npm-context.ts';
import { rerunWords, type RunPlace } from '#src/shared/api/run-place.ts';
import { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';

/**
 * The fix of a dist-tag move npm refused for its credentials: the trusted publisher's "Allow npm dist-tag" setting.
 */
export const DIST_TAG_FIX =
  "Turn on \"Allow npm dist-tag\" for this workflow's trusted publisher on npmjs.com (the package's Settings, Trusted publishing), and grant the job `id-token: write`; release-kit moves lanes with npm 11.21 or later, whose `npm dist-tag` signs in with the job's OIDC token.";

/**
 * Whether npm asked for a one-time password, as it does of a token that may not move a dist-tag without one. It is no
 * `isCredentialRefusal`, which the listing of staged versions reads as none staged.
 */
const needsOneTimePassword = (run: NpmRun) => {
  return Option.contains(run.code, 'EOTP');
};

/**
 * The fix of a dist-tag move npm asks a one-time password for: the command that moves it by hand, after the trusted
 * publisher's setting in a job, which a person's machine has no use for.
 */
const oneTimePasswordFix = (place: RunPlace, command: string) => {
  const byHand = `move it yourself, signed in to npm: run \`${command}\`, then ${rerunWords(place)}.`;

  if (place !== 'machine') {
    return `${DIST_TAG_FIX} Or ${byHand}`;
  }

  return String.capitalize(byHand);
};

/**
 * Points a dist-tag at a version (`npm dist-tag add <name>@<version> <tag>`). A refusal of the credentials (401, 403)
 * or a one-time password asked for is actionable, never retried, and names how to allow the move or make it by
 * hand.
 */
export const addDistTag = (context: NpmContext) => {
  return Effect.fn('Npm.addDistTag')(function* (name: string, version: string, distTag: string) {
    const doing = `moving the dist-tag ${distTag} of ${name} to ${version}`;
    yield* npmAttempt(context, ['dist-tag', 'add', `${name}@${version}`, distTag], (run) => {
      if (hasSucceeded(run)) {
        return Effect.void;
      }

      if (isCredentialRefusal(run)) {
        return Effect.fail(
          NpmCommandFailed.make({
            fix: DIST_TAG_FIX,
            message: `npm refused ${doing}: ${String.trim(run.stderr)}`,
          }),
        );
      }

      if (needsOneTimePassword(run)) {
        return Effect.fail(
          NpmCommandFailed.make({
            fix: oneTimePasswordFix(context.place, `npm dist-tag add ${name}@${version} ${distTag}`),
            message: `npm refused ${doing} without a one-time password, which release-kit cannot enter: ${String.trim(run.stderr)}`,
          }),
        );
      }

      return Effect.fail(failedRun(doing, run, 'Correct what npm names above, then rerun the job.'));
    });
  });
};
