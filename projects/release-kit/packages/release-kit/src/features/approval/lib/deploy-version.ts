import { Array, Effect } from 'effect';

import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import { observedProjectPlan } from '#src/features/plan/lib/project-plan.ts';
import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { moveLanes } from '#src/features/steps/lib/npm-lane-step.ts';
import { GitHub } from '#src/shared/api/github.ts';

/**
 * `deploy`: deploys the published version a `<package>@<version>` reference names to a lane, as a manual run with
 * `target`, `version` and `lane` does, from a maintainer's machine with their own logins: the Project is observed and
 * planned for that manual run (refused where the lane does not take the version), then its lanes are moved
 * ({@link moveLanes}), the deployment recorded as a Deployment of the run `local`. A rollback or a promotion moves only
 * the lane. A Pages site is refused, since only the workflow's `pages` job can deploy it.
 */
export const deployVersion = Effect.fn('deployVersion')(function* (configFlag: string, reference: VersionReference, lane: string) {
  const gitHub = yield* GitHub;
  const branch = yield* gitHub.defaultBranch;

  const event = ReleaseEventSchema.cases.dispatch.make({
    branch,
    deploy: {
      lane,
      version: reference,
    },
  });

  const { config, plan } = yield* observedProjectPlan(configFlag, event);

  if (Array.isReadonlyArrayNonEmpty(plan.siteDeploys)) {
    return yield* ApprovalRefused.make({
      fix: `Run the release workflow by hand with \`target\` ${reference.workspace}, \`version\` ${reference.version} and \`lane\` ${lane}.`,
      message: `${reference.workspace} is a Pages site, which only the release workflow's pages job can hand to GitHub Pages, so \`release-kit deploy\` cannot deploy it.`,
    });
  }

  yield* moveLanes(config, plan);
});
