// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import type { PermissionRule } from '#src/features/permissions/model/native-permissions.ts';

/**
 * Deny rules for git and GitHub commands a session cannot take back: discarding uncommitted work (`reset --hard`,
 * `checkout [<tree-ish>] -- <paths>`, `checkout .`, `checkout -f`, `switch -f` and `--discard-changes`, `restore`,
 * `clean`), dropping stash entries (`drop`, `clear`, and `pop`, which drops the entry it applies and takes the top one,
 * whichever worktree stashed it, since every worktree shares one stash), rewriting a pushed branch (`--force`, a `+`
 * refspec, `--mirror`), running a commit or push around the repository's git hooks, and merging a pull request or
 * turning on its auto-merge (`gh pr merge`, the REST endpoints `pulls/<n>/merge` and `pulls/<n>/auto_merge`, the
 * GraphQL mutations). `git stash apply <entry>` keeps the entry and stays allowed. A call that only reads a pull
 * request, its `merged` field included, matches none of them. Spread it into `permissions.deny`.
 *
 * A Bash rule matches the command's text only: `sh -c 'git clean -fd'` or `git -C . clean -fd` does not match and goes
 * to auto mode's classifier, which refuses those by default; the sandbox, branch protection and CI cover the rest.
 */
export const GIT_SAFETY: readonly PermissionRule[] = [
  'Bash(git reset --hard*)',
  'Bash(git checkout -- *)',
  'Bash(git checkout * -- *)',
  'Bash(git checkout .)',
  'Bash(git checkout -f*)',
  'Bash(git checkout --force*)',
  'Bash(git checkout * --force*)',
  'Bash(git switch --discard-changes*)',
  'Bash(git switch * --discard-changes*)',
  'Bash(git switch -f*)',
  'Bash(git switch --force*)',
  'Bash(git restore *)',
  'Bash(git clean *)',
  'Bash(git stash drop*)',
  'Bash(git stash clear*)',
  'Bash(git stash pop*)',
  'Bash(git push --force*)',
  'Bash(git push -f*)',
  'Bash(git push * --force*)',
  'Bash(git push * -f*)',
  'Bash(git push * +*)',
  'Bash(git push --mirror*)',
  'Bash(git push * --mirror*)',
  'Bash(git push --no-verify*)',
  'Bash(git push * --no-verify*)',
  'Bash(git commit --no-verify*)',
  'Bash(git commit * --no-verify*)',
  'Bash(gh pr merge*)',
  'Bash(gh api *pulls/*/merge*)',
  'Bash(gh api *pulls/*/auto_merge*)',
  'Bash(gh api graphql *mergePullRequest*)',
  'Bash(gh api graphql *enablePullRequestAutoMerge*)',
];

/**
 * Deny rules that keep `kubectl` to reading: every verb that changes a cluster, and `exec`, `cp`, `port-forward` and
 * `proxy`, which reach into it.
 */
export const KUBECTL_READ_ONLY: readonly PermissionRule[] = [
  'Bash(kubectl annotate*)',
  'Bash(kubectl apply*)',
  'Bash(kubectl autoscale*)',
  'Bash(kubectl cordon*)',
  'Bash(kubectl cp*)',
  'Bash(kubectl create*)',
  'Bash(kubectl delete*)',
  'Bash(kubectl drain*)',
  'Bash(kubectl edit*)',
  'Bash(kubectl exec*)',
  'Bash(kubectl expose*)',
  'Bash(kubectl label*)',
  'Bash(kubectl patch*)',
  'Bash(kubectl port-forward*)',
  'Bash(kubectl proxy*)',
  'Bash(kubectl replace*)',
  'Bash(kubectl rollout restart*)',
  'Bash(kubectl rollout undo*)',
  'Bash(kubectl run*)',
  'Bash(kubectl scale*)',
  'Bash(kubectl set*)',
  'Bash(kubectl taint*)',
  'Bash(kubectl uncordon*)',
];

/**
 * Deny rules for the `helm` commands that change a cluster.
 */
export const HELM_READ_ONLY: readonly PermissionRule[] = ['Bash(helm install*)', 'Bash(helm upgrade*)', 'Bash(helm uninstall*)', 'Bash(helm delete*)', 'Bash(helm rollback*)'];

/**
 * Deny rules for the `argocd` commands that change an application.
 */
export const ARGOCD_READ_ONLY: readonly PermissionRule[] = ['Bash(argocd app create*)', 'Bash(argocd app delete*)', 'Bash(argocd app patch*)', 'Bash(argocd app rollback*)', 'Bash(argocd app set*)', 'Bash(argocd app sync*)', 'Bash(argocd app terminate-op*)'];

/**
 * Deny rules for the database tasks of Rails, Prisma and Django that drop, reset or reload a database.
 */
export const DATABASE_RESETS: readonly PermissionRule[] = [
  'Bash(bin/rails db:drop*)',
  'Bash(bin/rails db:reset*)',
  'Bash(bin/rails db:schema:load*)',
  'Bash(bin/rails db:purge*)',
  'Bash(bundle exec rails db:drop*)',
  'Bash(bundle exec rails db:reset*)',
  'Bash(bundle exec rails db:schema:load*)',
  'Bash(bundle exec rails db:purge*)',
  'Bash(rails db:drop*)',
  'Bash(rails db:reset*)',
  'Bash(rails db:schema:load*)',
  'Bash(rails db:purge*)',
  'Bash(npx prisma migrate reset*)',
  'Bash(npx prisma db push --force-reset*)',
  'Bash(prisma migrate reset*)',
  'Bash(prisma db push --force-reset*)',
  'Bash(python manage.py flush*)',
  'Bash(python manage.py reset_db*)',
  'Bash(python3 manage.py flush*)',
  'Bash(python3 manage.py reset_db*)',
];

/**
 * Deny rules for publishing a package from the session: `npm`, `pnpm`, `yarn` and `bun`.
 */
export const PUBLISHING: readonly PermissionRule[] = ['Bash(npm publish*)', 'Bash(pnpm publish*)', 'Bash(yarn publish*)', 'Bash(yarn npm publish*)', 'Bash(bun publish*)'];

/**
 * Every permission preset by the name the package exports it under, as the reference lists them.
 */
export const PERMISSION_PRESETS = {
  ARGOCD_READ_ONLY,
  DATABASE_RESETS,
  GIT_SAFETY,
  HELM_READ_ONLY,
  KUBECTL_READ_ONLY,
  PUBLISHING,
};
