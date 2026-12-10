import { assert, describe, it } from '@effect/vitest';
import { DateTime, Option, Predicate } from 'effect';

import { changedPaths, latestLabeling, type OwnerApprovalFacts, ownerApprovalReasons, protectedChanges } from '#src/features/owner-approval/lib/owner-approval-reasons.ts';
import type { IssueEvent } from '#src/shared/model/github-records.ts';

/**
 * A moment of the cases, from its text.
 */
const at = (text: string) => {
  return Option.getOrThrow(DateTime.make(text));
};

/**
 * The protected globs of these cases.
 */
const PROTECTED = ['harness.config.ts', '.claude/settings.json', 'packages/agent-kit/data/**'];

/**
 * The facts of a pull request that changes a protected file and carries the label, set by the owner in the UI.
 */
const APPROVED: OwnerApprovalFacts = {
  changedPaths: ['harness.config.ts', 'README.md'],
  labeling: Option.some({
    actor: 'owner',
    appSlug: Option.none(),
  }),
  labelPresent: true,
  owner: 'owner',
  protectedGlobs: PROTECTED,
};

/**
 * A `labeled` event of the approval label, through a GitHub App where a slug is given.
 */
const labeled = (createdAt: string, login: string, slug?: string): IssueEvent => {
  return {
    actor: {
      login,
    },
    created_at: at(createdAt),
    event: 'labeled',
    label: {
      name: 'owner-approved',
    },
    performed_via_github_app: Predicate.isUndefined(slug)
      ? null
      : {
          slug,
        },
  };
};

describe('the owner approval', () => {
  it('counts a renamed file under both names', () => {
    assert.deepStrictEqual(changedPaths([{ filename: 'new.ts', previous_filename: 'old.ts' }, { filename: 'same.ts' }]), ['new.ts', 'old.ts', 'same.ts']);
  });

  it('passes a pull request that changes no protected path, labelled or not', () => {
    const facts = {
      ...APPROVED,
      changedPaths: ['README.md'],
      labeling: Option.none(),
      labelPresent: false,
    };

    assert.deepStrictEqual(ownerApprovalReasons(facts), []);
  });

  it('passes a protected change the owner labelled in the GitHub UI', () => {
    assert.deepStrictEqual(ownerApprovalReasons(APPROVED), []);
  });

  it('refuses a protected change without the label, naming each protected path and how to approve', () => {
    const facts = {
      ...APPROVED,
      changedPaths: ['harness.config.ts', '.claude/settings.json'],
      labeling: Option.none(),
      labelPresent: false,
    };

    const reasons = ownerApprovalReasons(facts);

    assert.lengthOf(reasons, 2);
    assert.include(reasons[0], 'harness.config.ts, .claude/settings.json');
    assert.include(reasons[1], 'owner-approved');
    assert.include(reasons[1], 'GitHub UI');
  });

  it('refuses a label that no labeled event explains', () => {
    const reasons = ownerApprovalReasons({
      ...APPROVED,
      labeling: Option.none(),
    });

    assert.lengthOf(reasons, 3);
    assert.include(reasons[1], 'no `labeled` event');
  });

  it('refuses a label set through a GitHub app, an agent session included', () => {
    const reasons = ownerApprovalReasons({
      ...APPROVED,
      labeling: Option.some({
        actor: 'owner',
        appSlug: Option.some('claude'),
      }),
    });

    assert.lengthOf(reasons, 3);
    assert.include(reasons[1], 'claude');
    assert.include(reasons[1], 'not an approval');
  });

  it('refuses a label set by another user than the owner', () => {
    const reasons = ownerApprovalReasons({
      ...APPROVED,
      labeling: Option.some({
        actor: 'someone',
        appSlug: Option.none(),
      }),
    });

    assert.lengthOf(reasons, 3);
    assert.include(reasons[1], 'someone');
    assert.include(reasons[1], 'owner');
  });

  it('names both faults of a label set by an app under another login', () => {
    const reasons = ownerApprovalReasons({
      ...APPROVED,
      labeling: Option.some({
        actor: 'someone',
        appSlug: Option.some('claude'),
      }),
    });

    assert.lengthOf(reasons, 4);
  });

  it('reads the most recent labeled event of the label, by time', () => {
    const events: readonly IssueEvent[] = [
      labeled('2026-01-02T00:00:00Z', 'owner'),
      labeled('2026-01-01T00:00:00Z', 'owner', 'claude'),
      {
        created_at: at('2026-01-03T00:00:00Z'),
        event: 'unlabeled',
        label: {
          name: 'owner-approved',
        },
      },
      {
        created_at: at('2026-01-04T00:00:00Z'),
        event: 'labeled',
        label: {
          name: 'other',
        },
      },
    ];

    assert.deepStrictEqual(
      latestLabeling(events, 'owner-approved'),
      Option.some({
        actor: 'owner',
        appSlug: Option.none(),
      }),
    );
  });

  it('reads the app of an event that went through one, and none where the label was never set', () => {
    assert.deepStrictEqual(
      latestLabeling([labeled('2026-01-01T00:00:00Z', 'owner', 'claude')], 'owner-approved'),
      Option.some({
        actor: 'owner',
        appSlug: Option.some('claude'),
      }),
    );
    assert.deepStrictEqual(latestLabeling([], 'owner-approved'), Option.none());
  });

  it('prefers the later event of equal times and reads a missing actor as empty', () => {
    const events: readonly IssueEvent[] = [
      labeled('2026-01-01T00:00:00Z', 'a'),
      {
        created_at: at('2026-01-01T00:00:00Z'),
        event: 'labeled',
        label: {
          name: 'owner-approved',
        },
      },
    ];

    assert.deepStrictEqual(
      latestLabeling(events, 'owner-approved'),
      Option.some({
        actor: '',
        appSlug: Option.none(),
      }),
    );
  });

  it('matches protected globs across segments and on dotfiles, and under either name of a renamed file', () => {
    const globs = ['.github/workflows/owner-approval.yml', 'packages/agent-kit/data/**', 'src/**/*.secret.ts'];
    const renamed = changedPaths([{ filename: 'docs/new.md', previous_filename: '.github/workflows/owner-approval.yml' }]);

    assert.deepStrictEqual(protectedChanges(['packages/agent-kit/data/deep/.hidden.json', 'packages/agent-kit/database.ts', 'src/a/b/x.secret.ts', 'src/x.ts', ...renamed], globs), [
      'packages/agent-kit/data/deep/.hidden.json',
      'src/a/b/x.secret.ts',
      '.github/workflows/owner-approval.yml',
    ]);
  });
});
