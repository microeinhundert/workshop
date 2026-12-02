import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, MutableRef, type Schema } from 'effect';

import { kubectlInContext, type ScreeningSetup, screenTags } from '#tests/helpers/command-screening.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The read commands of the stand-in second cluster CLI.
 */
const OPSCTL_ALLOW = ['configmap', 'ingress', 'logs', 'pod list', 'pod logs'];

/**
 * The commands of the stand-in second cluster CLI that change a cluster or read its secrets.
 */
const OPSCTL_DENY = ['compare', 'context switch', 'debug', 'download', 'maintenance', 'namespace switch', 'pod connect', 'pod port-forward', 'pod sh', 'restart', 'secret', 'shell', 'upload'];

/**
 * A stand-in second cluster CLI, `opsctl`: its cluster commands sit under `k8s` (or a short alias), and it reads its
 * context from kubectl.
 */
const OPSCTL: Schema.JsonObject = {
  allow: OPSCTL_ALLOW,
  context: {
    command: ['kubectl', 'config', 'current-context'],
  },
  default: 'deny',
  deny: OPSCTL_DENY,
  globalValueFlags: ['-c', '--config'],
  local: ['context show'],
  production: ['prod'],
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
};

/**
 * The tags of the Decisions for each line, screened in the given setup.
 */
const tagsOf = (lines: readonly string[], setup: ScreeningSetup) => {
  return screenTags(OPSCTL, lines, setup);
};

/**
 * A development cluster, where reads pass.
 */
const inDevelopment = () => {
  return {
    machine: kubectlInContext('dev-cluster').spawner,
  };
};

layer(SESSION_STATE_LAYER)('A second cluster CLI', (it) => {
  it.effect('allows every allow entry and denies every deny entry under k8s', () => {
    return Effect.gen(function* () {
      const allowed = yield* tagsOf(
        Array.map(OPSCTL_ALLOW, (item) => {
          return `opsctl k8s ${item}`;
        }),
        inDevelopment(),
      );

      const denied = yield* tagsOf(
        Array.map(OPSCTL_DENY, (item) => {
          return `opsctl k8s ${item}`;
        }),
        inDevelopment(),
      );

      assert.deepStrictEqual([Array.dedupe(allowed), Array.dedupe(denied)], [['Allow'], ['Deny']]);
    });
  });

  it.effect('expands an alias: opsctl kl passes', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf(['opsctl kl web'], inDevelopment());

      assert.deepStrictEqual(tags, ['Allow']);
    });
  });

  it.effect('denies opsctl kr and opsctl ksh', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf(['opsctl kr web', 'opsctl ksh web'], inDevelopment());

      assert.deepStrictEqual(tags, ['Deny', 'Deny']);
    });
  });

  it.effect('skips a global flag before k8s: opsctl -v k8s pod logs passes', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf(['opsctl -v k8s pod logs web-1', 'opsctl -c ops.yaml k8s pod logs web-1'], inDevelopment());

      assert.deepStrictEqual(tags, ['Allow', 'Allow']);
    });
  });

  it.effect('denies a bare opsctl k8s pod as unknown', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf(['opsctl k8s pod'], inDevelopment());

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });

  it.effect('ignores an opsctl command outside k8s, without looking the context up', () => {
    return Effect.gen(function* () {
      const machine = kubectlInContext('shop-prod');

      const tags = yield* tagsOf(['opsctl gem update'], {
        machine: machine.spawner,
      });

      assert.deepStrictEqual([tags, MutableRef.get(machine.runs)], [['Allow'], []]);
    });
  });

  it.effect('denies reads in a production context', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf(['opsctl kl web', 'opsctl k8s context show'], {
        machine: kubectlInContext('shop-prod').spawner,
      });

      assert.deepStrictEqual(tags, ['Deny', 'Allow']);
    });
  });

  it.effect('an override of opsctl namespace list allows opsctl kn list, while kn switch stays denied', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'home/allow.txt': 'opsctl namespace list\nopsctl restart\n',
      });

      const setup: ScreeningSetup = {
        cwd: `${folder}/project`,
        environment: {
          HOME: `${folder}/home`,
        },
        machine: kubectlInContext('dev-cluster').spawner,
        override: {
          allowFile: '~/allow.txt',
        },
      };

      const tags = yield* tagsOf(['opsctl kn list', 'opsctl kn switch web'], setup);

      assert.deepStrictEqual(tags, ['Allow', 'Deny']);
    });
  });

  it.effect('an override that lists opsctl restart leaves it denied', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'home/allow.txt': 'opsctl restart\n',
      });

      const tags = yield* tagsOf(['opsctl kr web'], {
        cwd: `${folder}/project`,
        environment: {
          HOME: `${folder}/home`,
        },
        machine: kubectlInContext('dev-cluster').spawner,
        override: {
          allowFile: '~/allow.txt',
        },
      });

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });
});
