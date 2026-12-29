import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { Effect } from 'effect';

import { assertSession, type ExampleSession, SESSION_TIMEOUT } from '#tests/helpers/example-session.ts';
import { command, edited, hook, ranBash, showing, stop, withOptions } from '#tests/helpers/example-steps.ts';
import { fakeGh, type FakeWorld } from '#tests/helpers/fake-gh.ts';

/**
 * The branch of every session: it names issue 142 of `acme/shop`.
 */
const BRANCH = 'feat/142-cart';

/**
 * A GitHub with no pull request and no issue, where a branch has none to find.
 */
const EMPTY: FakeWorld = {
  issues: {},
  pullRequests: {},
};

/**
 * A GitHub where the branch has a pull request ready for review and issue 142, which is open and still reads `Open`.
 */
const REVIEWED: FakeWorld = {
  issues: {
    '142': {
      assignee: true,
      body: 'A customer sees the total of the cart.',
      labels: [],
      title: 'Show the total of the cart',
    },
  },
  pullRequests: {
    [BRANCH]: {
      draft: false,
      number: 151,
    },
  },
};

/**
 * A GitHub where issue 142 is in progress, with no owner and no description.
 */
const UNOWNED: FakeWorld = {
  issues: {
    '142': {
      assignee: false,
      body: '',
      labels: ['in progress'],
      title: 'Show the total of the cart',
    },
  },
  pullRequests: {},
};

/**
 * The configuration of the hand-off checks, which a session runs under unless it names another.
 */
const HAND_OFF = 'adapters/hand-off/hand-off.config.ts';

/**
 * A session against a GitHub of its own.
 */
interface GitHubSession extends Partial<Pick<ExampleSession, 'config'>>, Pick<ExampleSession, 'name' | 'steps'> {
  readonly world: FakeWorld;
}

/**
 * The sessions whose output the pages of the hand-off through a tracker show.
 */
const SESSIONS: readonly GitHubSession[] = [
  {
    name: 'pull-request: commits that no pull request carries',
    steps: [
      edited('src/cart.ts'),
      showing(
        withOptions(stop(), {
          commits: ['Show the total of the cart'],
        }),
        'adapters/hand-off/no-pull-request.txt',
      ),
    ],
    world: EMPTY,
  },
  {
    name: 'pull-request: a body that does not open with the issue',
    steps: [
      showing(
        hook('PostToolUse', {
          tool_input: {
            command: 'gh pr create --draft --title "Show the total" --body "Adds the total."',
          },
          tool_name: 'Bash',
          tool_response: {
            stdout: 'https://github.com/acme/shop/pull/151\n',
          },
        }),
        'adapters/hand-off/body.txt',
      ),
    ],
    world: REVIEWED,
  },
  {
    name: 'references: bare numbers in the final reply',
    steps: [edited('src/cart.ts'), showing(stop('Fixed #32 and PR 12.'), 'adapters/hand-off/references.txt')],
    world: EMPTY,
  },
  {
    name: 'status-sync: an issue behind its pull request',
    steps: [ranBash('git push -u origin HEAD'), showing(stop(), 'adapters/hand-off/status.txt')],
    world: REVIEWED,
  },
  {
    name: 'tracker-fields: an issue in progress without an owner',
    steps: [showing(ranBash('gh issue edit 142 --add-label "in progress"'), 'adapters/hand-off/fields.txt')],
    world: UNOWNED,
  },
  {
    config: 'adapters/github/github.config.ts',
    name: 'GitHub: the adapters checked, and the issues read and written with harness-kit tracker',
    steps: [
      command('settings', 'sync'),
      showing(command('config', 'check'), 'adapters/github/check.txt'),
      showing(command('tracker', 'show', '142', '--comments'), 'adapters/commands/show.txt'),
      showing(command('tracker', 'create', 'acme/shop', 'Show the discount in the cart', '--parent', '142', '--field', 'labels=["in progress"]'), 'adapters/commands/create.txt'),
      showing(command('tracker', 'transition', '142', 'In Review'), 'adapters/commands/transition.txt'),
      showing(command('tracker', 'link', '142', '143', 'blocks'), 'adapters/commands/link.txt'),
      showing(command('tracker', 'count', 'is:open label:"in progress"'), 'adapters/commands/count.txt'),
      showing(command('tracker', 'rank', '142', '143'), 'adapters/commands/rank-unsupported.txt', 1),
    ],
    world: REVIEWED,
  },
];

layer(NodeServices.layer, {
  excludeTestServices: true,
})('What the pages of the hand-off through a tracker show', (it) => {
  it.effect.each(SESSIONS)(
    '$name',
    ({ config = HAND_OFF, name, steps, world }) => {
      return Effect.gen(function* () {
        const gh = yield* fakeGh(world);

        yield* assertSession({
          branch: BRANCH,
          config,
          ignored: {
            'node_modules/.bin/gh': gh,
          },
          name,
          steps,
        });
      });
    },
    SESSION_TIMEOUT,
  );
});
