import { Array, Function, Option, Struct } from 'effect';

import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import type { ReleasePlan } from '#src/features/plan/model/release-plan.ts';

/**
 * What one job of the reusable workflow acts on: the target (its workspace's package name) and the lane of its matrix
 * entry, every target and every lane where the job is no matrix entry.
 */
export interface JobScope {
  readonly lane: Option.Option<string>;
  readonly target: Option.Option<string>;
}

/**
 * What every job of a run starts from: the Project's configuration file (`--config`) and the event that started the
 * run.
 */
export interface StageRun {
  readonly configFlag: string;
  readonly event: ReleaseEvent;
}

/**
 * Whether a release of a workspace into a lane is in a job's scope.
 */
export const isInScope = (scope: JobScope) => {
  return ({ lane, workspace }: { readonly lane: string; readonly workspace: string }) => {
    const target = Option.match(scope.target, {
      onNone: Function.constTrue,
      onSome: (named) => {
        return named === workspace;
      },
    });

    return (
      target &&
      Option.match(scope.lane, {
        onNone: Function.constTrue,
        onSome: (named) => {
          return named === lane;
        },
      })
    );
  };
};

/**
 * The part of a plan in a job's scope: its releases, the versions made before, the files and the lane moves, of the
 * job's target and lane.
 */
export const scopedPlan = (plan: ReleasePlan, scope: JobScope): ReleasePlan => {
  const kept = isInScope(scope);

  return Struct.evolve(plan, {
    approved: Array.filter(kept),
    awaitingApproval: Array.filter(kept),
    deploys: Array.filter(kept),
    drift: Array.filter(kept),
    filePublications: Array.filter(kept),
    fileReleases: Array.filter(kept),
    rejected: Array.filter(kept),
    rejectedFiles: Array.filter(kept),
    releases: Array.filter(kept),
    signOffs: Array.filter(kept),
    siteDeploys: Array.filter(kept),
    siteReleases: Array.filter(kept),
    superseded: Array.filter(kept),
    waitingFiles: Array.filter(kept),
  });
};
