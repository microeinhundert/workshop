import { assert, describe, it } from '@effect/vitest';
import { Array, Result, Schema } from 'effect';

import { BRANCH_NAME_CONSTRUCTOR, PUSH_TARGET_CONSTRUCTOR } from '#src/features/git/lib/guard-constructors.ts';
import { JiraConfigSchema } from '#src/features/jira/model/jira-config.ts';
import { PullRequestOptionsSchema } from '#src/features/pull-request/model/pull-request-options.ts';
import { TrackerCapabilitiesSchema } from '#src/features/tracker/model/tracker-records.ts';
import { checkedRegExp, RegExpTextSchema, wrapped } from '#src/shared/model/regexp-text.ts';

/**
 * Decodes a regular expression as a configuration writes it.
 */
const decodeRegExpText = Schema.decodeUnknownResult(RegExpTextSchema);

/**
 * Decodes the capabilities a tracker reports.
 */
const decodeCapabilities = Schema.decodeUnknownResult(TrackerCapabilitiesSchema);

/**
 * Decodes the options of the pull request checks.
 */
const decodePullRequestOptions = Schema.decodeUnknownResult(PullRequestOptionsSchema);

/**
 * Decodes the Jira adapter's configuration.
 */
const decodeJiraConfig = Schema.decodeUnknownResult(JiraConfigSchema);

/**
 * Capabilities of a tracker whose patterns are the given ones.
 */
const capabilities = (keyPattern: string, createPatterns: readonly string[]) => {
  return {
    cli_write_patterns: [],
    create_patterns: createPatterns,
    issue_url_template: 'https://example.com/issues/{key}',
    key_pattern: keyPattern,
    mcp_write_tools: [],
    operations: [],
  };
};

/**
 * A Jira configuration whose key pattern and issue-creating command patterns are the given ones.
 */
const jiraConfig = (keyPattern: string, createPatterns: readonly string[]) => {
  return {
    credentials: {
      emailVariable: 'JIRA_EMAIL',
      tokenVariable: 'JIRA_TOKEN',
    },
    keyPattern,
    site: 'https://example.atlassian.net',
    writes: {
      cliPatterns: [],
      createPatterns,
      mcpTools: [],
    },
  };
};

describe('RegExpTextSchema', () => {
  it('reads a regular expression that compiles and refuses one that does not, or an empty one', () => {
    assert.deepStrictEqual(
      Array.map(['^release-', '(', ''], (text) => {
        return Result.isSuccess(decodeRegExpText(text));
      }),
      [true, false, false],
    );
  });

  it('makes the options of the git guards invalid when a pattern of theirs does not compile', () => {
    const refused = [
      BRANCH_NAME_CONSTRUCTOR.requireRule({
        slugPattern: '(',
      }),
      BRANCH_NAME_CONSTRUCTOR.requireRule({
        exempt: ['^release-', '['],
      }),
      BRANCH_NAME_CONSTRUCTOR.requireRule({
        copies: {
          worktreeSuffix: '-[0-9+$',
        },
      }),
      PUSH_TARGET_CONSTRUCTOR.requireRule({
        pullRequestHead: {
          keyPattern: '^(',
        },
      }),
    ];

    assert.deepStrictEqual(Array.map(refused, Result.isFailure), [true, true, true, true]);
    assert.isTrue(Result.isSuccess(BRANCH_NAME_CONSTRUCTOR.requireRule({})));
  });

  it('refuses a tracker capability, a Jira key pattern or a PR-body first line that does not compile', () => {
    const decoded = [
      Result.isSuccess(decodeCapabilities(capabilities('[A-Z]+-[0-9]+', ['gh issue create']))),
      Result.isSuccess(decodeCapabilities(capabilities('([A-Z]+-[0-9]+', []))),
      Result.isSuccess(decodeCapabilities(capabilities('[0-9]+', ['gh issue (create']))),
      Result.isSuccess(decodeJiraConfig(jiraConfig('[A-Z]+-[0-9]+', ['jira issue create']))),
      Result.isSuccess(decodeJiraConfig(jiraConfig('([A-Z]+-[0-9]+', []))),
      Result.isSuccess(decodeJiraConfig(jiraConfig('[A-Z]+-[0-9]+', ['jira issue (create']))),
      Result.isSuccess(
        decodePullRequestOptions({
          body: {
            firstLine: '^Closes {issue_url}$',
          },
        }),
      ),
      Result.isSuccess(
        decodePullRequestOptions({
          body: {
            firstLine: '^Closes ({issue_url}$',
          },
        }),
      ),
    ];

    assert.deepStrictEqual(decoded, [true, false, false, true, false, false, true, false]);
  });

  it('compiles a checked text wrapped in a group, which matches only what the group allows', () => {
    const whole = checkedRegExp(
      wrapped(RegExpTextSchema.make('[A-Z]+-[0-9]+'), (pattern) => {
        return `^(?:${pattern})$`;
      }),
    );

    assert.deepStrictEqual(
      Array.map(['ABC-12', 'ABC-12x', 'x ABC-12'], (text) => {
        return whole.test(text);
      }),
      [true, false, false],
    );
  });
});
