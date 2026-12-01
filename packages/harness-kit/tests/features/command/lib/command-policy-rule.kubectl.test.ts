import { assert, layer } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { Array, Effect, MutableRef, Option, pipe, Predicate, type Schema, String } from 'effect';

import { COMMAND_PRESETS } from '#src/features/command/model/command-presets.ts';
import { decisionText, failed, kubectlInContext, screen, type ScreeningSetup, screenTags, scriptedMachine } from '#tests/helpers/command-screening.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The kubectl preset as an entry writes it.
 */
const KUBECTL: Schema.JsonObject = {
  preset: 'kubectl',
};

/**
 * The context of a stand-in development cluster.
 */
const DEV = 'dev-cluster';

/**
 * The items of a list of the kubectl preset.
 */
const presetItems = (list: 'allow' | 'deny'): readonly string[] => {
  const items = COMMAND_PRESETS.entries.kubectl[list] ?? [];

  if (Predicate.hasProperty(items, 'file')) {
    return [];
  }

  return items;
};

/**
 * The tags of the Decisions for each line, screened in the given setup.
 */
const tagsOf = (lines: readonly string[], setup: ScreeningSetup = {}) => {
  return screenTags(KUBECTL, lines, setup);
};

layer(SESSION_STATE_LAYER)('The kubectl preset', (it) => {
  it.effect('allows every allow verb and denies every deny verb in a development context', () => {
    return Effect.gen(function* () {
      const allowed = yield* tagsOf(
        Array.map(presetItems('allow'), (item) => {
          return `kubectl --context ${DEV} ${item}`;
        }),
      );

      const denied = yield* tagsOf(
        Array.map(presetItems('deny'), (item) => {
          return `kubectl --context ${DEV} ${item}`;
        }),
      );

      assert.deepStrictEqual([Array.dedupe(allowed), Array.dedupe(denied)], [['Allow'], ['Deny']]);
    });
  });

  it.effect('denies an unknown verb and names the override file in the fix', () => {
    return Effect.gen(function* () {
      const decision = yield* screen(KUBECTL, `kubectl --context ${DEV} frobnicate`, {
        environment: {
          HOME: '/home/someone',
        },
        override: {
          allowFile: '~/.config/harness/allow.txt',
        },
      });

      assert.include(decisionText(decision), 'kubectl frobnicate');
      assert.include(decisionText(decision), '/home/someone/.config/harness/allow.txt');
    });
  });

  it.effect('reads k as kubectl: k get passes and k delete is denied', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf([`k --context ${DEV} get pods`, `k --context ${DEV} delete pod web-1`]);

      assert.deepStrictEqual(tags, ['Allow', 'Deny']);
    });
  });

  it.effect('skips global flags and their values before the verb', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf([`kubectl --context ${DEV} -n web --kubeconfig /tmp/kc -v 4 get pods`, `kubectl -n web --context=${DEV} -o yaml delete pod web-1`]);

      assert.deepStrictEqual(tags, ['Allow', 'Deny']);
    });
  });

  it.effect('allows rollout status and denies rollout restart', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf([`kubectl --context ${DEV} rollout status deploy/web`, `kubectl --context ${DEV} rollout restart deploy/web`]);

      assert.deepStrictEqual(tags, ['Allow', 'Deny']);
    });
  });

  it.effect('finds the exec in get | grep && exec', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf([`kubectl --context ${DEV} get pods | grep web && kubectl --context ${DEV} exec -it web-1 -- sh`]);

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });

  it.effect('denies CI=1 sudo kubectl delete', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf([`CI=1 sudo kubectl --context ${DEV} delete pod web-1`]);

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });

  it.effect('lets a quoted mention of kubectl pass', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf(['echo "kubectl delete pod web-1"', 'git commit -m "guard kubectl exec"']);

      assert.deepStrictEqual(tags, ['Allow', 'Allow']);
    });
  });

  it.effect('denies a production context given by --context, also with = and after the verb', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf(['kubectl --context shop-prod get pods', 'kubectl --context=shop-prod get pods', 'kubectl get pods --context shop-prod']);

      assert.deepStrictEqual(tags, ['Deny', 'Deny', 'Deny']);
    });
  });

  it.effect('matches the production pattern prod anywhere in a context name', () => {
    return Effect.gen(function* () {
      const decision = yield* screen(KUBECTL, 'kubectl --context web-heartbeat-production get pods');

      assert.include(decisionText(decision), 'web-heartbeat-production` is a production context');
    });
  });

  it.effect('passes an explicit non-production context without running kubectl', () => {
    return Effect.gen(function* () {
      const machine = kubectlInContext('shop-prod');

      const tags = yield* tagsOf([`kubectl --context ${DEV} get pods`], {
        machine: machine.spawner,
      });

      assert.deepStrictEqual([tags, MutableRef.get(machine.runs)], [['Allow'], []]);
    });
  });

  it.effect('a production current context denies reads of kubectl and of a second CLI that reads it', () => {
    return Effect.gen(function* () {
      const machine = kubectlInContext('shop-prod');

      const kubectl = yield* screen(KUBECTL, 'kubectl get pods', {
        machine: machine.spawner,
      });

      const secondCli = yield* screen(
        {
          allow: ['logs'],
          context: {
            command: ['kubectl', 'config', 'current-context'],
          },
          default: 'deny',
          production: ['prod'],
          tool: 'opsctl',
        },
        'opsctl logs web',
        {
          machine: machine.spawner,
        },
      );

      assert.deepStrictEqual([kubectl._tag, secondCli._tag], ['Deny', 'Deny']);
    });
  });

  it.effect('passes kustomize and config current-context in a production context', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf(['kubectl kustomize overlays/prod', 'kubectl config current-context'], {
        machine: kubectlInContext('shop-prod').spawner,
      });

      assert.deepStrictEqual(tags, ['Allow', 'Allow']);
    });
  });

  it.effect('denies config use-context', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf(['kubectl config use-context shop-prod']);

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });

  it.effect('runs kubectl config current-context exactly once per line, passing --kubeconfig through', () => {
    return Effect.gen(function* () {
      const machine = kubectlInContext(DEV);

      const tags = yield* tagsOf(['kubectl --kubeconfig /tmp/kc get pods && kubectl --kubeconfig /tmp/kc describe pod web-1'], {
        machine: machine.spawner,
      });

      const runs = Array.map(MutableRef.get(machine.runs), ({ argv }) => {
        return argv;
      });

      assert.deepStrictEqual([tags, runs], [['Allow'], [['kubectl', '--kubeconfig', '/tmp/kc', 'config', 'current-context']]]);
    });
  });

  it.effect('runs nothing for a line without kubectl', () => {
    return Effect.gen(function* () {
      const machine = kubectlInContext(DEV);

      const tags = yield* tagsOf(['git status && ls -la'], {
        machine: machine.spawner,
      });

      assert.deepStrictEqual([tags, MutableRef.get(machine.runs)], [['Allow'], []]);
    });
  });

  it.effect('denies when the current context cannot be told: kubectl fails or is missing', () => {
    return Effect.gen(function* () {
      const failing = scriptedMachine(() => {
        return Option.some(failed(1));
      });

      const whenFailing = yield* tagsOf(['kubectl get pods'], {
        machine: failing.spawner,
      });

      const whenMissing = yield* tagsOf(['kubectl get pods']);

      assert.deepStrictEqual([whenFailing, whenMissing], [['Deny'], ['Deny']]);
    });
  });

  it.effect('passes an explicit context even where detection would fail', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf([`kubectl get pods --context=${DEV}`]);

      assert.deepStrictEqual(tags, ['Allow']);
    });
  });

  it.effect('reads the deny verb on the second line of a command', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf([`kubectl --context ${DEV} get pods\nkubectl --context ${DEV} delete pod web-1`, 'ls\ngit status']);

      assert.deepStrictEqual(tags, ['Deny', 'Allow']);
    });
  });

  it.effect('a line the parser cannot read completely is matched on its raw text too, and the refusal says so', () => {
    return Effect.gen(function* () {
      const decision = yield* screen(KUBECTL, `kubectl --context ${DEV} get pods; echo "unterminated; kubectl --context ${DEV} delete pod web-1`);

      assert.include(decisionText(decision), 'could not be read completely');
      assertTrue(pipe(decisionText(decision), String.includes('delete')));
    });
  });

  it.effect('does not read a quoted heredoc body as commands in a line the parser cannot read completely', () => {
    return Effect.gen(function* () {
      const decision = yield* screen(KUBECTL, `cat <<'EOF'\nkubectl --context ${DEV} delete pod web-1\nEOF\necho "unterminated`);

      assert.strictEqual(decision._tag, 'Allow');
    });
  });
});
