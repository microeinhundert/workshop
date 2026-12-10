// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PullRequestOptionsSchema } from '#src/features/pull-request/model/pull-request-options.ts';

/**
 * `pull-request` (P13): `{ "use": "pull-request", "id": "pull-request", "options": { "exists": {}, "currency": {},
 * "body": {} } }`, every section on by default and switched off with `false`. At a stop, every touched work branch with
 * commits beyond the branches it was cut from must have a pull request (or push to its worktree sibling's), and the
 * open pull request of each must be current; after `gh pr create` or `gh pr edit`, the body must open with the
 * configured first line. It fails open within 30 seconds of git and forge reads.
 */
export const PULL_REQUEST_CONSTRUCTOR = builtInConstructor({
  decide: ({ pullRequestRule }, options, entry) => {
    return pullRequestRule(options, entry);
  },
  failMode: 'open',
  matchers: Function.constant({
    events: ['PostToolUse', 'Stop'],
    tools: ['Bash'],
  }),
  name: 'pull-request',
  options: PullRequestOptionsSchema,
  rules: () => {
    return import('#src/features/pull-request/lib/pull-request-rule.ts');
  },
  timeout: Duration.seconds(30),
});
