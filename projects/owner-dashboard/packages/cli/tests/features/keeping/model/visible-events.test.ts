import { assert, describe, it } from '@effect/vitest';

import { visibleEvents } from '#src/features/keeping/model/visible-events.ts';

describe('What the owner sees of a shell command', () => {
  it.each([
    {
      command: 'gh pr merge 12 --squash',
      happened: ['a pull request was merged'],
    },
    {
      command: 'gh api -X PUT repos/bakery/shop/pulls/12/merge -f merge_method=squash',
      happened: ['a pull request was merged'],
    },
    {
      command: 'git push -q && gh pr create --title "Bake" --body-file body.md',
      happened: ['a pull request was opened'],
    },
    {
      command: 'gh api repos/bakery/shop/pulls -f title="Bake" -f head=bread -f base=main -F body=@body.md',
      happened: ['a pull request was opened'],
    },
    {
      command: "gh api repos/bakery/shop/pulls -f title='feat(page): show the map' -f head=map -f base=main",
      happened: ['a pull request was opened'],
    },
    {
      command: 'gh api repos/bakery/shop/pulls -f body="$(cat body.md)" -f title="Bread; rolls" -f head=map',
      happened: ['a pull request was opened'],
    },
    {
      command: 'url="$(gh pr create --title "fix(oven): heat" --body "It is hot")"',
      happened: ['a pull request was opened'],
    },
    {
      command: "cat > body.md <<'END' && echo ok\nIt doesn't burn\nEND\ngh pr create --body-file body.md --title 'Bake'",
      happened: ['a pull request was opened'],
    },
    {
      command: "echo one # it's fine\ngh pr merge 12",
      happened: ['a pull request was merged'],
    },
    {
      command: 'gh pr comment 12 --body "$(cat note.md)" && gh pr merge 12 --subject "Bake"',
      happened: ['a pull request was merged'],
    },
    {
      command: 'gh api -X PATCH repos/bakery/shop/issues/7 \\\n  -f state=closed',
      happened: ['an issue was closed or opened again'],
    },
    {
      command: 'gh api -X DELETE repos/bakery/shop/issues/7/labels/in-progress',
      happened: ['a session took a ticket or gave it back'],
    },
    {
      command: 'gh pr close 12',
      happened: ['a pull request was closed or opened again'],
    },
    {
      command: 'gh issue close 7 --comment "Done"',
      happened: ['an issue was closed or opened again'],
    },
    {
      command: 'gh api --method PATCH repos/bakery/shop/issues/7 -f state=closed -f state_reason=completed',
      happened: ['an issue was closed or opened again'],
    },
    {
      command: "gh api --method POST repos/bakery/shop/issues/7/labels -f 'labels[]=in-progress'",
      happened: ['a session took a ticket or gave it back'],
    },
    {
      command: 'gh issue edit 7 --remove-label in-progress; gh issue close 7',
      happened: ['an issue was closed or opened again', 'a session took a ticket or gave it back'],
    },
  ])('is told after `$command`', ({ command, happened }) => {
    assert.deepStrictEqual(visibleEvents(command), happened);
  });

  it.each([
    {
      command: 'gh pr checks 12 --watch',
    },
    {
      command: 'gh pr view 12',
    },
    {
      command: 'gh issue view 7',
    },
    {
      command: 'grep "gh pr merge" docs/loop.md',
    },
    {
      command: 'gh api repos/bakery/shop/pulls/12/files',
    },
    {
      command: "gh api 'repos/bakery/shop/pulls?state=open&base=main'",
    },
    {
      command: "gh api 'repos/bakery/shop/issues?state=open&labels=ready'",
    },
    {
      command: 'gh api repos/bakery/shop/issues/7/comments -F body=@note.md',
    },
    {
      command: "gh api 'repos/bakery/shop/issues?state=open&labels=in-progress'",
    },
    {
      command: 'gh api repos/bakery/shop/issues/7/labels --jq \'.[] | select(.name == "in-progress")\'',
    },
    {
      command: 'echo "then; gh pr merge 12"',
    },
    {
      command: 'cat > steps.md <<END\ngh pr merge 12\nEND',
    },
    {
      command: "gh api 'repos/bakery/shop/issues?labels=in-progress'",
    },
    {
      command: 'gh api -X GET repos/bakery/shop/issues -f labels=in-progress',
    },
    {
      command: 'npm test',
    },
  ])('is nothing after `$command`', ({ command }) => {
    assert.deepStrictEqual(visibleEvents(command), []);
  });
});
