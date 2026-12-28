import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { pipe, String } from 'effect';

import { raisesOnlyActions } from '#src/features/check/model/action-raises.ts';

/**
 * The commits the rows of the tables name `{old}` and `{new}`.
 */
const COMMITS = {
  new: '184611a949513b20f61dfa428290541c8711cfdf',
  old: 'fc324d3547104276b827a68afc52ff2a11cc49c9',
};

/**
 * A workflow whose step uses the given action, its comment included, with the given input.
 */
const workflowUsing = (named: string, input = 'path: dist') => {
  const uses = pipe(named, String.replace('{old}', COMMITS.old), String.replace('{new}', COMMITS.new));

  return `${unindent`
    name: Ship
    on:
      push:
        branches: [main]
    jobs:
      ship:
        runs-on: ubuntu-latest
        steps:
          - name: Upload
            uses: ${uses}
            with:
              ${input}
          - run: npm test
  `}\n`;
};

/**
 * A row of the tables of one step: what it uses before and after.
 */
interface UsesRow {
  readonly after: string;
  readonly before: string;
}

/**
 * A row of the table of whole files: one before and after.
 */
interface FileRow {
  readonly after: string;
  readonly before: string;
  readonly title: string;
}

describe('Action raises', () => {
  it.each<UsesRow>([
    { after: 'acme/upload@{new} # v5.0.1', before: 'acme/upload@{old} # v5.0.0' },
    { after: 'acme/upload@{new} # 6', before: 'acme/upload@{old} # 5.0.0' },
    { after: 'acme/upload@{new} # v5.1.0', before: 'acme/upload@{old} # v5' },
    { after: 'acme/upload@{new} # v5', before: 'acme/upload@{old} # v5' },
    { after: 'acme/upload@{new}', before: 'acme/upload@{old}' },
    { after: 'acme/upload@{new} # kept by hand', before: 'acme/upload@{old} # kept by hand' },
    { after: 'acme/upload@v5', before: 'acme/upload@v4' },
    { after: 'acme/upload@v4.10.0', before: 'acme/upload@v4.9.1' },
    { after: 'acme/upload/merge@v5 # for the site', before: 'acme/upload/merge@v4 # for the site' },
    { after: '"acme/upload@v5"', before: '"acme/upload@v4"' },
    { after: 'acme/upload@v5 # v5.0.1', before: 'acme/upload@v4 # v4.2.0' },
    { after: 'acme/upload@5.0.0-beta.2', before: 'acme/upload@5.0.0-beta.1' },
  ])('takes $before to $after', ({ after, before }) => {
    assert.isTrue(raisesOnlyActions(workflowUsing(before), workflowUsing(after)));
  });

  it.each<UsesRow>([
    { after: 'acme/upload@{old} # v5.0.0', before: 'acme/upload@{new} # v5.0.1' },
    { after: 'acme/upload@v4', before: 'acme/upload@v5' },
    { after: 'acme/upload@v5', before: 'acme/upload@{old} # v4.2.0' },
    { after: 'acme/upload@{new} # v4.2.0', before: 'acme/upload@v4' },
    { after: 'acme/upload@v4.1.0', before: 'acme/upload@v4' },
    { after: 'acme/upload@5', before: 'acme/upload@v4' },
    { after: 'acme/upload@v1.0.0+b2', before: 'acme/upload@v1.0.0+b1' },
    { after: 'acme/upload@5.x', before: 'acme/upload@4.x' },
    { after: 'acme/upload@v5.0.0-beta.1', before: 'acme/upload@v4.2.1' },
    { after: 'acme/upload@{new} # v5.0.0-beta.1', before: 'acme/upload@{old} # v4.2.1' },
    { after: 'acme/upload@{new} # v5.0.0', before: 'acme/upload@{old} # v5.0.0' },
    { after: 'acme/upload@v5 # v4.0.0', before: 'acme/upload@v4 # v4.2.0' },
    { after: './.github/actions/upload@v2', before: './.github/actions/upload@v1' },
    { after: 'acme/upload@{old} # v5.0.1', before: 'acme/upload@{old} # v5.0.0' },
    { after: 'acme/upload@{new}', before: 'acme/upload@{old} # v5.0.0' },
    { after: 'acme/upload@{new} # not v5.0.1', before: 'acme/upload@{old} # v5.0.0' },
    { after: 'acme/upload@{new} # tag=v5.0.1', before: 'acme/upload@{old} # tag=v5.0.0' },
    { after: 'acme/upload@{new} # pinned at v5.10.0', before: 'acme/upload@{old} # pinned at v5.10.0' },
    { after: 'acme/upload@upload-v5.0.1', before: 'acme/upload@upload-v5.0.0' },
    { after: 'other/upload@{new} # v5.0.1', before: 'acme/upload@{old} # v5.0.0' },
    { after: 'acme/upload/merge@v5', before: 'acme/upload@v4' },
    { after: 'acme/upload@main', before: 'acme/upload@v4' },
    { after: 'acme/upload@next', before: 'acme/upload@main' },
    { after: 'acme/upload@184611a', before: 'acme/upload@fc324d3' },
    { after: './.github/actions/upload', before: './.github/actions/ship' },
    { after: 'docker://acme/upload:1.7.13', before: 'docker://acme/upload:1.7.12' },
  ])('refuses $before to $after', ({ after, before }) => {
    assert.isFalse(raisesOnlyActions(workflowUsing(before), workflowUsing(after)));
  });

  it.each<FileRow>([
    {
      after: workflowUsing('acme/upload@v4'),
      before: workflowUsing('acme/upload@v4'),
      title: 'raises nothing',
    },
    {
      after: workflowUsing('acme/upload@v5', 'path: build'),
      before: workflowUsing('acme/upload@v4'),
      title: 'changes an input too',
    },
    {
      after: `# Ships the site.\n${workflowUsing('acme/upload@v5')}`,
      before: workflowUsing('acme/upload@v4'),
      title: 'gains a line',
    },
    {
      after: workflowUsing('acme/upload@v5', 'path: dist # the site'),
      before: workflowUsing('acme/upload@v4', 'path: dist # a site'),
      title: 'changes a comment elsewhere',
    },
    {
      after: workflowUsing('acme/upload@v4', 'uses: acme/upload@v5'),
      before: workflowUsing('acme/upload@v4', 'uses: acme/upload@v4'),
      title: 'changes an input written like an action',
    },
    {
      after: 'on: push\njobs:\n  ship:\n    steps:\n      - run: |\n          uses: acme/upload@v5\n',
      before: 'on: push\njobs:\n  ship:\n    steps:\n      - run: |\n          uses: acme/upload@v4\n',
      title: 'changes a script that writes an action',
    },
    {
      after: 'name: Upload\nruns:\n  using: composite\n  steps:\n    - uses: acme/upload@v5\n',
      before: 'name: Upload\nruns:\n  using: composite\n  steps:\n    - uses: acme/upload@v4\n',
      title: 'is no workflow, without `on` and `jobs`',
    },
    {
      after: 'on: push\njobs:\n  ship:\n    steps:\n      - uses: acme/upload@v5\n   - [\n',
      before: 'on: push\njobs:\n  ship:\n    steps:\n      - uses: acme/upload@v4\n   - [\n',
      title: 'does not parse',
    },
  ])('refuses a file that $title', ({ after, before }) => {
    assert.isFalse(raisesOnlyActions(before, after));
  });

  it('takes the workflow a job calls beside the actions of a step', () => {
    const before = 'on: push\njobs:\n  check:\n    uses: acme/shared/.github/workflows/check.yml@v1\n  ship:\n    steps:\n      - uses: acme/checkout@v4\n      - uses: acme/upload@v4\n';
    const after = 'on: push\njobs:\n  check:\n    uses: acme/shared/.github/workflows/check.yml@v2\n  ship:\n    steps:\n      - uses: acme/checkout@v5\n      - uses: acme/upload@v4\n';

    assert.isTrue(raisesOnlyActions(before, after));
  });
});
