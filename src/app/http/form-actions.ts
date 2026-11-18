import { Array, Effect, Number, Option, Predicate, Result, String } from 'effect';
import { createMatcher } from 'remix/route-pattern/match';
import { createAction } from 'remix/router';

import { connectionPage, galleryPage, refreshedGroupPage } from '@/app/http/page-programs';
import { formBody, type FrontendOptions, type PageRequest, redirect, refFrom, type RefParams, requireWrite, runPage } from '@/app/http/page-runtime';
import { errorResponse } from '@/app/http/responses';
import { CompositionService } from '@/app/studio-service';
import type { StudioFailure } from '@/shared/model/errors';
import type { GenerationRef } from '@/shared/model/identity';
import { studioRoutes } from '@/shared/ui/routes';

/**
 * Matches a group page path, used to validate where a delete form asks to return to.
 */
const GROUP_MATCHER = createMatcher(studioRoutes.group.pattern);

/**
 * Whether a generation belongs to a saved group; an unreadable group counts as not containing it.
 */
const isGroupMember = Effect.fnUntraced(function* (group: GenerationRef, member: GenerationRef) {
  const studio = yield* CompositionService;
  const saved = yield* Effect.result(studio.bulkStatus(group));

  if (Result.isFailure(saved) || group.draftId !== member.draftId) {
    return false;
  }

  return Array.some(saved.success.items, (item) => {
    return item.request_id === member.requestId;
  });
});

/**
 * The route parameters of the group page a delete form asks to return to, when it names one.
 */
const requestedGroup = (page: PageRequest, returnTo: FormDataEntryValue | null) => {
  if (!Predicate.isString(returnTo) || !String.startsWith('/batches/')(returnTo)) {
    return Option.none<RefParams>();
  }

  return Option.map(Option.fromNullishOr(GROUP_MATCHER.match(returnTo, { baseURL: page.request.url })), (match) => {
    return match.params;
  });
};

/**
 * Returns to the owning group page after deleting one of its members, when the form asked for it.
 * Only a group that really contains the member is accepted, so the form cannot redirect elsewhere.
 */
const groupReturnTarget = Effect.fnUntraced(function* (page: PageRequest, ref: GenerationRef, returnTo: FormDataEntryValue | null) {
  const params = requestedGroup(page, returnTo);

  if (Option.isNone(params)) {
    return Option.none<string>();
  }

  const group = yield* refFrom(params.value);
  const isMember = yield* isGroupMember(group, ref);

  if (!isMember) {
    return Option.none<string>();
  }

  return Option.some(studioRoutes.group.href({ ...params.value }));
});

/**
 * The member cursor submitted by the group page's refresh form.
 * A missing or blank field starts from the first member; anything that is not a number stays NaN, which the poll rejects.
 */
const pollCursorFrom = (value: FormDataEntryValue | null) => {
  if (value === null) {
    return 0;
  }

  if (!Predicate.isString(value)) {
    return globalThis.Number.NaN;
  }

  if (String.isEmpty(String.trim(value))) {
    return 0;
  }

  return Option.getOrElse(Number.parse(value), () => {
    return globalThis.Number.NaN;
  });
};

/**
 * Handles the group page's refresh form, polling from the submitted member cursor.
 */
const pollGroupPage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  yield* requireWrite(page);
  const body = yield* formBody(page.request);
  const pollCursor = pollCursorFrom(body.get('poll_cursor'));

  const ref = yield* refFrom(params);

  return yield* refreshedGroupPage(page, ref, pollCursor);
});

/**
 * Saves a submitted BFL API key; a rejected key re-renders the connection page with the reason.
 */
const connectKey = Effect.fnUntraced(function* (page: PageRequest) {
  yield* requireWrite(page);
  const body = yield* formBody(page.request);
  const studio = yield* CompositionService;
  const key = body.get('key');

  if (!Predicate.isString(key)) {
    return yield* connectionPage(page, 'Enter a valid BFL API key.', 400);
  }

  const outcome = yield* Effect.result(studio.connect(key));

  if (Result.isFailure(outcome)) {
    return yield* connectionPage(page, outcome.failure.message, errorResponse(outcome.failure).status);
  }

  return redirect(`${studioRoutes.connection.href()}?notice=connected`);
});

/**
 * Removes the saved BFL API key and confirms it on the connection page.
 */
const disconnectKey = Effect.fnUntraced(function* (page: PageRequest) {
  yield* requireWrite(page);
  const studio = yield* CompositionService;
  yield* studio.disconnect();

  return redirect(`${studioRoutes.connection.href()}?notice=removed`);
});

/**
 * Runs a deletion and redirects to the return target or the gallery; a failure re-renders the gallery with the reason.
 */
const deleteAndRedirect = Effect.fnUntraced(function* <Deleted>(page: PageRequest, deletion: Effect.Effect<Deleted, StudioFailure>, returnTarget: Option.Option<string>) {
  const outcome = yield* Effect.result(deletion);

  if (Result.isFailure(outcome)) {
    return yield* galleryPage(page, outcome.failure.message, errorResponse(outcome.failure).status);
  }

  return redirect(
    Option.getOrElse(returnTarget, () => {
      return studioRoutes.generations.href();
    }),
  );
});

/**
 * Deletes one generation, returning to its group page when the form came from there.
 */
const deleteGeneration = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  yield* requireWrite(page);
  const ref = yield* refFrom(params);
  const body = yield* formBody(page.request);
  const studio = yield* CompositionService;
  const returnTarget = yield* groupReturnTarget(page, ref, body.get('returnTo'));

  return yield* deleteAndRedirect(page, studio.deleteGeneration(ref), returnTarget);
});

/**
 * Deletes a whole generation group and returns to the gallery.
 */
const deleteGroup = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  yield* requireWrite(page);
  const ref = yield* refFrom(params);
  // The form carries no fields, but an unreadable body is still rejected like on every other form action.
  yield* formBody(page.request);
  const studio = yield* CompositionService;

  return yield* deleteAndRedirect(page, studio.deleteBulk(ref), Option.none());
});

/**
 * Actions handling the Studio's native form submissions.
 */
export const formActions = (options: FrontendOptions) => {
  return {
    connect: createAction(studioRoutes.connect, async ({ request }) => {
      return await runPage(options, request, connectKey);
    }),
    deleteGeneration: createAction(studioRoutes.deleteGeneration, async ({ params, request }) => {
      return await runPage(options, request, (page) => {
        return deleteGeneration(page, params);
      });
    }),
    deleteGroup: createAction(studioRoutes.deleteGroup, async ({ params, request }) => {
      return await runPage(options, request, (page) => {
        return deleteGroup(page, params);
      });
    }),
    disconnect: createAction(studioRoutes.disconnect, async ({ request }) => {
      return await runPage(options, request, disconnectKey);
    }),
    pollGroup: createAction(studioRoutes.pollGroup, async ({ params, request }) => {
      return await runPage(options, request, (page) => {
        return pollGroupPage(page, params);
      });
    }),
  };
};
