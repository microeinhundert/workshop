import { Array, Effect, Option, Result, String } from 'effect';
import { formData } from 'remix/middleware/form-data';
import { createMatcher } from 'remix/route-pattern/match';
import { createController } from 'remix/router';

import { requireChatGptUser } from '@/app/http/chatgpt-identity';
import { ConnectionForm, decodeForm, DeletionForm, PollGroupForm } from '@/app/http/form-bodies';
import { connectionPage, galleryPage, refreshedGroupPage } from '@/app/http/page-programs';
import { type FrontendOptions, type PageRequest, redirect, refFrom, type RefParams, userAction } from '@/app/http/page-runtime';
import { errorResponse } from '@/app/http/responses';
import { CompositionService, type UserPorts } from '@/app/studio-service';
import type { StudioFailure } from '@/shared/model/errors';
import type { GenerationRef } from '@/shared/model/identity';
import { studioRoutes } from '@/shared/ui/routes';

/**
 * Matches a group page path, used to validate where a delete form asks to return to.
 */
const GROUP_MATCHER = createMatcher(studioRoutes.pages.group.pattern);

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
const requestedGroup = (page: PageRequest, returnTo: string | undefined) => {
  if (returnTo === undefined || !String.startsWith('/batches/')(returnTo)) {
    return Option.none<RefParams>();
  }

  return Option.map(Option.fromNullishOr(GROUP_MATCHER.match(returnTo, { baseURL: page.url })), (match) => {
    return match.params;
  });
};

/**
 * Returns to the owning group page after deleting one of its members, when the form asked for it.
 * Only a group that really contains the member is accepted, so the form cannot redirect elsewhere.
 */
const groupReturnTarget = Effect.fnUntraced(function* (page: PageRequest, ref: GenerationRef, returnTo: string | undefined) {
  const params = requestedGroup(page, returnTo);

  if (Option.isNone(params)) {
    return Option.none<string>();
  }

  const group = yield* refFrom(params.value);
  const isMember = yield* isGroupMember(group, ref);

  if (!isMember) {
    return Option.none<string>();
  }

  return Option.some(studioRoutes.pages.group.href({ ...params.value }));
});

/**
 * Handles the group page's refresh form, polling from the submitted member cursor.
 */
const pollGroupPage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  const ref = yield* refFrom(params);
  const form = yield* decodeForm(PollGroupForm, page.form);

  return yield* refreshedGroupPage(page, ref, form.poll_cursor ?? 0);
});

/**
 * Saves a submitted BFL API key; a rejected key re-renders the connection page with the reason.
 */
const connectKey = Effect.fnUntraced(function* (page: PageRequest) {
  const form = yield* Effect.result(decodeForm(ConnectionForm, page.form));

  if (Result.isFailure(form)) {
    return yield* connectionPage(page, 'Enter a valid BFL API key.', 400);
  }

  const studio = yield* CompositionService;
  const outcome = yield* Effect.result(studio.connect(form.success.key));

  if (Result.isFailure(outcome)) {
    return yield* connectionPage(page, outcome.failure.message, errorResponse(outcome.failure).status);
  }

  return redirect(`${studioRoutes.pages.connection.href()}?notice=connected`);
});

/**
 * Removes the saved BFL API key and confirms it on the connection page.
 */
const disconnectKey = Effect.fnUntraced(function* () {
  const studio = yield* CompositionService;
  yield* studio.disconnect();

  return redirect(`${studioRoutes.pages.connection.href()}?notice=removed`);
});

/**
 * Runs a deletion and redirects to the return target or the gallery; a failure re-renders the gallery with the reason.
 */
const deleteAndRedirect = Effect.fnUntraced(function* <Deleted>(page: PageRequest, deletion: Effect.Effect<Deleted, StudioFailure, UserPorts>, returnTarget: Option.Option<string>) {
  const outcome = yield* Effect.result(deletion);

  if (Result.isFailure(outcome)) {
    return yield* galleryPage(page, outcome.failure.message, errorResponse(outcome.failure).status);
  }

  return redirect(
    Option.getOrElse(returnTarget, () => {
      return studioRoutes.pages.generations.href();
    }),
  );
});

/**
 * Deletes one generation, returning to its group page when the form came from there.
 */
const deleteGeneration = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  const ref = yield* refFrom(params);
  const form = yield* decodeForm(DeletionForm, page.form);
  const studio = yield* CompositionService;
  const returnTarget = yield* groupReturnTarget(page, ref, form.returnTo);

  return yield* deleteAndRedirect(page, studio.deleteGeneration(ref), returnTarget);
});

/**
 * Deletes a whole generation group and returns to the gallery.
 */
const deleteGroup = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  const ref = yield* refFrom(params);
  const studio = yield* CompositionService;

  return yield* deleteAndRedirect(page, studio.deleteBulk(ref), Option.none());
});

/**
 * The controller of the Studio's native form submissions: signed-in users only, with the parsed form. Cross-origin
 * submissions never reach it, and an unreadable body parses as an empty form that the form schemas reject.
 */
export const formsController = (options: FrontendOptions) => {
  const { forms } = studioRoutes;

  return createController(forms, {
    actions: {
      connect: userAction(options, forms.connect, connectKey),
      deleteGeneration: userAction(options, forms.deleteGeneration, deleteGeneration),
      deleteGroup: userAction(options, forms.deleteGroup, deleteGroup),
      disconnect: userAction(options, forms.disconnect, disconnectKey),
      pollGroup: userAction(options, forms.pollGroup, pollGroupPage),
    },
    middleware: [requireChatGptUser, formData({ suppressErrors: true })],
  });
};
