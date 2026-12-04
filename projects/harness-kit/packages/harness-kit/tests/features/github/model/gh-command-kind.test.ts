import { assert, describe, it } from '@effect/vitest';

import { ghCommandKind } from '#src/features/github/model/gh-command-kind.ts';

describe('gh command kind', () => {
  it.each([
    {
      argv: ['gh', 'pr', 'view'],
    },
    {
      argv: ['gh', 'pr', 'diff', '12'],
    },
    {
      argv: ['gh', 'pr', 'checks'],
    },
    {
      argv: ['gh', 'pr', 'list'],
    },
    {
      argv: ['gh', 'pr', 'status'],
    },
    {
      argv: ['gh', 'pr', '-R', 'acme/app', 'view'],
    },
    {
      argv: ['gh', 'pr'],
    },
    {
      argv: ['gh', 'api', 'repos/acme/app/pulls/3'],
    },
    {
      argv: ['gh', 'api', '-X', 'GET', 'repos/acme/app/pulls', '-f', 'per_page=100'],
    },
    {
      argv: ['gh', 'api', 'graphql', '-f', 'query=query { viewer { login } }'],
    },
    {
      argv: ['gh', 'issue', 'list'],
    },
    {
      argv: ['gh', 'run', 'watch'],
    },
    {
      argv: ['/usr/local/bin/gh', 'search', 'issues', 'flaky'],
    },
    {
      argv: ['gh', '--version'],
    },
  ])('reads with $argv', ({ argv }) => {
    assert.strictEqual(ghCommandKind(argv), 'read');
  });

  it.each([
    {
      argv: ['gh', 'pr', 'ready', '12'],
    },
    {
      argv: ['gh', 'pr', 'edit', '--body-file', 'body.md'],
    },
    {
      argv: ['gh', 'pr', 'close'],
    },
    {
      argv: ['gh', 'pr', 'reopen'],
    },
    {
      argv: ['gh', 'pr', 'comment', '-b', 'Done.'],
    },
    {
      argv: ['gh', 'pr', 'create', '--draft'],
    },
    {
      argv: ['gh', 'pr', 'checkout', '3'],
    },
    {
      argv: ['gh', 'pr', 'review', '--comment', '-b', 'Looks fine.'],
    },
    {
      argv: ['gh', 'pr', '-R', 'acme/app', 'ready'],
    },
    {
      argv: ['gh', 'pr', '--repo=acme/app', 'ready'],
    },
    {
      argv: ['gh', 'pr', '-R', 'ready'],
    },
    {
      argv: ['gh', 'api', '-XPATCH', 'repos/acme/app/pulls/3'],
    },
    {
      argv: ['gh', 'api', "--method='PUT'", 'repos/acme/app/topics'],
    },
    {
      argv: ['gh', 'api', '--method', 'DELETE', 'repos/acme/app/labels/bug'],
    },
    {
      argv: ['gh', 'api', 'repos/acme/app/issues/3/comments', '-fbody=x'],
    },
    {
      argv: ['gh', 'api', 'repos/acme/app/issues', '--input', 'body.json'],
    },
    {
      argv: ['gh', 'api', 'repos/acme/app/issues/3/comments', '-f', 'body=fix graphql bug'],
    },
    {
      argv: ['gh', 'api', '-H', 'X: graphql', 'repos/acme/app/issues/3/comments', '-f', 'body=x'],
    },
    {
      argv: ['gh', 'api', 'graphql', '-f', 'query=mutation { addComment(input: {}) { clientMutationId } }'],
    },
    {
      argv: ['gh', 'api', 'repos/acme/app/pulls/3/reviews/99/events', '-f', 'event=REQUEST_CHANGES'],
    },
    {
      argv: ['gh', 'api', 'repos/acme/app/pulls/$PR/reviews/99/events', '-f', 'event=COMMENT'],
    },
    {
      argv: ['gh', 'issue', 'create', '--title', 'Flaky test'],
    },
    {
      argv: ['gh', 'repo', 'delete', 'acme/app'],
    },
  ])('writes with $argv', ({ argv }) => {
    assert.strictEqual(ghCommandKind(argv), 'write');
  });

  it.each([
    {
      argv: ['gh', 'pr', 'merge', '--squash'],
    },
    {
      argv: ['gh', 'pr', '--repo', 'acme/app', 'merge', '3'],
    },
    {
      argv: ['gh', 'api', '-X', 'PUT', 'repos/acme/app/pulls/3/merge'],
    },
    {
      argv: ['gh', 'api', '-X', 'PUT', 'repos/acme/app/pulls/$PR/merge'],
    },
    {
      argv: ['gh', 'api', '-X', 'PUT', 'repos/acme/app/pulls/$(gh pr view --json number -q .number)/merge'],
    },
    {
      argv: ['gh', 'api', 'graphql', '-f', 'query=mutation { mergePullRequest(input: {pullRequestId: "x"}) { clientMutationId } }'],
    },
  ])('merges with $argv', ({ argv }) => {
    assert.strictEqual(ghCommandKind(argv), 'merge');
  });

  it.each([
    {
      argv: ['gh', 'pr', 'review', '--approve'],
    },
    {
      argv: ['gh', 'pr', 'review', '3', '-a'],
    },
    {
      argv: ['gh', 'api', '-X', 'POST', 'repos/acme/app/pulls/3/reviews', '-f', 'event=APPROVE'],
    },
    {
      argv: ['gh', 'api', 'repos/acme/app/pulls/3/reviews/99/events', '-f', 'event=APPROVE'],
    },
    {
      argv: ['gh', 'api', 'repos/acme/app/pulls/$PR/reviews', '-f', 'event=APPROVE'],
    },
    {
      argv: ['gh', 'api', 'repos/acme/app/pulls/$PR/reviews/$ID/events', '-f', 'event=APPROVE'],
    },
    {
      argv: ['gh', 'api', 'repos/acme/app/pulls/3/reviews/99/events', '-f', 'event=$EVENT'],
    },
    {
      argv: ['gh', 'api', 'repos/acme/app/pulls/3/reviews/99/events', '--input', 'event.json'],
    },
    {
      argv: ['gh', 'api', 'graphql', '-f', 'query=mutation { addPullRequestReview(input: {event: APPROVE}) { clientMutationId } }'],
    },
  ])('approves with $argv', ({ argv }) => {
    assert.strictEqual(ghCommandKind(argv), 'approve');
  });

  it.each([
    {
      argv: ['gh', 'api', 'graphql', '-F', 'query=@mutation.graphql'],
    },
    {
      argv: ['gh', 'api', 'graphql', '--input', 'query.json'],
    },
    {
      argv: ['gh', 'api', 'graphql', '-f', 'query=mutation $Q'],
    },
  ])('cannot read $argv', ({ argv }) => {
    assert.strictEqual(ghCommandKind(argv), 'unreadable');
  });

  it.each([
    {
      argv: ['git', 'push'],
    },
    {
      argv: ['echo', 'gh', 'pr', 'merge'],
    },
    {
      argv: [],
    },
  ])('does not touch GitHub with $argv', ({ argv }) => {
    assert.strictEqual(ghCommandKind(argv), 'none');
  });
});
