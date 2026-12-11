import { Array, DateTime, Effect, Match, Number, Option, pipe, Predicate, Ref, String } from 'effect';

import { refusal, tripFault } from '#tests/helpers/fake-faults.ts';
import { type FakeComment, type FakeIssue, withoutComment } from '#tests/helpers/fake-issue.ts';
import { type Internals, ISSUE, ISSUES, OWNER, PAGE_PATH, REPOSITORY } from '#tests/helpers/fake-paths.ts';
import { timeOf } from '#tests/helpers/times.ts';

/**
 * A comment as GitHub lists it.
 */
export const listed = (comment: FakeComment) => {
  return {
    body: comment.body,
    created_at: DateTime.formatIso(timeOf(comment.createdAt)),
    id: comment.id,
    user: Predicate.isNull(comment.login)
      ? null
      : {
          login: comment.login,
        },
  };
};

/**
 * The issue as GitHub answers for it.
 */
const issueJson = (issue: FakeIssue) => {
  return {
    assignees: Array.map(issue.assignees, (login) => {
      return {
        login,
      };
    }),
    created_at: '2026-01-01T00:00:00Z',
    labels: Array.map(issue.labels, (name) => {
      return {
        name,
      };
    }),
    number: ISSUE,
    state: issue.state,
    title: 'A task',
    user: {
      login: OWNER,
    },
  };
};

/**
 * The page of a comments listing a path asks for, none for any other path.
 */
const pageRequestOf = (path: string) => {
  return pipe(
    path,
    String.match(PAGE_PATH),
    Option.flatMapNullishOr((found) => {
      return found.groups;
    }),
    Option.flatMap((groups) => {
      return Option.all({
        number: Number.parse(groups.number ?? ''),
        size: Number.parse(groups.size ?? ''),
      });
    }),
  );
};

/**
 * Serves a page of the fake issue's comments; after the first page the next comment of the shifts vanishes, as it does
 * where somebody deletes a comment while a listing is read.
 */
const pageOf = Effect.fn('FakeRepository.pageOf')(function* (fake: Internals, page: { readonly number: number; readonly size: number }) {
  const held = yield* Ref.get(fake.issue);
  const shifts = yield* Ref.get(fake.shifts);

  if (page.number === 1 && Array.isReadonlyArrayNonEmpty(shifts)) {
    yield* Ref.set(fake.shifts, Array.tailNonEmpty(shifts));

    yield* Ref.update(fake.issue, (current) => {
      return withoutComment(current, Array.headNonEmpty(shifts));
    });
  }

  return pipe(held.comments, Array.drop((page.number - 1) * page.size), Array.take(page.size), Array.map(listed));
});

/**
 * The reads that are no page of comments: the repository and the issue itself.
 */
const readStatic = (issue: Ref.Ref<FakeIssue>, path: string) => {
  return Match.value(path).pipe(
    Match.when(`repos/${REPOSITORY}`, () => {
      return Effect.succeed({
        owner: {
          login: OWNER,
        },
      });
    }),
    Match.when(`${ISSUES}/${ISSUE}`, () => {
      return Effect.map(Ref.get(issue), issueJson);
    }),
    Match.orElse(() => {
      return Effect.fail(refusal(path));
    }),
  );
};

/**
 * The answer to a read: the repository, a page of comments or the issue.
 */
const answerTo = (fake: Internals, path: string) => {
  return Option.match(pageRequestOf(path), {
    onNone: () => {
      return readStatic(fake.issue, path);
    },
    onSome: (page) => {
      return pageOf(fake, page);
    },
  });
};

/**
 * Runs what another run does right after a read, once: the first hook whose key the call starts with.
 */
export const runHook = Effect.fn('FakeRepository.runHook')(function* (fake: Internals, call: string) {
  const pending = yield* Ref.get(fake.hooks);

  const hook = Array.findFirst(pending, (candidate) => {
    return String.startsWith(call, candidate.key);
  });

  if (Option.isNone(hook)) {
    return;
  }

  yield* Ref.set(
    fake.hooks,
    Array.filter(pending, (candidate) => {
      return candidate !== hook.value;
    }),
  );

  yield* hook.value.run;
});

/**
 * The reads of the fake issue: the repository, the pages of its comments and the issue itself, each kept in `reads`.
 */
export const readFrom = (fake: Internals) => {
  return Effect.fn('FakeRepository.read')(function* (path: string) {
    yield* Ref.update(fake.reads, Array.append(path));
    yield* tripFault(fake, `GET ${path}`, false);

    const answer = yield* answerTo(fake, path);

    yield* runHook(fake, `GET ${path}`);

    return answer;
  });
};
