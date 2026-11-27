import { Effect, Result } from 'effect';
import { SuperHeaders } from 'remix/headers';
import { formData } from 'remix/middleware/form-data';
import { createRedirectResponse } from 'remix/response/redirect';
import { createController } from 'remix/router';

import { PRIVATE_UNCACHED } from '#src/app/http/cache-policies.ts';
import { requireChatGptUser } from '#src/app/http/chatgpt-identity.ts';
import { errorResponse } from '#src/app/http/error-responses.ts';
import { formDecoder } from '#src/app/http/form-bodies.ts';
import type { PageRequest } from '#src/app/http/page-render.ts';
import { connectionPage } from '#src/app/http/pages-controller.ts';
import { type FrontendOptions, userAction } from '#src/app/http/user-action.ts';
import { StudioService } from '#src/app/lib/studio-service.ts';
import { ConnectionFormSchema } from '#src/features/connections/model/connection-request.ts';
import { INVALID_KEY_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * Redirects to a page the browser then requests with GET, never cached: a completed form submission, so a reload does
 * not submit it again, and a reload of a form's action.
 */
const redirect = (location: string) => {
  return createRedirectResponse(location, {
    headers: new SuperHeaders({
      cacheControl: PRIVATE_UNCACHED,
    }),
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
    return yield* connectionPage(page, INVALID_KEY_NOTICE, 400);
  }

  const studio = yield* StudioService;
  const outcome = yield* Effect.result(studio.connect(form.success));

  if (Result.isFailure(outcome)) {
    return yield* connectionPage(page, outcome.failure.message, errorResponse(outcome.failure).status);
  }

  return redirect(
    studioRoutes.pages.connection.href(null, {
      searchParams: {
        notice: 'connected',
      },
    }),
  );
});

/**
 * Removes the saved BFL API key and confirms it on the connection page.
 */
const disconnectKey = Effect.fnUntraced(function* () {
  const studio = yield* StudioService;
  yield* studio.disconnect();

  return redirect(
    studioRoutes.pages.connection.href(null, {
      searchParams: {
        notice: 'removed',
      },
    }),
  );
});

/**
 * Sends a reload of the page the server answered a rejected key with, which the browser requests from the form's
 * action, to the connection page, since only a posted form carries a key.
 */
const reloadConnection = () => {
  return redirect(studioRoutes.pages.connection.href());
};

/**
 * The controller of the Studio's native form submissions: signed-in users only, with the parsed form. Cross-origin
 * submissions never reach it, and an unreadable body parses as an empty form that the form schemas reject.
 */
export const formsController = (options: FrontendOptions) => {
  const { forms } = studioRoutes;

  return createController(forms, {
    actions: {
      connect: userAction(options, forms.connect, connectKey),
      connectReload: reloadConnection,
      disconnect: userAction(options, forms.disconnect, disconnectKey),
    },
    middleware: [
      requireChatGptUser,
      formData({
        suppressErrors: true,
      }),
    ],
  });
};
