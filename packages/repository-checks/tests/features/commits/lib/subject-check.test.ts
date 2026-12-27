import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { checkSubject } from '#src/features/commits/lib/subject-check.ts';
import type { SubjectKind } from '#src/features/commits/model/commit-subject.ts';

/**
 * A repository with a project, an app, two shared packages and one of the project's name, a file among the packages, a
 * hidden folder, and what a checkout keeps of a removed package and a removed project: the files git ignores.
 */
const REPOSITORY = {
  'apps/site/package.json': {},
  'packages/.cache/entry': '',
  'packages/git/package.json': {},
  'packages/notes.md': '',
  'packages/old-kit/dist/kit.mjs': '',
  'packages/test-kit/package.json': {},
  'packages/widgets/package.json': {},
  'projects/old-widgets/packages/gears/node_modules/entry': '',
  'projects/widgets/AGENTS.md': '',
  'projects/widgets/packages/gears/package.json': {},
};

/**
 * Checks a subject in a repository of its own.
 */
const checked = Effect.fnUntraced(function* (subject: string, kind: SubjectKind = 'commit') {
  const root = yield* temporaryDirectory(REPOSITORY);

  return yield* checkSubject(subject, {
    kind,
    root,
  });
});

/**
 * The text of the refusal of a subject.
 */
const refusalOf = (subject: string, kind: SubjectKind = 'commit') => {
  return checked(subject, kind).pipe(
    Effect.flip,
    Effect.map(({ message }) => {
      return message;
    }),
  );
};

layer(NodeServices.layer)('Subject check', (it) => {
  it.effect.each([
    {
      subject: 'feat: add the thing',
    },
    {
      subject: 'fix(git): read the merge base of a shallow clone (#123)',
    },
    {
      subject: 'docs(harness): say when each guide is due',
    },
    {
      subject: 'chore(release): widgets 1.4.0',
    },
    {
      subject: 'style(site): align the header',
    },
    {
      subject: 'refactor(widgets)!: rename every gear',
    },
    {
      subject: 'perf!: drop the cache',
    },
    {
      subject: 'test(test-kit): wait for the second sleep',
    },
    {
      subject: 'build: update the lockfile',
    },
    {
      subject: 'ci: check the title of a pull request',
    },
    {
      subject: 'revert: take the cache back in',
    },
    {
      subject: 'fix: read `a: b` as a pair (and nothing else)',
    },
  ])('passes "$subject" as a commit and as a title', ({ subject }) => {
    return Effect.gen(function* () {
      yield* checked(subject, 'commit');
      yield* checked(subject, 'title');
    });
  });

  it.effect.each([
    {
      subject: "Merge branch 'main' into harness/checks",
    },
    {
      subject: 'Revert "feat: add the thing"',
    },
    {
      subject: 'Reapply "feat: add the thing"',
    },
    {
      subject: 'fixup! Prose of old',
    },
    {
      subject: 'squash! feat: add the thing',
    },
    {
      subject: 'amend! feat: add the thing',
    },
  ])('passes "$subject", which git writes itself, as a commit and refuses it as a title', ({ subject }) => {
    return Effect.gen(function* () {
      yield* checked(subject, 'commit');
      const refusal = yield* refusalOf(subject, 'title');

      assert.include(refusal, 'git writes this form itself');
    });
  });

  it.effect.each([
    {
      fault: 'It does not start with a type, an optional scope in parentheses and a colon.',
      subject: 'Add the thing',
    },
    {
      fault: 'It does not start with a type, an optional scope in parentheses and a colon.',
      subject: 'feat(git) add the thing',
    },
    {
      fault: 'It does not start with a type, an optional scope in parentheses and a colon.',
      subject: '',
    },
    {
      fault: '`Feat` is not a type.',
      subject: 'Feat: add the thing',
    },
    {
      fault: '`gears` is not a scope.',
      subject: 'feat(gears): add the thing',
    },
    {
      fault: '`notes.md` is not a scope.',
      subject: 'feat(notes.md): add the thing',
    },
    {
      fault: '`.cache` is not a scope.',
      subject: 'feat(.cache): add the thing',
    },
    {
      fault: '`old-kit` is not a scope.',
      subject: 'feat(old-kit): add the thing',
    },
    {
      fault: '`old-widgets` is not a scope.',
      subject: 'feat(old-widgets): add the thing',
    },
    {
      fault: '`git, site` names more than one scope.',
      subject: 'feat(git, site): add the thing',
    },
    {
      fault: 'Its parentheses hold no scope.',
      subject: 'feat(): add the thing',
    },
    {
      fault: 'It has no description after the colon.',
      subject: 'feat(git):',
    },
    {
      fault: 'The colon takes no space before it and one after it.',
      subject: 'feat(git):add the thing',
    },
    {
      fault: 'The colon takes no space before it and one after it.',
      subject: 'feat(git) : add the thing',
    },
  ])('refuses "$subject": $fault', ({ fault, subject }) => {
    return Effect.gen(function* () {
      const refusal = yield* refusalOf(subject);

      assert.include(refusal, fault);
    });
  });

  it.effect('names every fault at once, the values allowed in this repository, an example and where the format stands', () => {
    return Effect.gen(function* () {
      const refusal = yield* refusalOf('Fixed(gears):the thing');

      assert.strictEqual(
        refusal,
        unindent`
          "Fixed(gears):the thing" does not follow Conventional Commits.

            - \`Fixed\` is not a type.
            - \`gears\` is not a scope.
            - The colon takes no space before it and one after it.

          Form:    type(scope): description
          Types:   feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert
          Scopes:  harness, release, widgets, site, git, test-kit, or none for a change across the repository
          Example: fix(harness): keep the log of a check that failed (#123)

          What each type and scope is for: docs/conventions/commits.md
        `,
      );
    });
  });

  it.effect('reads the scopes of a repository without one of the folders', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'packages/git/package.json': {},
      });

      yield* checkSubject('feat(git): add the thing', {
        kind: 'commit',
        root,
      });
    });
  });
});
