import { Option } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { filesTargetOf, npmTargetOf } from '#src/features/plan/model/release-lanes.ts';

/**
 * The target and the lane a deployment names.
 */
interface NamedTarget {
  readonly lane: string;
  readonly target: string;
}

/**
 * The problem of a deployment that names no npm target carrying its lane: a `files` target is deployed by no request,
 * and anything else is no target of the Project there.
 */
export const deployTargetProblem = (config: ReleaseConfig, { lane, target }: NamedTarget) => {
  if (Option.isNone(npmTargetOf(config, target)) && Option.isSome(filesTargetOf(config, target))) {
    return `\`target\` names \`${target}\`, a files target of ${config.name}, whose versions are released by the run that finds every file attached and are never rolled back: release a new version instead`;
  }

  return `\`target\` names \`${target}\`, which is no npm target of ${config.name} carrying the \`${lane}\` lane`;
};
