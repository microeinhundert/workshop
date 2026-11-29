import { Effect, Layer, Result } from 'effect';
import { HttpServerResponse } from 'effect/http';

import { PRIVATE_UNCACHED } from '#src/app/http/cache-policies.ts';
import { errorResponse } from '#src/app/http/error-responses.ts';
import { formDecoder } from '#src/app/http/form-bodies.ts';
import { rejectedConnectionPage } from '#src/app/http/pages-controller.ts';
import { studioEndpoints, studioRoute } from '#src/app/http/studio-route.ts';
import { type PageRequest, userAction } from '#src/app/http/user-action.ts';
import { StudioService } from '#src/app/lib/studio-service.ts';
import { ConnectionFormSchema } from '#src/features/connections/model/connection-request.ts';
import { INVALID_KEY_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * Redirects to a page the browser then requests with GET, never cached: a completed form submission, so a reload does
 * not submit it again, and a reload of a form's action.
 */
const redirect = (location: string) => {
  return HttpServerResponse.redirect(location, {
    headers: {
      'cache-control': PRIVATE_UNCACHED,
    },
    status: 303,
  });
};

/**
 * Decodes a submitted connection form.
 */
const decodeConnectionForm = formDecoder(ConnectionFormSchema);

/**
 * Saves a submitted BFL API key; a rejected key re-renders the connection page with the reason.
 */
const connectKey = Effect.fnUntraced(function* (page: PageRequest) {
  const form = yield* Effect.result(decodeConnectionForm(page.form));

  if (Result.isFailure(form)) {
    return yield* rejectedConnectionPage(page, INVALID_KEY_NOTICE, 400);
  }

  const studio = yield* StudioService;
  const outcome = yield* Effect.result(studio.connect(form.success));

  if (Result.isFailure(outcome)) {
    return yield* rejectedConnectionPage(page, outcome.failure.message, errorResponse(outcome.failure).status);
  }

  return redirect(
    StudioRoute.print(
      StudioRoute.Connection({
        search: {
          notice: 'connected',
        },
      }),
    ),
  );
});

/**
 * Removes the saved BFL API key and confirms it on the connection page.
 */
const disconnectKey = Effect.fnUntraced(function* () {
  const studio = yield* StudioService;
  yield* studio.disconnect();

  return redirect(
    StudioRoute.print(
      StudioRoute.Connection({
        search: {
          notice: 'removed',
        },
      }),
    ),
  );
});

/**
 * Sends a reload of the page the server answered a rejected key with, which the browser requests from the form's
 * action, to the connection page, since only a posted form carries a key.
 */
const reloadConnection = () => {
  return Effect.succeed(redirect(StudioRoute.print(StudioRoute.Connection())));
};

/**
 * The routes of the Studio's native form submissions: signed-in users only, with the parsed form. Cross-origin
 * submissions never reach them, and an unreadable body parses as an empty form that the form schemas reject.
 */
export const formRoutes = Layer.mergeAll(
  studioRoute(studioEndpoints.forms.connect, userAction(studioEndpoints.forms.connect, connectKey)),
  studioRoute(studioEndpoints.forms.connectReload, userAction(studioEndpoints.forms.connectReload, reloadConnection)),
  studioRoute(studioEndpoints.forms.disconnect, userAction(studioEndpoints.forms.disconnect, disconnectKey)),
);
