import type { HarnessConfigInput } from '@microeinhundert/harness-kit';

import { PRODUCTION_CONTEXTS } from './stand-ins.ts';

/**
 * The command tables (P4): the cluster CLIs read-only, and nothing but local commands in a production context; no
 * deploy-tool command; no task that drops or reloads the database, even when the guard cannot run; the repository's
 * package manager only. A person may allow a cluster command for themselves in their allow file.
 */
export const COMMAND_POLICIES: HarnessConfigInput['policies'] = [
  {
    id: 'kubectl',
    options: {
      preset: 'kubectl',
      production: PRODUCTION_CONTEXTS,
    },
    override: {
      allowFile: '~/.config/harness/kubectl-allow.txt',
    },
    stack: 'kustomize',
    use: 'command-policy',
  },
  {
    // The second cluster CLI: its cluster commands sit under `k8s` (or a short alias), and it reads its context from
    // kubectl.
    id: 'opsctl',
    options: {
      allow: ['configmap', 'ingress', 'logs', 'pod list', 'pod logs'],
      context: {
        command: ['kubectl', 'config', 'current-context'],
      },
      default: 'deny',
      deny: ['compare', 'context switch', 'debug', 'download', 'maintenance', 'namespace switch', 'pod connect', 'pod port-forward', 'pod sh', 'restart', 'secret', 'shell', 'upload'],
      globalValueFlags: ['-c', '--config'],
      local: ['context show'],
      production: PRODUCTION_CONTEXTS,
      subcommandAliases: {
        kc: 'k8s context',
        kcm: 'k8s configmap',
        kcomp: 'k8s compare',
        kd: 'k8s download',
        ki: 'k8s ingress',
        kl: 'k8s logs',
        km: 'k8s maintenance',
        kn: 'k8s namespace',
        kp: 'k8s pod',
        kr: 'k8s restart',
        ks: 'k8s secret',
        ksh: 'k8s shell',
        ku: 'k8s upload',
      },
      subcommandPrefix: ['k8s'],
      tool: 'opsctl',
    },
    override: {
      allowFile: '~/.config/harness/opsctl-allow.txt',
    },
    stack: 'kustomize',
    use: 'command-policy',
  },
  {
    id: 'argocd',
    options: {
      preset: 'argocd',
    },
    stack: 'kustomize',
    use: 'command-policy',
  },
  {
    failMode: 'closed',
    id: 'database-tasks',
    options: {
      preset: 'rails-db',
    },
    stack: 'ruby',
    use: 'command-policy',
  },
  {
    id: 'package-manager',
    options: {
      message: 'This repository uses pnpm: run the command with pnpm.',
      packageManager: 'pnpm',
      preset: 'package-manager',
    },
    stack: 'node',
    use: 'command-policy',
  },
];
