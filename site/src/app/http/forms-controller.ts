import { Effect, Result } from 'effect';
import { SuperHeaders } from 'remix/headers';
import { formData } from 'remix/middleware/form-data';
import { createRedirectResponse } from 'remix/response/redirect';
import { createController } from 'remix/router';

import { requireChatGptUser } from '@/app/http/chatgpt-identity';
import { errorResponse } from '@/app/http/error-responses';
import { formDecoder } from '@/app/http/form-bodies';
import type { PageRequest } from '@/app/http/page-render';
import { connectionPage } from '@/app/http/pages-controller';
import { type FrontendOptions, userAction } from '@/app/http/user-action';
import { StudioService } from '@/app/lib/studio-service';
import { ConnectionFormSchema } from '@/features/connections/model/connection-request';
import { INVALID_KEY_NOTICE } from '@/features/connections/model/connection-view';
import { studioRoutes } from '@/shared/routes/studio-routes';

/**
 * Redirects a completed form submission so a reload does not submit it again.
 */
const redirect = (location: string) => {
  return createRedirectResponse(location, { headers: new SuperHeaders({ cacheControl: { noStore: true, private: true } }), status: 303 });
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
  const outcome = yield* Effect.result(studio.connect(form.success.key));

  if (Result.isFailure(outcome)) {
    return yield* connectionPage(page, outcome.failure.message, errorResponse(outcome.failure).status);
  }

  return redirect(studioRoutes.pages.connection.href(null, { searchParams: { notice: 'connected' } }));
});

/**
 * Removes the saved BFL API key and confirms it on the connection page.
 */
const disconnectKey = Effect.fnUntraced(function* () {
  const studio = yield* StudioService;
  yield* studio.disconnect();

  return redirect(studioRoutes.pages.connection.href(null, { searchParams: { notice: 'removed' } }));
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
      disconnect: userAction(options, forms.disconnect, disconnectKey),
    },
    middleware: [requireChatGptUser, formData({ suppressErrors: true })],
  });
};
