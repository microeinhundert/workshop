import { Array, Clock, Effect, Function, Match, Number, Option, pipe, Ref, Schema, String } from 'effect';

import type { WriteRequest } from '#src/shared/api/github-writer.ts';
import { refusal, tripFault } from '#tests/helpers/fake-faults.ts';
import { type FakeIssue, withAssignees, withComment, withEditedComment, withLabels, withoutComment, withoutLabel } from '#tests/helpers/fake-issue.ts';
import { COMMENT_PATH, type Internals, ISSUE, ISSUES, LABEL_PREFIX, OWNER } from '#tests/helpers/fake-paths.ts';
import { listed, runHook } from '#tests/helpers/fake-reads.ts';

/**
 * The body of a write that carries a text, labels or assignees.
 */
const WriteBodySchema = Schema.Struct({
  assignees: Schema.Array(Schema.String).pipe(Schema.optionalKey),
  body: Schema.String.pipe(Schema.optionalKey),
  labels: Schema.Array(Schema.String).pipe(Schema.optionalKey),
});

/**
 * Decodes the body of a write.
 */
const decodeWriteBody = Schema.decodeUnknownEffect(WriteBodySchema);

/**
 * The body of a write, decoded.
 */
type WriteBody = typeof WriteBodySchema.Type;

/**
 * The id of the comment a path names, none for another path.
 */
const commentIdOf = (path: string) => {
  return pipe(
    path,
    String.match(COMMENT_PATH),
    Option.flatMapNullishOr((found) => {
      return found.groups?.id;
    }),
    Option.flatMap(Number.parse),
  );
};

/**
 * Posts a comment on the fake issue, written by the owner at the time.
 */
const postTo = Effect.fn('FakeRepository.postTo')(function* (issue: Ref.Ref<FakeIssue>, body: WriteBody, now: number) {
  const held = yield* Ref.get(issue);

  const next = withComment(held, {
    body: body.body ?? '',
    createdAt: now,
    login: OWNER,
  });

  yield* Ref.set(issue, next);

  return listed({
    body: body.body ?? '',
    createdAt: now,
    id: held.nextId,
    login: OWNER,
  });
});

/**
 * Edits a comment of the fake issue: the comment as GitHub answers it, `null` where there is none.
 */
const editIn = Effect.fn('FakeRepository.editIn')(function* (issue: Ref.Ref<FakeIssue>, id: number, text: string) {
  const held = yield* Ref.get(issue);
  const edited = withEditedComment(held, id, text);

  yield* Ref.set(issue, edited);

  return Array.findFirst(edited.comments, (comment) => {
    return comment.id === id;
  }).pipe(Option.map(listed), Option.getOrElse(Function.constNull));
});

/**
 * Sends a write that names a comment by its id: editing it answers the comment, deleting it answers nothing, and GitHub
 * answers 404 for a comment that is gone.
 */
const sendToComment = Effect.fn('FakeRepository.sendToComment')(function* (issue: Ref.Ref<FakeIssue>, request: WriteRequest, update: { readonly body: WriteBody; readonly id: number }) {
  const held = yield* Ref.get(issue);

  const isPresent = Array.some(held.comments, (comment) => {
    return comment.id === update.id;
  });

  if (!isPresent) {
    return yield* refusal(`${request.method} ${request.path}`);
  }

  if (request.method !== 'DELETE') {
    return yield* editIn(issue, update.id, update.body.body ?? '');
  }

  yield* Ref.set(issue, withoutComment(held, update.id));

  return null;
});

/**
 * Sends a write that names a label of the fake issue: GitHub answers 404 for a label the issue does not carry.
 */
const sendToLabel = Effect.fn('FakeRepository.sendToLabel')(function* (issue: Ref.Ref<FakeIssue>, request: WriteRequest) {
  const label = String.slice(request.path, LABEL_PREFIX.length);
  const held = yield* Ref.get(issue);

  if (!Array.contains(held.labels, label)) {
    return yield* refusal(`${request.method} ${request.path}`);
  }

  yield* Ref.set(issue, withoutLabel(held, label));

  return [];
});

/**
 * Sends a write that names a comment by its id or a label by its name, any other is refused.
 */
const sendNamed = (issue: Ref.Ref<FakeIssue>, request: WriteRequest, body: WriteBody) => {
  const id = commentIdOf(request.path);

  if (Option.isSome(id) && (request.method === 'PATCH' || request.method === 'DELETE')) {
    return sendToComment(issue, request, {
      body,
      id: id.value,
    });
  }

  if (request.method === 'DELETE' && String.startsWith(request.path, LABEL_PREFIX)) {
    return sendToLabel(issue, request);
  }

  return Effect.fail(refusal(`${request.method} ${request.path}`));
};

/**
 * Puts the labels of a write on the fake issue: GitHub answers the labels of the issue.
 */
const labelOn = (issue: Ref.Ref<FakeIssue>, body: WriteBody) => {
  return Effect.as(
    Ref.update(issue, (held) => {
      return withLabels(held, body.labels ?? []);
    }),
    [],
  );
};

/**
 * Assigns the users of a write to the fake issue.
 */
const assignOn = (issue: Ref.Ref<FakeIssue>, body: WriteBody) => {
  return Effect.as(
    Ref.update(issue, (held) => {
      return withAssignees(held, body.assignees ?? []);
    }),
    {},
  );
};

/**
 * Carries out a write on the fake issue: GitHub's answer to it.
 */
const dispatch = Effect.fn('FakeRepository.dispatch')(function* (fake: Internals, request: WriteRequest) {
  const body = yield* Effect.orDie(decodeWriteBody(request.body));
  const now = yield* Clock.currentTimeMillis;
  const skew = yield* Ref.get(fake.skew);

  return yield* Match.value(`${request.method} ${request.path}`).pipe(
    Match.when(`POST ${ISSUES}/${ISSUE}/comments`, () => {
      return postTo(fake.issue, body, now + skew);
    }),
    Match.when(`POST ${ISSUES}/${ISSUE}/labels`, () => {
      return labelOn(fake.issue, body);
    }),
    Match.when(`POST ${ISSUES}/${ISSUE}/assignees`, () => {
      return assignOn(fake.issue, body);
    }),
    Match.orElse(() => {
      return sendNamed(fake.issue, request, body);
    }),
  );
});

/**
 * The writes of the fake issue, each kept in `writes` as `<method> <path>`; a post is stamped with GitHub's clock,
 * which may be ahead of the test's.
 */
export const writeTo = (fake: Internals) => {
  return Effect.fn('FakeRepository.send')(function* (request: WriteRequest) {
    const call = `${request.method} ${request.path}`;

    yield* Ref.update(fake.writes, Array.append(call));
    yield* tripFault(fake, call, false);

    const answer = yield* dispatch(fake, request);

    yield* tripFault(fake, call, true);
    yield* runHook(fake, call);

    return answer;
  });
};
