import { Effect, Function, Option, String } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { decodeRef, decodeTagObject, encodeCreateRef, type RefBodySchema } from '#src/shared/api/github-bodies.ts';
import { readCall, sendRead } from '#src/shared/api/github-calls.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { exchange, type GitHubCall, pathOf, refusalMessage, refusedBy, repositoryUrl, unreadable } from '#src/shared/api/github-rest.ts';
import { GitHubRejected, GitHubRequestFailed, TagAlreadyExists } from '#src/shared/model/github-failures.ts';
import type { TagRef } from '#src/shared/model/github-records.ts';

/**
 * The commit a reference names: the reference's own object for a lightweight tag, the object of its tag object for an
 * annotated one.
 */
const tagCommit = Effect.fnUntraced(function* (connection: GitHubConnection, ref: typeof RefBodySchema.Type, at: { readonly doing: string; readonly repository: string }) {
  if (ref.object.type !== 'tag') {
    return ref.object.sha;
  }

  const { doing, repository } = at;
  const tagObject = yield* sendRead(connection, readCall(`${repository}/git/tags/${ref.object.sha}`, doing, 'contents: read'), decodeTagObject);

  return tagObject.object.sha;
});

/**
 * The tag of a name, none where GitHub answers 404.
 */
export const tagNamed = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.tag')(function* (name: string) {
    const repository = yield* repositoryUrl(connection);
    const call = readCall(`${repository}/git/ref/tags/${pathOf(name)}`, `reading the tag ${name}`, 'contents: read');

    const ref = yield* exchange(connection, call, (response) => {
      return HttpClientResponse.matchStatus(response, {
        '2xx': (found) => {
          return decodeRef(found).pipe(Effect.mapError(unreadable(call.doing)), Effect.asSome);
        },
        404: Function.constant(Effect.succeedNone),
        orElse: refusedBy(call),
      });
    });

    if (Option.isNone(ref)) {
      return Option.none<TagRef>();
    }

    const commit = yield* tagCommit(connection, ref.value, {
      doing: call.doing,
      repository,
    });

    return Option.some<TagRef>({
      commit,
      name,
    });
  });
};

/**
 * The failure of a tag GitHub refused with 422: `TagAlreadyExists` where the reference exists, a refusal naming the
 * commit otherwise.
 */
const refusedTag = Effect.fnUntraced(function* (tag: TagRef, response: HttpClientResponse.HttpClientResponse) {
  const reason = yield* refusalMessage(response);

  if (Option.exists(reason, String.includes('already exists'))) {
    return yield* TagAlreadyExists.make({
      tag: tag.name,
    });
  }

  return yield* GitHubRequestFailed.make({
    fix: `Check that commit ${tag.commit} is in the repository, then rerun the job.`,
    message: `GitHub refused the tag ${tag.name} on ${tag.commit}: ${Option.getOrElse(reason, Function.constant('422'))}.`,
    reason: GitHubRejected.make({
      status: 422,
    }),
  });
});

/**
 * Creates a lightweight tag (`POST /git/refs`), failing `TagAlreadyExists` where GitHub has the reference.
 */
export const createTag = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.createTag')(function* (tag: TagRef) {
    const repository = yield* repositoryUrl(connection);

    const request = yield* HttpClientRequest.post(`${repository}/git/refs`).pipe(
      encodeCreateRef({
        ref: `refs/tags/${tag.name}`,
        sha: tag.commit,
      }),
      Effect.orDie,
    );

    const call: GitHubCall = {
      doing: `creating the tag ${tag.name}`,
      permission: 'contents: write',
      request,
    };

    yield* exchange(connection, call, (response) => {
      return HttpClientResponse.matchStatus(response, {
        '2xx': Function.constant(Effect.void),
        422: (refused) => {
          return refusedTag(tag, refused);
        },
        orElse: refusedBy(call),
      });
    });
  });
};
