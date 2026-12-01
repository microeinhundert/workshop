import { assert, describe, it } from '@effect/vitest';
import { Effect, Function } from 'effect';

import { Forge } from '#src/features/forge/model/forge.ts';
import { gitHubForge } from '#src/features/github/api/github-forge.ts';
import { gitHubIssues } from '#src/features/github/api/github-issues-tracker.ts';
import { gitHubForgeConfig, gitHubIssuesConfig } from '#src/features/github/model/github-options.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { gqlIssue } from '#tests/helpers/github-graphql-answers.ts';
import { argsOf, ghJson, runOnScriptedGh } from '#tests/helpers/scripted-gh.ts';

describe('GitHub Enterprise', () => {
  it.effect('works on the GitHub Enterprise host its options name: its issue URLs and every gh call', () => {
    return Effect.gen(function* () {
      const enterprise = gitHubIssues(
        gitHubIssuesConfig({
          host: 'github.acme.corp',
          repository: 'acme/app',
        }),
      );

      const { calls, result } = yield* runOnScriptedGh(
        Function.constant(gqlIssue({})),
        enterprise,
        Tracker.use((tracker) => {
          return Effect.andThen(
            tracker.getIssue({
              fields: [],
              key: '12',
            }),
            tracker.capabilities({}),
          );
        }),
      );

      assert.strictEqual(result.issueUrlTemplate, 'https://github.acme.corp/acme/app/issues/{key}');
      assert.deepStrictEqual(argsOf(calls, 0).slice(-2), ['--hostname', 'github.acme.corp']);
    });
  });

  it.effect('sends every forge call to the host its options name', () => {
    return Effect.gen(function* () {
      const enterprise = gitHubForge(
        gitHubForgeConfig({
          host: 'github.acme.corp',
          repository: 'acme/app',
        }),
      );

      const { calls } = yield* runOnScriptedGh(
        Function.constant(
          ghJson({
            login: 'dev',
            name: null,
          }),
        ),
        enterprise,
        Forge.use((forge) => {
          return forge.whoami({});
        }),
      );

      assert.deepStrictEqual(argsOf(calls, 0), ['api', 'user', '--hostname', 'github.acme.corp']);
    });
  });
});
