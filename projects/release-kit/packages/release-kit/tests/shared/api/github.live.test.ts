import { layer } from '@effect/vitest';
import { Effect, Layer, Option } from 'effect';

import { GitHub } from '#src/shared/api/github.ts';
import { type GitHubFacts, gitHubReadContract, REFUSED_SECRETS_CASE } from '#tests/helpers/github-read-contract.ts';
import { LIVE_PLATFORM } from '#tests/helpers/live-platform.ts';

/**
 * Nothing known ahead of the live repository: its contract runs the cases that need no facts.
 */
const NO_FACTS: GitHubFacts = {
  asset: Option.none(),
  defaultBranch: Option.none(),
  deployment: Option.none(),
  draft: Option.none(),
  pagesUrl: Option.none(),
  settings: Option.none(),
  tag: Option.none(),
};

layer(Layer.provideMerge(GitHub.layerNoDeps, LIVE_PLATFORM), {
  excludeTestServices: true,
})('the GitHub reads contract on the repository `GITHUB_REPOSITORY` names', (it) => {
  it.effect.each(gitHubReadContract(NO_FACTS))('$title', ({ check }) => {
    return check;
  });

  it.effect(REFUSED_SECRETS_CASE.title, ({ skip }) => {
    return Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const mayList = yield* Effect.isSuccess(gitHub.secretNames);

      // No read is refused to a token that may list the secrets, such as a maintainer's admin token.
      if (mayList) {
        return skip();
      }

      yield* REFUSED_SECRETS_CASE.check;
    });
  });
});
