import { assert, describe, it } from '@effect/vitest';
import { Array, Result, Schema } from 'effect';

import { JiraConfigSchema } from '#src/features/jira/model/jira-config.ts';
import { NEW_FILE } from '#src/features/paths/lib/new-file-constructor.ts';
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

  it('makes the options of a Policy invalid when a pattern of theirs does not compile', () => {
    const decoded = Array.map(['^(\\d{14})_', '('], (nameRegex) => {
      return NEW_FILE.requireRule({
        glob: 'db/migrate/*.rb',
        nameRegex,
      });
    });

    assert.deepStrictEqual(Array.map(decoded, Result.isSuccess), [true, false]);
  });

  it('refuses a tracker capability or a Jira key pattern that does not compile', () => {
    const decoded = [
      Result.isSuccess(decodeCapabilities(capabilities('[A-Z]+-[0-9]+', ['gh issue create']))),
      Result.isSuccess(decodeCapabilities(capabilities('([A-Z]+-[0-9]+', []))),
      Result.isSuccess(decodeCapabilities(capabilities('[0-9]+', ['gh issue (create']))),
      Result.isSuccess(decodeJiraConfig(jiraConfig('[A-Z]+-[0-9]+', ['jira issue create']))),
      Result.isSuccess(decodeJiraConfig(jiraConfig('([A-Z]+-[0-9]+', []))),
      Result.isSuccess(decodeJiraConfig(jiraConfig('[A-Z]+-[0-9]+', ['jira issue (create']))),
    ];

    assert.deepStrictEqual(decoded, [true, false, false, true, false, false]);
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
