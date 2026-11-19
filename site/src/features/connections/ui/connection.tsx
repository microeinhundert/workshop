import { Effect, MutableRef } from 'effect';
import { clientEntry, type Handle, on, type RemixNode } from 'remix/component';

import { refreshFrame, updateView } from '@/shared/ui/effects';
import { PageFooter } from '@/shared/ui/page-layout';
import { studioClientEntry, studioRoutes } from '@/shared/ui/routes';
import { mergeState } from '@/shared/ui/state';

interface ConnectionProps {
  readonly connected: boolean;
  readonly error?: boolean;
  readonly message?: string;
}

/**
 * Client-side state of the connection page: whether a frame reload is running and the
 * last request failure to show instead of the server message.
 */
interface ConnectionState {
  readonly error: string;
  readonly isBusy: boolean;
}

type SubmitListener = (event: SubmitEvent & { readonly currentTarget: HTMLFormElement }) => void;

interface ConnectionCardProps {
  readonly connected: boolean;
  readonly error: string;
  readonly hasError: boolean;
  readonly isBusy: boolean;
  readonly message?: string;
  readonly onSubmit: SubmitListener;
}

interface KeyFormProps {
  readonly connected: boolean;
  readonly isBusy: boolean;
  readonly onSubmit: SubmitListener;
}

interface DisconnectRowProps {
  readonly isBusy: boolean;
  readonly onSubmit: SubmitListener;
}

interface SetupStepProps {
  readonly children?: RemixNode;
  readonly number: string;
  readonly title: string;
}

/**
 * Label of the key form's submit button, which reflects a running verification and
 * whether a key is already saved.
 */
const submitLabel = (isBusy: boolean, isConnected: boolean) => {
  if (isBusy) {
    return 'Verifying…';
  }

  if (isConnected) {
    return 'Update connection';
  }

  return 'Connect BFL';
};

/**
 * Text of the status notice: a client-side request failure wins over the message the
 * server rendered with the page.
 */
const statusText = (error: string, message: string | undefined) => {
  if (error !== '') {
    return error;
  }

  return message ?? '';
};

/**
 * Registers the frame reload listeners for the component's lifetime.
 */
const listenToFrameReloads = (handle: Handle<ConnectionProps>, state: MutableRef.MutableRef<ConnectionState>) => {
  handle.frame.addEventListener(
    'reloadStart',
    () => {
      mergeState(state, { error: '', isBusy: true });
      void handle.update();
    },
    { signal: handle.signal },
  );
  handle.frame.addEventListener(
    'reloadComplete',
    () => {
      mergeState(state, { isBusy: false });
      void handle.update();
    },
    { signal: handle.signal },
  );
};

/**
 * Marks the page busy while its frame reloads and idle again afterwards. Frame lifecycle
 * events run after reconciliation has updated server props, so the state stays in sync.
 * The listeners are registered after the first commit, which only happens in the browser: server
 * rendering has no frame events and its lifetime signal is a stub that Workers reject.
 */
const trackFrameReloads = (handle: Handle<ConnectionProps>, state: MutableRef.MutableRef<ConnectionState>) => {
  handle.queueTask(() => {
    listenToFrameReloads(handle, state);
  });
};

/**
 * Posts a connection form through a frame reload and shows the failure message when the
 * request cannot complete. The form is cleared first so the key never lingers in the page.
 */
const submitForm = (handle: Handle<ConnectionProps>, state: MutableRef.MutableRef<ConnectionState>, form: HTMLFormElement) => {
  if (MutableRef.get(state).isBusy) {
    return;
  }

  const body = new FormData(form);
  form.reset();

  const request = refreshFrame(handle.frame, { body, method: 'POST', src: form.action }).pipe(
    Effect.catchTag('ViewRequestError', (failure) => {
      return Effect.gen(function* () {
        mergeState(state, { error: failure.message });
        yield* updateView(handle);
      });
    }),
  );

  Effect.runFork(request, { signal: handle.signal });
};

/**
 * Creates the submit listener shared by the connect and disconnect forms, replacing the
 * browser's navigation with a frame reload.
 */
const submitListener = (handle: Handle<ConnectionProps>, state: MutableRef.MutableRef<ConnectionState>): SubmitListener => {
  return (event) => {
    event.preventDefault();
    submitForm(handle, state, event.currentTarget);
  };
};

/**
 * Breadcrumb line and page heading introducing the connection setup.
 */
const ConnectionHeading = () => {
  return () => {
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
};

/**
 * Form that submits a new BFL API key for verification and storage.
 */
const KeyForm = (handle: Handle<KeyFormProps>) => {
  return () => {
    return (
      <form action={studioRoutes.forms.connect.href()} id="connection-form" method="post" mix={on('submit', handle.props.onSubmit)}>
        <label for="key">API key</label>
        <input
          aria-describedby="key-help"
          autocomplete="off"
          disabled={handle.props.isBusy}
          id="key"
          maxlength={4096}
          minlength={8}
          name="key"
          placeholder="Paste your BFL API key"
          required
          spellcheck="false"
          type="password"
        />
        <p class="field-help" id="key-help">
          Encrypted on the server. Never shared in your conversation.
        </p>
        <button class="button button-primary" disabled={handle.props.isBusy} id="connect" type="submit">
          {submitLabel(handle.props.isBusy, handle.props.connected)}
        </button>
      </form>
    );
  };
};

/**
 * Confirmation that a key is saved, with the form that removes it.
 */
const DisconnectRow = (handle: Handle<DisconnectRowProps>) => {
  return () => {
    return (
      <div class="disconnect-row" id="disconnect-row">
        <span>A key is securely saved.</span>
        <form action={studioRoutes.forms.disconnect.href()} method="post" mix={on('submit', handle.props.onSubmit)}>
          <button class="text-button" disabled={handle.props.isBusy} id="disconnect" type="submit">
            Remove saved key
          </button>
        </form>
      </div>
    );
  };
};

/**
 * Card showing the BFL connection state, the key form, the latest status notice and,
 * once connected, the option to remove the saved key.
 */
const ConnectionCard = (handle: Handle<ConnectionCardProps>) => {
  return () => {
    const { connected, error, hasError, isBusy, message, onSubmit } = handle.props;

    return (
      <section aria-labelledby="connection-title" class="connection-card">
        <div class="connection-card-top">
          <span aria-hidden="true" class="provider-monogram">
            BFL
          </span>
          <span class="state-pill" data-state={connected ? 'ready' : 'idle'} id="connection-state">
            {connected ? 'Connected' : 'Not connected'}
          </span>
        </div>
        <h2 id="connection-title">Black Forest Labs</h2>
        <p class="card-description">Your API key connects Studio to FLUX 3 Image.</p>
        <KeyForm connected={connected} isBusy={isBusy} onSubmit={onSubmit} />
        <p aria-live="polite" class="connection-notice" data-state={hasError ? 'error' : 'success'} id="status" role="status">
          {statusText(error, message)}
        </p>
        {connected && <DisconnectRow isBusy={isBusy} onSubmit={onSubmit} />}
      </section>
    );
  };
};

/**
 * One numbered step of the setup guide.
 */
const SetupStep = (handle: Handle<SetupStepProps>) => {
  return () => {
    return (
      <li>
        <span aria-hidden="true" class="step-number">
          {handle.props.number}
        </span>
        <div>
          <h3>{handle.props.title}</h3>
          {handle.props.children}
        </div>
      </li>
    );
  };
};

/**
 * Guide explaining how to get a BFL key, connect it and return to the conversation.
 */
const SetupGuide = () => {
  return () => {
    return (
      <section aria-labelledby="guide-title" class="connection-guide">
        <p class="eyebrow">A MOMENT TO SET UP</p>
        <h2 id="guide-title">Then, back to the ideas.</h2>
        <ol class="setup-steps">
          <SetupStep number="01" title="Get your API key">
            <p>
              Open the{' '}
              <a href="https://dashboard.bfl.ai/" rel="noopener" target="_blank">
                BFL Dashboard
              </a>
              , select your organization or project, and create an API key.
            </p>
          </SetupStep>
          <SetupStep number="02" title="Connect securely">
            <p>Ensure your BFL account has credits, then paste the key here. Verification doesn’t generate an image.</p>
          </SetupStep>
          <SetupStep number="03" title="Continue in ChatGPT">
            <p>Return to your conversation and say “BFL is connected.” Your drafts and references will be waiting.</p>
          </SetupStep>
        </ol>
        <a class="return-link" href={studioRoutes.pages.generations.href()}>
          Explore your generations ↗
        </a>
      </section>
    );
  };
};

/**
 * Interactive connection page where the user saves, replaces or removes their BFL key.
 */
export const Connection = clientEntry<ConnectionProps>(studioClientEntry('Connection'), (handle) => {
  const state = MutableRef.make<ConnectionState>({ error: '', isBusy: false });
  trackFrameReloads(handle, state);
  const onSubmit = submitListener(handle, state);

  return () => {
    const { error, isBusy } = MutableRef.get(state);
    const hasError = error !== '' || handle.props.error === true;

    return (
      <main class="workspace" id="main">
        <div class="page connection-page">
          <ConnectionHeading />
          <div class="connection-layout">
            <ConnectionCard connected={handle.props.connected} error={error} hasError={hasError} isBusy={isBusy} message={handle.props.message} onSubmit={onSubmit} />
            <SetupGuide />
          </div>
          <PageFooter />
        </div>
      </main>
    );
  };
});
