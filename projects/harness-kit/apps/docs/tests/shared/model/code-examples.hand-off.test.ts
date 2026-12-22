import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { fakeGh } from '#tests/helpers/fake-gh.ts';
import { CASE_TIMEOUT, edited, ranBash, type RepositoryMessage, STOP, stoppedWith, unquotedMessages } from '#tests/helpers/repository-messages.ts';

/**
 * The folder the page of the stop checks and hand-off names as the project.
 */
const HAND_OFF_PROJECT = '/work/repository';

/**
 * The branch of every case: it names issue 12 of `acme/web`.
 */
const BRANCH = 'feat/12-docs';

/**
 * A GitHub with no pull request and no issue, where a branch has none to find.
 */
const emptyGithub = fakeGh({
  issues: {},
  pullRequests: {},
});

/**
 * A GitHub where the branch has a pull request ready for review and issue 12, which is open and still reads `Open`.
 */
const reviewedGithub = fakeGh({
  issues: {
    '12': {
      assignee: true,
      body: 'Write the setup guide.',
      labels: [],
      title: 'Setup guide',
    },
  },
  pullRequests: {
    [BRANCH]: {
      draft: false,
      number: 7,
    },
  },
});

/**
 * A GitHub where issue 12 is in progress, with no owner and no description.
 */
const unownedGithub = fakeGh({
  issues: {
    '12': {
      assignee: false,
      body: '',
      labels: ['in progress'],
      title: 'Setup guide',
    },
  },
  pullRequests: {},
});

/**
 * A message of the page, from the configuration it shows, in a repository on the branch of every case whose `gh` is the
 * given stand-in.
 */
const handOffMessage = (gh: string, files: { readonly [File in string]: string }, message: Pick<RepositoryMessage, 'commits' | 'steps' | 'text'>): RepositoryMessage => {
  return {
    ...message,
    branch: BRANCH,
    config: 'policies/hand-off.config.ts',
    files: {
      ...files,
      'node_modules/.bin/gh': gh,
    },
    pages: ['policies/stop-checks-and-hand-off.mdx'],
    project: HAND_OFF_PROJECT,
  };
};

/**
 * The messages the hand-off checks of the stop checks page write, each from a repository whose `gh` is a stand-in that
 * answers as GitHub would: one message for each check.
 */
const handOffMessages = Effect.fn('handOffMessages')(function* () {
  const empty = yield* emptyGithub;
  const reviewed = yield* reviewedGithub;
  const unowned = yield* unownedGithub;

  return [
    handOffMessage(
      empty,
      {
        'docs/setup.md': '# Setup\n',
      },
      {
        commits: ['Add the setup guide'],
        steps: [edited('docs/setup.md'), STOP],
        text: 'No pull request carries the commits of `feat/12-docs`.\nFix: Push it and open a draft pull request against main:\ngit push -u origin HEAD\ngh pr create --draft --base main --title "<the issue’s title>" --body-file <file>\nIf the work rightly stays without a pull request, say why in your hand-off and end the turn again.',
      },
    ),
    handOffMessage(
      empty,
      {
        'docs/setup.md': '# Setup\n',
      },
      {
        steps: [edited('docs/setup.md'), stoppedWith('Fixed #32 and PR 12.')],
        text: "Bare reference: #32, PR 12.\nFix: Restate each with its link, the reference alone as the link's text and not a title, such as [#32](https://github.com/<owner>/<repo>/pull/32), and end the turn again.",
      },
    ),
    handOffMessage(
      reviewed,
      {},
      {
        steps: [ranBash('git push -u origin HEAD'), STOP],
        text: 'Pull request #7 is open and ready for review, and 12 still reads `Open`; it belongs in the first_review role, `In Review`.\nFix: harness-kit tracker transition 12 "In Review"\nIf an issue rightly stays where it is, say why in your hand-off and end the turn again.',
      },
    ),
    handOffMessage(
      unowned,
      {},
      {
        steps: [ranBash('gh issue edit 12 --add-label "in progress"')],
        text: 'The write landed, but the tracker is not true yet: these issues are in progress and incomplete.\nFix:   12: no owner → assign 12 to the person who works on it\n  12: no description → write what 12 is about into its description\nFill them in, or move the issue back off the board.',
      },
    ),
  ];
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})('What the page of the stop checks and hand-off says the hand-off checks write', (it) => {
  it.effect(
    'is what the hook writes for the session, from the configuration the page shows',
    () => {
      return Effect.gen(function* () {
        const messages = yield* handOffMessages();
        const problems = yield* unquotedMessages(messages);

        assert.deepStrictEqual(problems, []);
      });
    },
    CASE_TIMEOUT,
  );
});
