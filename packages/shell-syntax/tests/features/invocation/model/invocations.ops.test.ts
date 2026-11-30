import { assert, describe, it } from '@effect/vitest';
import { Array, pipe, String } from 'effect';

import { summarize } from '#tests/helpers/invocation-summary.ts';

/**
 * The command lines a text runs, as `displayCommand` writes them.
 */
const commandsOf = (source: string) => {
  return Array.map(summarize(source), ({ command }) => {
    return command;
  });
};

/**
 * Whether a text runs a command that starts with some words, alone or in a pipe.
 */
const runs = (source: string, start: string) => {
  return Array.some(commandsOf(source), (command) => {
    return pipe(
      command,
      String.split(/ \|&? /u),
      Array.some((part) => {
        return pipe(part, String.startsWith(start));
      }),
    );
  });
};

/**
 * Whether a text runs `k apply`, `kubectl apply` or `argocd`.
 */
const runsApplyOrArgocd = (source: string) => {
  return Array.some(['k apply', 'kubectl apply', 'argocd'], (start) => {
    return runs(source, start);
  });
};

describe('invocations: the cluster-CLI guard cases (guard-kubectl)', () => {
  it('finds the exec after `get | grep &&`', () => {
    assert.deepStrictEqual(commandsOf('kubectl get pods | grep api && kubectl exec -it api -- sh'), ['kubectl get pods | grep api', 'kubectl exec -it api -- sh']);
  });

  it('finds `CI=1 sudo kubectl delete`', () => {
    assert.isTrue(runs('CI=1 sudo kubectl delete pod x', 'kubectl delete'));
  });

  it.each([
    {
      source: 'echo "kubectl delete pod x"',
    },
    {
      source: 'git commit -m "guard kubectl exec"',
    },
  ])('runs no kubectl for a quoted mention: $source', ({ source }) => {
    assert.isFalse(runs(source, 'kubectl'));
  });

  it.each([
    {
      source: 'kubectl apply -f x.yaml',
      start: 'kubectl apply',
    },
    {
      source: 'k apply -k overlays/stage',
      start: 'k apply',
    },
    {
      source: 'sh -c "kubectl apply -f x"',
      start: 'kubectl apply',
    },
    {
      source: 'ls | xargs kubectl -n happy apply -f',
      start: 'kubectl -n happy apply',
    },
    {
      source: 'kubectl --context stage apply -f x',
      start: 'kubectl --context stage apply',
    },
    {
      source: 'echo "$(kubectl apply -f x)"',
      start: 'kubectl apply',
    },
    {
      source: 'bash <<EOF\nkubectl apply -f x\nEOF',
      start: 'kubectl apply',
    },
    {
      source: 'cat <<EOF | /bin/sh\nkubectl apply -f x\nEOF',
      start: 'kubectl apply',
    },
    {
      source: '/bin/bash <<EOF\nkubectl apply -f x\nEOF',
      start: 'kubectl apply',
    },
    {
      source: globalThis.String.raw`bash -c $'kubectl apply\t-f x'`,
      start: 'kubectl apply',
    },
    {
      source: 'ssh bastion kubectl apply -f x',
      start: 'kubectl apply',
    },
    {
      source: 'watch kubectl apply -f x',
      start: 'kubectl apply',
    },
    {
      source: 'echo "kubectl apply -f x" | sh',
      start: 'kubectl apply',
    },
    {
      source: 'echo "kubectl apply -f x" | sudo /bin/bash',
      start: 'kubectl apply',
    },
    {
      source: 'bash <(echo kubectl apply -f x)',
      start: 'kubectl apply',
    },
    {
      source: 'bash <<< "kubectl apply -f x"',
      start: 'kubectl apply',
    },
    {
      source: 'timeout 5 "k apply"',
      start: "'k apply'",
    },
    {
      source: 'bash -c "argocd login cd.example.test"',
      start: 'argocd login',
    },
  ])('finds the apply or argocd command of $source', ({ source, start }) => {
    assert.isTrue(runs(source, start));
  });

  it.each([
    {
      source: `awk '{ for (k in t) print k }' file`,
    },
    {
      source: 'echo "k apply"',
    },
    {
      source: 'cat <<EOF\nk apply -f x\nEOF',
    },
    {
      source: 'ls argocd-apps',
    },
    {
      source: 'git add argocd/apps/x.yaml',
    },
    {
      source: 'git diff -- argocd/',
    },
  ])('runs no apply and no argocd for $source', ({ source }) => {
    assert.isFalse(runsApplyOrArgocd(source));
  });
});
