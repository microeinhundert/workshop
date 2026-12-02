import { assert, describe, it } from '@effect/vitest';
import { Array, ConfigProvider, Context, Effect, Layer, pipe, String } from 'effect';
import { Base64 } from 'effect/encoding';
import { HttpClient } from 'effect/http';

import { jiraTrackerLayer } from '#src/features/jira/lib/jira-tracker.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { OperationNameSchema } from '#src/shared/model/protocol-message.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';
import { jiraWithRecordings, recordedJira, type Recording, sentAt, TEST_CONFIG, TEST_EMAIL, TEST_TOKEN } from '#tests/helpers/jira-http.ts';
import { ISSUE_T12, UNAUTHORIZED } from '#tests/helpers/jira-recordings.ts';

/**
 * The stand-in environment with the account's email address and its token.
 */
const SIGNED_IN = {
  TEST_JIRA_EMAIL: TEST_EMAIL,
  TEST_JIRA_TOKEN: TEST_TOKEN,
};

/**
 * The stand-in environment with the account's email address and no token.
 */
const NO_TOKEN = {
  TEST_JIRA_EMAIL: TEST_EMAIL,
};

/**
 * The Jira tracker built by its layer on a stand-in Jira with the given recordings and environment; with the requests
 * it sent.
 */
const trackerFromLayer = Effect.fnUntraced(function* (recordings: readonly Recording[], environment: { readonly [Name in string]: string }) {
  const jira = yield* recordedJira(recordings);

  const dependencies = Layer.mergeAll(
    Layer.succeed(HttpClient.HttpClient, jira.client),
    ConfigProvider.layer(
      ConfigProvider.fromEnv({
        env: environment,
      }),
    ),
  );

  const services = yield* jiraTrackerLayer(TEST_CONFIG).pipe(Layer.provide(dependencies), Layer.build);

  return {
    sent: jira.sent,
    tracker: Context.get(services, Tracker),
  };
});

/**
 * Reading issue T-12.
 */
const T12 = {
  fields: [],
  key: 'T-12',
};

describe('Jira tracker', () => {
  it.effect('capabilities report the operations, the key pattern, the issue URL and what counts as a write, from the configuration', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([]);

      const capabilities = yield* tracker.capabilities({});

      assert.deepStrictEqual(capabilities, {
        cliWritePatterns: [RegExpTextSchema.make(globalThis.String.raw`\bjira issue (create|edit|move)\b`)],
        createPatterns: [RegExpTextSchema.make(globalThis.String.raw`\bjira issue create\b`)],
        issueUrlTemplate: 'https://example.atlassian.net/browse/{key}',
        keyPattern: RegExpTextSchema.make('[A-Z][A-Z0-9]*-[0-9]+'),
        mcpWriteTools: ['mcp__atlassian__editJiraIssue'],
        operations: Array.map(['capabilities', 'get_issue', 'search', 'count', 'children', 'create_issue', 'find_recent', 'get_comments', 'update', 'transition', 'link', 'rank', 'active_sprint', 'fields', 'whoami'], (name) => {
          return OperationNameSchema.make(name);
        }),
      });
    });
  });

  it.effect('the token reaches Jira in the Authorization header alone, never the URL or the body', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* trackerFromLayer(
        [
          {
            body: ISSUE_T12,
            method: 'GET',
            path: '/rest/api/3/issue/T-12',
            status: 200,
          },
        ],
        SIGNED_IN,
      );

      const issue = yield* tracker.getIssue(T12);
      const request = yield* sentAt(sent, 0);

      assert.strictEqual(issue.key, 'T-12');
      assert.strictEqual(request.headers.authorization, `Basic ${Base64.encode(`${TEST_EMAIL}:${TEST_TOKEN}`)}`);
      assert.isFalse(pipe(request.url.href, String.includes(TEST_TOKEN)));
    });
  });

  it.effect('a refusal of the credentials names the variables to check, and never the token', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* trackerFromLayer(
        [
          {
            body: UNAUTHORIZED,
            method: 'GET',
            path: '/rest/api/3/issue/T-12',
            status: 401,
          },
        ],
        SIGNED_IN,
      );

      const error = yield* Effect.flip(tracker.getIssue(T12));

      assert.strictEqual(error.message, "jira get_issue: refused (auth): Jira answered 401: Client must be authenticated to access this resource.; check that TEST_JIRA_EMAIL and TEST_JIRA_TOKEN hold the account's email address and a current API token");
    });
  });

  it.effect('a token missing from the environment fails every call as a setup failure, and sends no request', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* trackerFromLayer([], NO_TOKEN);

      const error = yield* Effect.flip(tracker.getIssue(T12));
      const requests = yield* sent;

      assert.deepStrictEqual([error._tag, error.message], ['ExternalSetupFailed', 'jira get_issue: setup failed: no credentials: set TEST_JIRA_EMAIL and TEST_JIRA_TOKEN']);
      assert.deepStrictEqual(requests, []);
    });
  });

  it.effect('a failure names the adapter that answered, jira, since no executable runs in process', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* trackerFromLayer([], NO_TOKEN);

      const error = yield* Effect.flip(tracker.getIssue(T12));

      assert.deepStrictEqual([error.adapter, error.operation], ['jira', 'get_issue']);
    });
  });

  it.effect('an environment that cannot be read fails the layer with its configuration error', () => {
    return Effect.gen(function* () {
      const unreadable = ConfigProvider.make(() => {
        return Effect.fail(
          new ConfigProvider.SourceError({
            message: 'the keychain is locked',
          }),
        );
      });

      const jira = yield* recordedJira([]);
      const dependencies = Layer.mergeAll(Layer.succeed(HttpClient.HttpClient, jira.client), ConfigProvider.layer(unreadable));
      const error = yield* jiraTrackerLayer(TEST_CONFIG).pipe(Layer.provide(dependencies), Layer.build, Effect.flip);

      assert.strictEqual(error._tag, 'ConfigError');
    });
  });
});
