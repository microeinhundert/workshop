import { Effect } from 'effect';
import { clientEntry, on } from 'remix/component';

import { refreshFrame, updateView } from '@/shared/ui/effects';
import { PageFooter } from '@/shared/ui/page-layout';
import { studioRoutes } from '@/shared/ui/routes';

interface ConnectionProps {
  connected: boolean;
  error?: boolean;
  message?: string;
}

const submitLabel = (isBusy: boolean, isConnected: boolean) => {
  if (isBusy) {
    return 'Verifying…';
  }
  if (isConnected) {
    return 'Update connection';
  }
  return 'Connect BFL';
};

const statusText = (error: string, message: string | undefined) => {
  if (error !== '') {
    return error;
  }
  return message ?? '';
};

export const Connection = clientEntry<ConnectionProps>('/assets/studio.js#Connection', (handle) => {
  let isBusy = false;
  let error = '';
  // Frame lifecycle events run after reconciliation has updated server props.
  handle.frame.addEventListener(
    'reloadStart',
    () => {
      isBusy = true;
      error = '';
      void handle.update();
    },
    { signal: handle.signal },
  );
  handle.frame.addEventListener(
    'reloadComplete',
    () => {
      isBusy = false;
      void handle.update();
    },
    { signal: handle.signal },
  );
  const submit = (form: HTMLFormElement) => {
    if (isBusy) {
      return;
    }
    const body = new FormData(form);
    form.reset();
    const request = refreshFrame(handle.frame, { body, method: 'POST', src: form.action }).pipe(
      Effect.catchTag('ViewRequestError', (failure) => {
        return Effect.gen(function* () {
          error = failure.message;
          yield* updateView(handle);
        });
      }),
    );
    Effect.runFork(request, { signal: handle.signal });
  };
  const submitEvent = (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    submit(event.currentTarget);
  };
  return () => {
    const hasError = error !== '' || handle.props.error === true;
    return (
      <main id="main" class="workspace">
        <div class="page connection-page">
          <div class="page-topline">
            <span>Studio / Connection</span>
            <span class="private-label">
              <span class="privacy-dot" aria-hidden="true" />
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
          <div class="connection-layout">
            <section class="connection-card" aria-labelledby="connection-title">
              <div class="connection-card-top">
                <span class="provider-monogram" aria-hidden="true">
                  BFL
                </span>
                <span id="connection-state" class="state-pill" data-state={handle.props.connected ? 'ready' : 'idle'}>
                  {handle.props.connected ? 'Connected' : 'Not connected'}
                </span>
              </div>
              <h2 id="connection-title">Black Forest Labs</h2>
              <p class="card-description">Your API key connects Studio to FLUX 3 Image.</p>
              <form id="connection-form" action={studioRoutes.connect.href()} method="post" mix={on('submit', submitEvent)}>
                <label for="key">API key</label>
                <input
                  id="key"
                  name="key"
                  type="password"
                  autocomplete="off"
                  spellcheck="false"
                  minlength={8}
                  maxlength={4096}
                  required
                  aria-describedby="key-help"
                  placeholder="Paste your BFL API key"
                  disabled={isBusy}
                />
                <p id="key-help" class="field-help">
                  Encrypted on the server. Never shared in your conversation.
                </p>
                <button id="connect" class="button button-primary" type="submit" disabled={isBusy}>
                  {submitLabel(isBusy, handle.props.connected)}
                </button>
              </form>
              <p id="status" role="status" aria-live="polite" class="connection-notice" data-state={hasError ? 'error' : 'success'}>
                {statusText(error, handle.props.message)}
              </p>
              {handle.props.connected && (
                <div class="disconnect-row" id="disconnect-row">
                  <span>A key is securely saved.</span>
                  <form action={studioRoutes.disconnect.href()} method="post" mix={on('submit', submitEvent)}>
                    <button id="disconnect" class="text-button" type="submit" disabled={isBusy}>
                      Remove saved key
                    </button>
                  </form>
                </div>
              )}
            </section>
            <section class="connection-guide" aria-labelledby="guide-title">
              <p class="eyebrow">A MOMENT TO SET UP</p>
              <h2 id="guide-title">Then, back to the ideas.</h2>
              <ol class="setup-steps">
                <li>
                  <span class="step-number" aria-hidden="true">
                    01
                  </span>
                  <div>
                    <h3>Get your API key</h3>
                    <p>
                      Open the{' '}
                      <a href="https://dashboard.bfl.ai/" target="_blank" rel="noopener">
                        BFL Dashboard
                      </a>
                      , select your organization or project, and create an API key.
                    </p>
                  </div>
                </li>
                <li>
                  <span class="step-number" aria-hidden="true">
                    02
                  </span>
                  <div>
                    <h3>Connect securely</h3>
                    <p>Ensure your BFL account has credits, then paste the key here. Verification doesn’t generate an image.</p>
                  </div>
                </li>
                <li>
                  <span class="step-number" aria-hidden="true">
                    03
                  </span>
                  <div>
                    <h3>Continue in ChatGPT</h3>
                    <p>Return to your conversation and say “BFL is connected.” Your drafts and references will be waiting.</p>
                  </div>
                </li>
              </ol>
              <a class="return-link" href={studioRoutes.generations.href()}>
                Explore your generations ↗
              </a>
            </section>
          </div>
          <PageFooter />
        </div>
      </main>
    );
  };
});
