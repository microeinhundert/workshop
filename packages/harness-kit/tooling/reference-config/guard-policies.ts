import type { HarnessConfigInput } from '@microeinhundert/harness-kit';

import { DEPLOY_BRANCHES, SHARED_BRANCHES } from './stand-ins.ts';

/**
 * The guards of a tool call before it runs (P5–P9). `hook-bypass` (`--no-verify`, `core.hooksPath`, `HUSKY=0`, P5) and
 * `self-protection` (writes to the settings, this configuration and the session state, P7) are on by default.
 */
export const GUARD_POLICIES: HarnessConfigInput['policies'] = [
  {
    // P5: no commit on a shared branch, and a branch's first commit only once it is named `<type>/proj-<n>-<slug>`.
    id: 'branch-name',
    options: {
      baseCandidates: ['origin/next', 'next', 'origin/main', 'main', 'origin/preview', 'preview'],
      deployBranches: DEPLOY_BRANCHES,
      protectedBranches: SHARED_BRANCHES,
    },
    use: 'branch-name',
  },
  {
    // P5: no push to a shared branch, nor past the head of the open pull request of the same issue.
    id: 'push-target',
    options: {
      deployBranches: DEPLOY_BRANCHES,
      protectedBranches: SHARED_BRANCHES,
    },
    use: 'push-target',
  },
  {
    // P5: no stash command that can lose work.
    id: 'stash-safety',
    use: 'stash-safety',
  },
  {
    // P5: no commit subject that repeats an earlier one or only names the issue.
    id: 'commit-subject',
    options: {
      baseCandidates: ['origin/next', 'origin/main'],
    },
    use: 'commit-subject',
  },
  {
    // P5: no squash merge onto the preview branches.
    id: 'merge-method',
    options: {
      rules: [
        {
          forbid: ['squash'],
          onto: ['preview', 'preview/*'],
        },
      ],
    },
    stack: 'node',
    use: 'merge-method',
  },
  {
    // P6: the read-only agents neither stage, commit, push nor write to the forge.
    id: 'readonly-agents',
    options: {
      agentTypes: ['Explore', 'reviewer'],
    },
    use: 'readonly-agents',
  },
  {
    // P6: no subagent switches the branch of the shared checkout.
    id: 'branch-switch',
    use: 'branch-switch',
  },
  {
    // P7: the mirrored decision records are edited at their source.
    id: 'generated-paths',
    options: {
      mirrors: [
        {
          hint: 'Edit the record at its source: {source}',
          path: 'docs/decisions',
        },
      ],
    },
    use: 'generated-paths',
  },
  {
    // P7: a GitOps repository is changed only in its manifest trees.
    id: 'manifest-edits',
    options: {
      allowOnly: ['apps/**', 'clusters/**', '**/kustomization.yaml', '**/kustomization.yml'],
    },
    stack: 'kustomize',
    use: 'allowed-paths',
  },
  {
    // P8: no merge or approval from a GitOps working copy.
    id: 'forge-guard',
    options: {
      refuse: ['merge', 'approve'],
    },
    stack: 'kustomize',
    use: 'forge-guard',
  },
  {
    // P9: a new migration is stamped with the time it is written.
    id: 'migration-timestamp',
    options: {
      glob: 'db/migrate/*.rb',
      nameRegex: '^(\\d{14})_',
    },
    stack: 'ruby',
    use: 'new-file',
  },
];
