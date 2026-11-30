import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { kubectlInContext, screen, type ScreeningSetup, screenTags } from '#tests/helpers/command-screening.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A development cluster's context, where every read and every override would pass.
 */
const DEV_SETUP: ScreeningSetup = {
  machine: kubectlInContext('dev-cluster').spawner,
};

/**
 * The tags of the Decisions of a preset for each line.
 */
const tagsOf = (preset: 'argocd' | 'kubectl', lines: readonly string[]) => {
  return screenTags(
    {
      preset,
    },
    lines,
    DEV_SETUP,
  );
};

layer(SESSION_STATE_LAYER)('Always-denied tokens', (it) => {
  it.effect('denies kubectl apply -f and k apply -k in a development context', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('kubectl', ['kubectl apply -f web.yaml', 'k apply -k overlays/dev']);

      assert.deepStrictEqual(tags, ['Deny', 'Deny']);
    });
  });

  it.effect('denies apply inside sh -c', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('kubectl', ['sh -c "kubectl apply -f web.yaml"']);

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });

  it.effect('denies apply behind xargs with flags and values before it', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('kubectl', ['ls *.yaml | xargs kubectl -n web apply -f']);

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });

  it.effect('denies apply after an explicit context', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('kubectl', ['kubectl --context dev-cluster apply -f web.yaml']);

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });

  it.effect('denies apply inside a command substitution', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('kubectl', ['echo "$(kubectl apply -f web.yaml)"']);

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });

  it.effect('denies apply in a heredoc a shell reads: bash <<EOF, cat <<EOF | /bin/sh and /bin/bash <<EOF', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('kubectl', ['bash <<EOF\nkubectl apply -f web.yaml\nEOF', 'cat <<EOF | /bin/sh\nkubectl apply -f web.yaml\nEOF', '/bin/bash <<EOF\nkubectl apply -f web.yaml\nEOF']);

      assert.deepStrictEqual(tags, ['Deny', 'Deny', 'Deny']);
    });
  });

  it.effect('denies a heredoc line that starts with k apply', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('kubectl', ["sh <<'EOF'\nk apply -k overlays/dev\nEOF"]);

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });

  it.effect("denies apply inside bash -c $'…'", () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('kubectl', ["bash -c $'kubectl apply -f web.yaml'"]);

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });

  it.effect('denies apply behind ssh, watch, | sh, | sudo /bin/bash, bash <(…) and bash <<<', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('kubectl', [
        'ssh bastion kubectl apply -f web.yaml',
        'watch kubectl apply -f web.yaml',
        'echo "k apply -f web.yaml" | sh',
        'echo "k apply -f web.yaml" | sudo /bin/bash',
        'bash <(echo k apply -f web.yaml)',
        'bash <<< "k apply -f web.yaml"',
      ]);

      assert.deepStrictEqual(Array.dedupe(tags), ['Deny']);
    });
  });

  it.effect('ignores the context and the override: apply is denied with an override that lists it', () => {
    return Effect.gen(function* () {
      const decision = yield* screen(
        {
          allow: ['apply'],
          alwaysDenyTokens: [
            {
              token: 'apply',
            },
          ],
          context: {
            unknown: 'dev-cluster',
          },
          production: ['prod'],
          tool: 'kubectl',
        },
        'kubectl apply -f web.yaml',
      );

      assert.strictEqual(decision._tag, 'Deny');
    });
  });

  it.effect('does not mistake an awk program, a quoted mention or a quoted heredoc for apply', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('kubectl', ["awk '{ for (k in t) print k }' apply.log", 'echo "k apply"', 'cat <<EOF\nk apply -f web.yaml\nEOF']);

      assert.deepStrictEqual(tags, ['Allow', 'Allow', 'Allow']);
    });
  });

  it.effect('denies argocd wherever it runs or is named as a word: argocd app sync, echo "argocd app list", bash -c "argocd login"', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('argocd', ['argocd app sync web', 'echo "argocd app list"', 'bash -c "argocd login cd.example.test"']);

      assert.deepStrictEqual(tags, ['Deny', 'Deny', 'Deny']);
    });
  });

  it.effect('allows paths and names that hold argocd: argocd-apps, argocd/apps/x.yaml, argocd/, argocd/overlays', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('argocd', ['ls argocd-apps', 'git add argocd/apps/x.yaml', 'git diff -- argocd/', 'ls argocd/overlays']);

      assert.deepStrictEqual(tags, ['Allow', 'Allow', 'Allow', 'Allow']);
    });
  });
});
