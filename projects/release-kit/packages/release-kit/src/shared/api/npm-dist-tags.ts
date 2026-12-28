import { Effect, String } from 'effect';

import { failedRun, hasSucceeded } from '#src/shared/api/npm-cli.ts';
import { isCredentialRefusal, npmAttempt, type NpmContext } from '#src/shared/api/npm-context.ts';
import { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';

/**
 * The fix of a dist-tag move npm refused for its credentials: the trusted publisher's "Allow npm dist-tag" setting.
 */
export const DIST_TAG_FIX =
  "Turn on \"Allow npm dist-tag\" for this workflow's trusted publisher on npmjs.com (the package's Settings, Trusted publishing), and grant the job `id-token: write`; release-kit moves lanes with npm 11.21 or later, whose `npm dist-tag` signs in with the job's OIDC token.";

/**
 * Points a dist-tag at a version (`npm dist-tag add <name>@<version> <tag>`). A refusal of the credentials (401, 403)
 * is actionable, naming the trusted publisher's "Allow npm dist-tag" setting, and never retried.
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

      return Effect.fail(failedRun(doing, run, 'Correct what npm names above, then rerun the job.'));
    });
  });
};
