import { Effect, Ref } from 'effect';
import { Command } from 'effect/cli';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import type { Environment } from '#src/shared/model/github-settings.ts';
import type { FakeWorld, World } from '#tests/helpers/fake-world.ts';
import { factsOf, onMaintainersMachine } from '#tests/helpers/release-scenario.ts';

/**
 * release-kit's command tree, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * `setup --config <file>` through the command tree, on an admin's machine against the world.
 */
export const setup = (world: FakeWorld, configFile: string) => {
  return releaseKit(['setup', '--config', configFile]).pipe(onMaintainersMachine(world));
};

/**
 * An environment accepting any ref with no reviewers, as a Deployment creates it.
 */
export const bareEnvironment = (name: string): Environment => {
  return {
    name,
    preventSelfReview: false,
    refMode: 'any',
    refs: [],
    reviewers: [],
    waitTimer: 0,
  };
};

/**
 * Changes the world's settings and Deployments, as an admin or earlier runs left them.
 */
export const seed = (world: FakeWorld, change: (state: World) => World) => {
  return Ref.update(world.state, change);
};

/**
 * The world's settings now.
 */
export const settingsOf = Effect.fnUntraced(function* (world: FakeWorld) {
  const facts = yield* factsOf(world);

  return facts.settings;
});
