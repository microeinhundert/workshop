import { Effect, Option, Result, Schema } from 'effect';
import { Atom, type AtomRegistry } from 'effect/reactivity';
import { clientEntry, type Handle, on } from 'remix/component';

import {
  CONNECTED_NOTICE,
  connectionLabel,
  type ConnectionNotice,
  connectionTone,
  type ConnectionView,
  INVALID_KEY_NOTICE,
  noticeTone,
  REMOVED_NOTICE,
  submitLabel,
} from '@/features/connections/model/connection-display';
import { SetupGuide } from '@/features/connections/ui/setup-guide';
import { callFailureMessage, type StreamFailure, StudioClient } from '@/shared/rpc/studio-client';
import { ConnectionRequestSchema } from '@/shared/rpc/studio-rpcs';
import { useState } from '@/shared/ui/component-atoms';
import { formHandler, mutate } from '@/shared/ui/component-effects';
import { PageFooter } from '@/shared/ui/page-layout';
import { studioClientEntry, studioRoutes } from '@/shared/ui/routes';

/**
 * Props of the connection page: what it showed when the server rendered it.
 */
interface ConnectionProps {
  readonly notice: ConnectionNotice;
}

/**
 * The submit handlers of the connection page's forms.
 */
interface ConnectionForms {
  readonly connect: ReturnType<typeof formHandler>;
  readonly disconnect: ReturnType<typeof formHandler>;
}

/**
 * Decodes the key the connection form submitted.
 */
const decodeKeyForm = Schema.decodeUnknownEffect(Schema.fromFormData(ConnectionRequestSchema));

/**
 * Runs a connection change: the page is busy while it runs, then shows whether a key is saved and the confirmation,
 * or keeps its state and shows why the change failed.
 */
const changeConnection = Effect.fnUntraced(function* (view: Atom.Writable<ConnectionView>, change: Effect.Effect<{ readonly connected: boolean }, StreamFailure, AtomRegistry.AtomRegistry>, confirmation: string) {
  yield* Atom.update(view, (current) => {
    return { ...current, busy: true };
  });

  const outcome = yield* Effect.result(change);

  yield* Atom.update(view, (current) => {
    return Result.match(outcome, {
      onFailure: (failure) => {
        return { ...current, busy: false, failed: true, message: callFailureMessage(failure) };
      },
      onSuccess: (state) => {
        return { busy: false, connected: state.connected, failed: false, message: confirmation };
      },
    });
  });
});

/**
 * Verifies and saves the key the form submitted; a key that is not even well-formed is rejected on the page.
 */
const connectKey = Effect.fnUntraced(function* (view: Atom.Writable<ConnectionView>, data: FormData) {
  const form = yield* Effect.option(decodeKeyForm(data));

  if (Option.isNone(form)) {
    return yield* Atom.update(view, (current) => {
      return { ...current, failed: true, message: INVALID_KEY_NOTICE };
    });
  }

  return yield* changeConnection(view, mutate(StudioClient.mutation('Connect'), { payload: form.value }), CONNECTED_NOTICE);
});

/**
 * Removes the saved key.
 */
const disconnectKey = (view: Atom.Writable<ConnectionView>) => {
  return changeConnection(view, mutate(StudioClient.mutation('Disconnect'), { payload: undefined }), REMOVED_NOTICE);
};

/**
 * Breadcrumb line and page heading introducing the connection setup.
 */
const connectionHeading = () => {
  return (
    <>
      <div class="page-topline">
        <span>Studio / Connection</span>
        <span class="private-label">
          <span aria-hidden="true" class="privacy-dot" />
          Private setup
        </span>
      </div>
      <header class="page-heading">
        <div>
          <p class="eyebrow">THE ENGINE BEHIND YOUR IMAGES</p>
          <h1>
            A direct connection<span class="heading-dot">.</span>
          </h1>
          <p class="intro">Connect Black Forest Labs. Keep creating in chat.</p>
        </div>
      </header>
    </>
  );
};

/**
 * The form that submits a new BFL API key for verification and storage; it posts to the server without JavaScript.
 */
const keyForm = (view: ConnectionView, forms: ConnectionForms) => {
  return (
    <form action={studioRoutes.forms.connect.href()} id="connection-form" method="post" mix={on('submit', forms.connect)}>
      <label for="key">API key</label>
      <input aria-describedby="key-help" autocomplete="off" disabled={view.busy} id="key" maxlength={4096} minlength={8} name="key" placeholder="Paste your BFL API key" required spellcheck="false" type="password" />
      <p class="field-help" id="key-help">
        Encrypted on the server. Never shared in your conversation.
      </p>
      <button class="button button-primary" disabled={view.busy} id="connect" type="submit">
        {submitLabel(view)}
      </button>
    </form>
  );
};

/**
 * Confirmation that a key is saved, with the form that removes it.
 */
const disconnectRow = (view: ConnectionView, forms: ConnectionForms) => {
  return (
    <div class="disconnect-row" id="disconnect-row">
      <span>A key is securely saved.</span>
      <form action={studioRoutes.forms.disconnect.href()} method="post" mix={on('submit', forms.disconnect)}>
        <button class="text-button" disabled={view.busy} id="disconnect" type="submit">
          Remove saved key
        </button>
      </form>
    </div>
  );
};

/**
 * The card showing the BFL connection state, the key form, the latest notice and, once connected, the option to
 * remove the saved key.
 */
const connectionCard = (view: ConnectionView, forms: ConnectionForms) => {
  return (
    <section aria-labelledby="connection-title" class="connection-card">
      <div class="connection-card-top">
        <span aria-hidden="true" class="provider-monogram">
          BFL
        </span>
        <span class="state-pill" data-state={connectionTone(view)} id="connection-state">
          {connectionLabel(view)}
        </span>
      </div>
      <h2 id="connection-title">Black Forest Labs</h2>
      <p class="card-description">Your API key connects Studio to FLUX 3 Image.</p>
      {keyForm(view, forms)}
      <p aria-live="polite" class="connection-notice" data-state={noticeTone(view)} id="status" role="status">
        {view.message}
      </p>
      {view.connected && disconnectRow(view, forms)}
    </section>
  );
};

/**
 * The connection page where the user saves, replaces or removes their BFL key. With JavaScript the forms call the
 * Studio RPCs and update the page in place; without it they post to the server.
 */
const ConnectionPage = (handle: Handle<ConnectionProps>) => {
  const view = useState<ConnectionProps, ConnectionView>(handle, { ...handle.props.notice, busy: false });

  const forms: ConnectionForms = {
    connect: formHandler(handle, (data) => {
      return connectKey(view.atom, data);
    }),
    disconnect: formHandler(handle, () => {
      return disconnectKey(view.atom);
    }),
  };

  return () => {
    return (
      <main class="workspace" id="main">
        <div class="page connection-page">
          {connectionHeading()}
          <div class="connection-layout">
            {connectionCard(view.read(), forms)}
            <SetupGuide />
          </div>
          <PageFooter />
        </div>
      </main>
    );
  };
};

/**
 * The connection page, hydrated in the browser from the Studio client bundle.
 */
export const Connection = clientEntry(studioClientEntry('Connection'), ConnectionPage);
