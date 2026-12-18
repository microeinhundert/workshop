import { ARGOCD_READ_ONLY, DATABASE_RESETS, GIT_SAFETY, KUBECTL_READ_ONLY, type PermissionsConfig } from '@microeinhundert/harness-kit';
import { Array } from 'effect';

import { SECOND_CLUSTER_CLI } from './stand-ins.ts';

/**
 * The commands of the second cluster CLI that change a cluster or reach into it, which the reference harness refuses
 * (P4), with their short aliases.
 */
const SECOND_CLUSTER_CLI_CHANGES = ['k8s debug', 'k8s download', 'k8s maintenance', 'k8s pod connect', 'k8s pod port-forward', 'k8s pod sh', 'k8s restart', 'k8s secret', 'k8s shell', 'k8s upload', 'kd', 'km', 'kr', 'ks', 'ksh', 'ku'];

/**
 * The permission rules `harness-kit settings sync` writes into the project's settings, which Claude Code enforces
 * before any hook runs: the cluster CLIs read-only and no deploy-tool or database-reset command (P4); no command that
 * loses work, runs around the git hooks or merges a pull request (P5); and the mirrored decision records edited at
 * their source (P7). A Bash rule matches the command's text only, so the reference harness's context-aware cases (a
 * production context, a branch's name, a push past a pull request's head) are left to auto mode's classifier, the
 * forge's branch protection and CI.
 */
export const PERMISSION_RULES: PermissionsConfig = {
  deny: [
    ...KUBECTL_READ_ONLY,
    ...ARGOCD_READ_ONLY,
    ...DATABASE_RESETS,
    ...GIT_SAFETY,
    ...Array.map(SECOND_CLUSTER_CLI_CHANGES, (command) => {
      return `Bash(${SECOND_CLUSTER_CLI} ${command}*)`;
    }),
    'Edit(/docs/decisions/**)',
  ],
};
