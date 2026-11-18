import { Effect } from 'effect';
import { clientEntry, on } from 'remix/component';
import type { Handle } from 'remix/component';
import { PageFooter } from './layout.tsx';
import { studioRoutes } from './routes.ts';
import { refreshFrame, updateView } from './effects.ts';
export const Connection = clientEntry(
  '/assets/studio.js#Connection',
  function Connection(
    handle: Handle<{ connected: boolean; message?: string; error?: boolean }>,
  ) {
    let busy = false,
      error = '';
    // Frame lifecycle events run after reconciliation has updated server props.
    handle.frame.addEventListener(
      'reloadStart',
      () => {
        busy = true;
        error = '';
        void handle.update();
      },
      { signal: handle.signal },
    );
    handle.frame.addEventListener(
      'reloadComplete',
      () => {
        busy = false;
        void handle.update();
      },
      { signal: handle.signal },
    );
    const submit = (form: HTMLFormElement) => {
      if (busy) return;
      const body = new FormData(form);
      form.reset();
      Effect.runFork(
        refreshFrame(handle.frame, { src: form.action, method: 'POST', body }).pipe(
          Effect.catchTag('ViewRequestError', (failure) =>
            Effect.sync(() => {
              error = failure.message;
            }).pipe(Effect.andThen(updateView(handle))),
          ),
        ),
        { signal: handle.signal },
      );
    };
    return () => (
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
                <span
                  id="connection-state"
                  class="state-pill"
                  data-state={handle.props.connected ? 'ready' : 'idle'}
                >
                  {handle.props.connected ? 'Connected' : 'Not connected'}
                </span>
              </div>
              <h2 id="connection-title">Black Forest Labs</h2>
              <p class="card-description">
                Your API key connects Studio to FLUX 3 Image.
              </p>
              <form
                id="connection-form"
                action={studioRoutes.connect.href()}
                method="post"
                mix={on('submit', (event) => {
                  event.preventDefault();
                  submit(event.currentTarget);
                })}
              >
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
                  disabled={busy}
                />
                <p id="key-help" class="field-help">
                  Encrypted on the server. Never shared in your conversation.
                </p>
                <button
                  id="connect"
                  class="button button-primary"
                  type="submit"
                  disabled={busy}
                >
                  {busy
                    ? 'Verifying…'
                    : handle.props.connected
                      ? 'Update connection'
                      : 'Connect BFL'}
                </button>
              </form>
              <p
                id="status"
                role="status"
                aria-live="polite"
                class="connection-notice"
                data-state={error || handle.props.error ? 'error' : 'success'}
              >
                {error || handle.props.message || ''}
              </p>
              {handle.props.connected && (
                <div class="disconnect-row" id="disconnect-row">
                  <span>A key is securely saved.</span>
                  <form
                    action={studioRoutes.disconnect.href()}
                    method="post"
                    mix={on('submit', (event) => {
                      event.preventDefault();
                      submit(event.currentTarget);
                    })}
                  >
                    <button
                      id="disconnect"
                      class="text-button"
                      type="submit"
                      disabled={busy}
                    >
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
                      <a
                        href="https://dashboard.bfl.ai/"
                        target="_blank"
                        rel="noopener"
                      >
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
                    <p>
                      Ensure your BFL account has credits, then paste the key here.
                      Verification doesn’t generate an image.
                    </p>
                  </div>
                </li>
                <li>
                  <span class="step-number" aria-hidden="true">
                    03
                  </span>
                  <div>
                    <h3>Continue in ChatGPT</h3>
                    <p>
                      Return to your conversation and say “BFL is connected.” Your
                      drafts and references will be waiting.
                    </p>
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
  },
);
