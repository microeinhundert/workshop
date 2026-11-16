// worker/studio.html
var studio_default = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta
      name="viewport"
      content="width=device-width,initial-scale=1,viewport-fit=cover"
    />
    <title>Connection \xB7 FLUX Person Compose Studio</title>
    <style>
      @layer base, components, page;
@layer base {
  :root {
    color-scheme: light;
    --canvas: #f8f9f6;
    --surface: #fff;
    --ink: #202723;
    --muted: #69716b;
    --line: #e1e5de;
    --soft: #eef1eb;
    --sage: #6f8069;
    --danger: #a54136;
    --rail: 224px;
  }
  * {
    box-sizing: border-box;
  }
  body {
    margin: 0;
    background: var(--canvas);
    color: var(--ink);
    font:
      14px/1.6 -apple-system,
      BlinkMacSystemFont,
      'Segoe UI',
      sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  a {
    color: inherit;
    text-underline-offset: 4px;
  }
  button,
  input {
    font: inherit;
  }
  button,
  a,
  input,
  summary {
    -webkit-tap-highlight-color: transparent;
  }
  button {
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.55;
    cursor: wait;
  }
  a:focus-visible,
  button:focus-visible,
  input:focus-visible,
  summary:focus-visible {
    outline: 2px solid var(--sage);
    outline-offset: 4px;
  }
  p,
  h1,
  h2,
  h3,
  figure {
    margin: 0;
  }
  h1 {
    font-size: clamp(32px, 3.3vw, 48px);
    line-height: 1.12;
    letter-spacing: -0.055em;
    font-weight: 500;
  }
  h2 {
    font-size: 24px;
    line-height: 1.25;
    letter-spacing: -0.035em;
    font-weight: 500;
  }
  h3 {
    font-size: 14px;
    font-weight: 600;
  }
  svg {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
  }
  [hidden] {
    display: none !important;
  }
  ::selection {
    background: #dce7d5;
  }
  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      animation: none !important;
      transition: none !important;
      scroll-behavior: auto !important;
    }
  }
}
@layer components {
  .sidebar {
    width: var(--rail);
    position: fixed;
    inset: 0 auto 0 0;
    display: flex;
    flex-direction: column;
    padding: 39px 22px 24px;
    border-right: 1px solid var(--line);
    background: var(--canvas);
    z-index: 5;
  }
  .brand {
    display: flex;
    flex-direction: column;
    text-decoration: none;
    margin: 0 16px;
    align-self: flex-start;
  }
  .brand-word {
    font-size: 32px;
    letter-spacing: -0.075em;
    font-weight: 800;
    line-height: 1.15;
  }
  .brand-dot {
    font-size: 19px;
    display: inline-block;
    margin-left: 7px;
    font-weight: 400;
    vertical-align: top;
    padding-top: 3px;
  }
  .brand-caption {
    font-size: 10px;
    letter-spacing: 0.035em;
    margin-top: 6px;
    color: var(--muted);
  }
  .sidebar nav {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 54px;
  }
  .nav-link {
    padding: 11px 14px;
    min-height: 44px;
    border-radius: 7px;
    display: flex;
    gap: 12px;
    align-items: center;
    color: var(--muted);
    text-decoration: none;
    font-size: 14px;
    transition:
      background 0.15s,
      color 0.15s;
  }
  .nav-link:hover {
    background: var(--soft);
    color: var(--ink);
  }
  .nav-link[aria-current] {
    background: var(--ink);
    color: #fff;
  }
  .sidebar-footer {
    margin-top: auto;
    padding: 20px 14px 0;
    border-top: 1px solid var(--line);
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--muted);
    font-size: 11px;
  }
  .privacy-dot {
    display: inline-block;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--sage);
    flex-shrink: 0;
  }
  .skip-link {
    position: fixed;
    z-index: 10;
    left: 16px;
    top: -70px;
    padding: 10px 16px;
    background: var(--ink);
    color: white;
    border-radius: 6px;
  }
  .skip-link:focus {
    top: 12px;
  }
  .workspace {
    margin-left: var(--rail);
    min-height: 100svh;
  }
  .page {
    max-width: 1456px;
    padding: 34px clamp(28px, 4.2vw, 68px) max(30px, env(safe-area-inset-bottom));
    margin: 0 auto;
  }
  .page-topline {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    color: var(--muted);
    font-size: 11px;
    margin-bottom: 53px;
  }
  .page-topline a {
    text-decoration: none;
    min-height: 32px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .private-label {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .page-heading {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 28px;
    margin-bottom: 45px;
  }
  .eyebrow,
  .section-label {
    font-size: 10px;
    letter-spacing: 0.14em;
    font-weight: 600;
    color: var(--muted);
  }
  .eyebrow {
    margin-bottom: 17px;
  }
  .heading-dot {
    color: var(--sage);
  }
  .intro {
    margin-top: 15px;
    color: var(--muted);
    font-size: 14px;
  }
  .button {
    min-height: 44px;
    padding: 12px 19px;
    border-radius: 7px;
    border: 1px solid transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 13px;
    font-size: 12px;
    line-height: 1.5;
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    transition:
      background 0.15s,
      border-color 0.15s;
  }
  .button-primary {
    background: var(--ink);
    color: #fff;
  }
  .button-primary:hover {
    background: #38443b;
  }
  .button-secondary {
    background: var(--surface);
    color: var(--ink);
    border-color: var(--line);
  }
  .button-secondary:hover {
    background: var(--soft);
    border-color: #cbd2c6;
  }
  .button-danger {
    background: var(--danger);
    color: #fff;
  }
  .button-danger:hover {
    background: #87362c;
  }
  .text-button {
    border: 0;
    background: transparent;
    font-size: 12px;
    padding: 10px 0;
    min-height: 44px;
    text-decoration: underline;
    text-underline-offset: 4px;
    color: var(--muted);
  }
  .page-footer {
    margin-top: 58px;
    padding-top: 20px;
    border-top: 1px solid var(--line);
    display: flex;
    justify-content: space-between;
    gap: 16px;
    color: var(--muted);
    font-size: 10px;
  }
  .page-footer a {
    text-decoration: none;
  }
  .state-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid var(--line);
    border-radius: 20px;
    padding: 4px 9px;
    font-size: 10px;
    color: var(--muted);
    white-space: nowrap;
  }
  .state-pill[data-state='ready'] {
    color: #4a6543;
    background: #f0f5ec;
    border-color: #dce6d5;
  }
  .state-pill[data-state='ready']::before {
    content: '';
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: #648258;
  }
  .state-pill[data-state='error'] {
    color: var(--danger);
    background: #fff5f2;
    border-color: #ecd6d1;
  }
  @media (min-width: 1700px) {
    .page {
      padding-top: 42px;
    }
  }
  @media (max-width: 1100px) {
    :root {
      --rail: 195px;
    }
    .sidebar {
      padding-inline: 14px;
    }
    .page-heading {
      gap: 20px;
    }
  }
  @media (max-width: 760px) {
    .sidebar {
      position: static;
      width: 100%;
      border-right: 0;
      border-bottom: 1px solid var(--line);
      padding: 19px 22px 15px;
      gap: 19px;
    }
    .brand {
      margin: 0;
    }
    .brand-word {
      font-size: 26px;
    }
    .brand-caption {
      margin-top: 3px;
      font-size: 9px;
    }
    .sidebar nav {
      margin: 0;
      flex-direction: row;
      gap: 6px;
    }
    .nav-link {
      font-size: 12px;
      gap: 8px;
      padding: 9px 13px;
    }
    .nav-link svg {
      width: 15px;
      height: 15px;
    }
    .sidebar-footer {
      display: none;
    }
    .workspace {
      margin-left: 0;
      min-height: calc(100svh - 147px);
    }
    .page {
      padding: 24px 22px max(24px, env(safe-area-inset-bottom));
    }
    .page-topline {
      margin-bottom: 35px;
      font-size: 10px;
      gap: 12px;
    }
    .private-label {
      font-size: 9px;
      gap: 6px;
    }
    .page-heading {
      align-items: flex-start;
      flex-direction: column;
      gap: 23px;
      margin-bottom: 32px;
    }
    .eyebrow {
      font-size: 9px;
      margin-bottom: 13px;
    }
    .intro {
      font-size: 13px;
      line-height: 1.6;
      margin-top: 12px;
    }
    .page-footer {
      margin-top: 38px;
      font-size: 9px;
    }
  }
}

@layer page {
  .connection-page {
    max-width: 1310px;
  }
  .connection-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr);
    gap: clamp(35px, 5vw, 80px);
    align-items: start;
    padding-top: 8px;
  }
  .connection-card {
    padding: 32px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 12px;
  }
  .connection-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 29px;
  }
  .provider-monogram {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: 9px;
    font-size: 12px;
    font-weight: 750;
    letter-spacing: -0.04em;
    background: var(--canvas);
  }
  .connection-card h2 {
    font-size: 23px;
  }
  .card-description {
    font-size: 13px;
    margin-top: 9px;
    color: var(--muted);
  }
  form {
    margin-top: 31px;
  }
  label {
    display: block;
    font-weight: 500;
    font-size: 12px;
    margin-bottom: 9px;
  }
  input {
    width: 100%;
    padding: 13px 14px;
    min-height: 48px;
    border: 1px solid #d5dcd0;
    background: #fdfefb;
    color: var(--ink);
    border-radius: 6px;
    font-size: 13px;
  }
  input::placeholder {
    color: #91978d;
  }
  input:focus {
    border-color: var(--sage);
  }
  .field-help {
    color: var(--muted);
    font-size: 11px;
    line-height: 1.7;
    margin-top: 10px;
  }
  #connect {
    width: 100%;
    margin-top: 24px;
    justify-content: space-between;
  }
  .connection-notice {
    font-size: 12px;
    line-height: 1.7;
    color: #4a6543;
  }
  .connection-notice:not(:empty) {
    margin-top: 18px;
  }
  .connection-notice[data-state='error'] {
    color: var(--danger);
  }
  .disconnect-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px 12px;
    border-top: 1px solid var(--line);
    margin-top: 25px;
    padding-top: 12px;
    font-size: 10px;
    color: var(--muted);
  }
  .connection-guide {
    padding: 21px 0 0;
  }
  .connection-guide .eyebrow {
    font-size: 9px;
    margin-bottom: 15px;
  }
  .connection-guide h2 {
    font-size: 26px;
  }
  .setup-steps {
    list-style: none;
    padding: 0;
    margin: 31px 0 0;
  }
  .setup-steps li {
    display: flex;
    gap: 18px;
    margin-bottom: 27px;
  }
  .step-number {
    font-size: 10px;
    color: var(--sage);
    border: 1px solid #dbe2d5;
    border-radius: 50%;
    width: 26px;
    height: 26px;
    flex-shrink: 0;
    display: grid;
    place-items: center;
  }
  .setup-steps h3 {
    font-size: 12px;
    margin: 2px 0 6px;
    font-weight: 500;
  }
  .setup-steps p {
    font-size: 13px;
    color: var(--muted);
    line-height: 1.8;
    max-width: 350px;
  }
  .return-link {
    display: inline-flex;
    gap: 20px;
    align-items: center;
    min-height: 44px;
    font-size: 11px;
    text-decoration: none;
    margin-left: 44px;
  }
  @media (max-width: 1000px) {
    .connection-layout {
      grid-template-columns: minmax(0, 1fr);
      gap: 32px;
      max-width: 560px;
    }
    .connection-guide {
      padding: 8px 8px 0;
    }
  }
  @media (max-width: 760px) {
    input {
      font-size: 16px;
    }
    .connection-card {
      padding: 25px;
    }
    .connection-layout {
      max-width: none;
      padding-top: 0;
    }
    .connection-card-top {
      margin-bottom: 25px;
    }
    .connection-guide {
      padding-inline: 3px;
    }
  }
}

    </style>
  </head>
  <body>
    <a class="skip-link" href="#main">Skip to content</a>
<aside class="sidebar" aria-label="Studio navigation">
  <a class="brand" href="/generations" aria-label="FLUX Person Compose Studio home">
    <span class="brand-word"
      >FLUX<span class="brand-dot" aria-hidden="true">\u2197</span></span
    >
    <span class="brand-caption">Person Compose Studio</span>
  </a>
  <nav aria-label="Studio">
    <a class="nav-link" href="/generations" >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        aria-hidden="true"
      >
        <rect x="3.5" y="3.5" width="6" height="6" rx="1.5" />
        <rect x="14.5" y="3.5" width="6" height="6" rx="1.5" />
        <rect x="3.5" y="14.5" width="6" height="6" rx="1.5" />
        <rect x="14.5" y="14.5" width="6" height="6" rx="1.5" />
      </svg>
      Generations
    </a>
    <a class="nav-link" href="/connect" aria-current="page">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        aria-hidden="true"
      >
        <path d="M3 7h7m4 0h7M3 17h11m4 0h3" />
        <circle cx="12" cy="7" r="2.5" />
        <circle cx="16" cy="17" r="2.5" />
      </svg>
      Connection
    </a>
  </nav>
  <div class="sidebar-footer">
    <span class="privacy-dot" aria-hidden="true"></span> Private workspace
  </div>
</aside>

    <main id="main" class="workspace">
      <div class="page connection-page">
        <div class="page-topline">
          <span>Studio / Connection</span
          ><span class="private-label"
            ><span class="privacy-dot" aria-hidden="true"></span> Private setup</span
          >
        </div>
        <header class="page-heading">
          <div>
            <p class="eyebrow">THE ENGINE BEHIND YOUR IMAGES</p>
            <h1>A direct connection<span class="heading-dot">.</span></h1>
            <p class="intro">Connect Black Forest Labs. Keep creating in chat.</p>
          </div>
        </header>
        <div class="connection-layout">
          <section class="connection-card" aria-labelledby="connection-title">
            <div class="connection-card-top">
              <span class="provider-monogram" aria-hidden="true">BFL</span
              ><span id="connection-state" class="state-pill"
                >Checking connection\u2026</span
              >
            </div>
            <h2 id="connection-title">Black Forest Labs</h2>
            <p class="card-description">
              Your API key connects Studio to FLUX 3 Image.
            </p>
            <form id="connection-form">
              <label for="key">API key</label>
              <input
                id="key"
                name="key"
                type="password"
                autocomplete="off"
                spellcheck="false"
                required
                minlength="8"
                maxlength="4096"
                placeholder="Paste your BFL API key"
                aria-describedby="key-help"
              />
              <p id="key-help" class="field-help">
                Encrypted on the server. Never shared in your conversation.
              </p>
              <button id="connect" class="button button-primary" type="submit">
                Connect BFL <span aria-hidden="true">\u2197</span>
              </button>
            </form>
            <p
              id="status"
              class="connection-notice"
              role="status"
              aria-live="polite"
            ></p>
            <div class="disconnect-row" id="disconnect-row" hidden>
              <span>A key is securely saved.</span
              ><button id="disconnect" class="text-button" type="button">
                Remove saved key
              </button>
            </div>
          </section>
          <section class="connection-guide" aria-labelledby="guide-title">
            <p class="eyebrow">A MOMENT TO SET UP</p>
            <h2 id="guide-title">Then, back to the ideas.</h2>
            <ol class="setup-steps">
              <li>
                <span class="step-number" aria-hidden="true">01</span>
                <div>
                  <h3>Get your API key</h3>
                  <p>
                    Open the
                    <a href="https://dashboard.bfl.ai/" target="_blank" rel="noopener"
                      >BFL Dashboard <span aria-hidden="true">\u2197</span></a
                    >, select your organization or project, and create an API key.
                  </p>
                </div>
              </li>
              <li>
                <span class="step-number" aria-hidden="true">02</span>
                <div>
                  <h3>Connect securely</h3>
                  <p>
                    Ensure your BFL account has credits, then paste the key here.
                    Verification doesn\u2019t generate an image.
                  </p>
                </div>
              </li>
              <li>
                <span class="step-number" aria-hidden="true">03</span>
                <div>
                  <h3>Continue in ChatGPT</h3>
                  <p>
                    Return to your conversation and say \u201CBFL is connected.\u201D Your drafts
                    and references will be waiting.
                  </p>
                </div>
              </li>
            </ol>
            <a class="return-link" href="/generations"
              >Explore your generations <span aria-hidden="true">\u2192</span></a
            >
          </section>
        </div>
        <footer class="page-footer">
          <span>FLUX Person Compose Studio</span
          ><span>Your workspace stays private.</span>
        </footer>
      </div>
    </main>
    <script>
      (() => {
  // worker/ui/api.js
  var StudioRequestError = class extends Error {
    constructor(message, options) {
      super(message, options);
      this.name = "StudioRequestError";
    }
  };
  function requireSuccessfulResponse(response, body, fallback) {
    if (!response.ok)
      throw new StudioRequestError(
        typeof body?.error === "string" ? body.error : fallback
      );
    return body;
  }
  async function postJSON(path, body, fallback = "The request failed. Please try again.") {
    let response;
    try {
      response = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body)
      });
    } catch (cause) {
      throw new StudioRequestError(
        "Could not reach Studio. Check your connection and try again.",
        { cause }
      );
    }
    let data;
    try {
      data = await response.json();
    } catch (cause) {
      throw new StudioRequestError(
        "Studio returned an unreadable response. Please try again.",
        { cause }
      );
    }
    return requireSuccessfulResponse(response, data, fallback);
  }
  function callTool(name, args = {}) {
    return postJSON("/api/tool", { name, arguments: args });
  }

  // worker/ui/studio.js
  var status = document.getElementById("status");
  var state = document.getElementById("connection-state");
  var form = document.getElementById("connection-form");
  var connectButton = document.getElementById("connect");
  var disconnectButton = document.getElementById("disconnect");
  var disconnectRow = document.getElementById("disconnect-row");
  var busy = false;
  var changed = false;
  function connectionState(connected) {
    state.textContent = connected ? "Connected" : "Not connected";
    state.dataset.state = connected ? "ready" : "idle";
    disconnectRow.hidden = !connected;
    connectButton.textContent = connected ? "Update connection" : "Connect BFL";
  }
  function notice(message, error = false) {
    status.textContent = message;
    status.dataset.state = error ? "error" : "success";
  }
  function setBusy(value) {
    busy = value;
    connectButton.disabled = value;
    disconnectButton.disabled = value;
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    const field = document.getElementById("key");
    const key = field.value;
    field.value = "";
    changed = true;
    setBusy(true);
    notice("Verifying your connection\\u2026");
    try {
      await postJSON("/api/connect", { key }, "Connection failed");
      connectionState(true);
      notice("You\\u2019re connected. Return to your ChatGPT conversation to continue.");
    } catch (error) {
      notice(error.message, true);
    } finally {
      setBusy(false);
    }
  });
  disconnectButton.addEventListener("click", async () => {
    if (busy) return;
    changed = true;
    setBusy(true);
    try {
      await postJSON("/api/disconnect", {}, "Connection failed");
      connectionState(false);
      notice("Saved key removed. You can reconnect at any time.");
    } catch (error) {
      notice(error.message, true);
    } finally {
      setBusy(false);
    }
  });
  callTool("compose_status").then((result) => {
    if (!changed) connectionState(result.connected);
  }).catch(() => {
    if (!changed) state.textContent = "Status unavailable";
  });
})();
;
    </script>
  </body>
</html>
`;

// worker/result.html
var result_default = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta
      name="viewport"
      content="width=device-width,initial-scale=1,viewport-fit=cover"
    />
    <title>Your composition \xB7 FLUX Person Compose Studio</title>
    <style>
      @layer base, components, page;
@layer base {
  :root {
    color-scheme: light;
    --canvas: #f8f9f6;
    --surface: #fff;
    --ink: #202723;
    --muted: #69716b;
    --line: #e1e5de;
    --soft: #eef1eb;
    --sage: #6f8069;
    --danger: #a54136;
    --rail: 224px;
  }
  * {
    box-sizing: border-box;
  }
  body {
    margin: 0;
    background: var(--canvas);
    color: var(--ink);
    font:
      14px/1.6 -apple-system,
      BlinkMacSystemFont,
      'Segoe UI',
      sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  a {
    color: inherit;
    text-underline-offset: 4px;
  }
  button,
  input {
    font: inherit;
  }
  button,
  a,
  input,
  summary {
    -webkit-tap-highlight-color: transparent;
  }
  button {
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.55;
    cursor: wait;
  }
  a:focus-visible,
  button:focus-visible,
  input:focus-visible,
  summary:focus-visible {
    outline: 2px solid var(--sage);
    outline-offset: 4px;
  }
  p,
  h1,
  h2,
  h3,
  figure {
    margin: 0;
  }
  h1 {
    font-size: clamp(32px, 3.3vw, 48px);
    line-height: 1.12;
    letter-spacing: -0.055em;
    font-weight: 500;
  }
  h2 {
    font-size: 24px;
    line-height: 1.25;
    letter-spacing: -0.035em;
    font-weight: 500;
  }
  h3 {
    font-size: 14px;
    font-weight: 600;
  }
  svg {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
  }
  [hidden] {
    display: none !important;
  }
  ::selection {
    background: #dce7d5;
  }
  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      animation: none !important;
      transition: none !important;
      scroll-behavior: auto !important;
    }
  }
}
@layer components {
  .sidebar {
    width: var(--rail);
    position: fixed;
    inset: 0 auto 0 0;
    display: flex;
    flex-direction: column;
    padding: 39px 22px 24px;
    border-right: 1px solid var(--line);
    background: var(--canvas);
    z-index: 5;
  }
  .brand {
    display: flex;
    flex-direction: column;
    text-decoration: none;
    margin: 0 16px;
    align-self: flex-start;
  }
  .brand-word {
    font-size: 32px;
    letter-spacing: -0.075em;
    font-weight: 800;
    line-height: 1.15;
  }
  .brand-dot {
    font-size: 19px;
    display: inline-block;
    margin-left: 7px;
    font-weight: 400;
    vertical-align: top;
    padding-top: 3px;
  }
  .brand-caption {
    font-size: 10px;
    letter-spacing: 0.035em;
    margin-top: 6px;
    color: var(--muted);
  }
  .sidebar nav {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 54px;
  }
  .nav-link {
    padding: 11px 14px;
    min-height: 44px;
    border-radius: 7px;
    display: flex;
    gap: 12px;
    align-items: center;
    color: var(--muted);
    text-decoration: none;
    font-size: 14px;
    transition:
      background 0.15s,
      color 0.15s;
  }
  .nav-link:hover {
    background: var(--soft);
    color: var(--ink);
  }
  .nav-link[aria-current] {
    background: var(--ink);
    color: #fff;
  }
  .sidebar-footer {
    margin-top: auto;
    padding: 20px 14px 0;
    border-top: 1px solid var(--line);
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--muted);
    font-size: 11px;
  }
  .privacy-dot {
    display: inline-block;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--sage);
    flex-shrink: 0;
  }
  .skip-link {
    position: fixed;
    z-index: 10;
    left: 16px;
    top: -70px;
    padding: 10px 16px;
    background: var(--ink);
    color: white;
    border-radius: 6px;
  }
  .skip-link:focus {
    top: 12px;
  }
  .workspace {
    margin-left: var(--rail);
    min-height: 100svh;
  }
  .page {
    max-width: 1456px;
    padding: 34px clamp(28px, 4.2vw, 68px) max(30px, env(safe-area-inset-bottom));
    margin: 0 auto;
  }
  .page-topline {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    color: var(--muted);
    font-size: 11px;
    margin-bottom: 53px;
  }
  .page-topline a {
    text-decoration: none;
    min-height: 32px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .private-label {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .page-heading {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 28px;
    margin-bottom: 45px;
  }
  .eyebrow,
  .section-label {
    font-size: 10px;
    letter-spacing: 0.14em;
    font-weight: 600;
    color: var(--muted);
  }
  .eyebrow {
    margin-bottom: 17px;
  }
  .heading-dot {
    color: var(--sage);
  }
  .intro {
    margin-top: 15px;
    color: var(--muted);
    font-size: 14px;
  }
  .button {
    min-height: 44px;
    padding: 12px 19px;
    border-radius: 7px;
    border: 1px solid transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 13px;
    font-size: 12px;
    line-height: 1.5;
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    transition:
      background 0.15s,
      border-color 0.15s;
  }
  .button-primary {
    background: var(--ink);
    color: #fff;
  }
  .button-primary:hover {
    background: #38443b;
  }
  .button-secondary {
    background: var(--surface);
    color: var(--ink);
    border-color: var(--line);
  }
  .button-secondary:hover {
    background: var(--soft);
    border-color: #cbd2c6;
  }
  .button-danger {
    background: var(--danger);
    color: #fff;
  }
  .button-danger:hover {
    background: #87362c;
  }
  .text-button {
    border: 0;
    background: transparent;
    font-size: 12px;
    padding: 10px 0;
    min-height: 44px;
    text-decoration: underline;
    text-underline-offset: 4px;
    color: var(--muted);
  }
  .page-footer {
    margin-top: 58px;
    padding-top: 20px;
    border-top: 1px solid var(--line);
    display: flex;
    justify-content: space-between;
    gap: 16px;
    color: var(--muted);
    font-size: 10px;
  }
  .page-footer a {
    text-decoration: none;
  }
  .state-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid var(--line);
    border-radius: 20px;
    padding: 4px 9px;
    font-size: 10px;
    color: var(--muted);
    white-space: nowrap;
  }
  .state-pill[data-state='ready'] {
    color: #4a6543;
    background: #f0f5ec;
    border-color: #dce6d5;
  }
  .state-pill[data-state='ready']::before {
    content: '';
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: #648258;
  }
  .state-pill[data-state='error'] {
    color: var(--danger);
    background: #fff5f2;
    border-color: #ecd6d1;
  }
  @media (min-width: 1700px) {
    .page {
      padding-top: 42px;
    }
  }
  @media (max-width: 1100px) {
    :root {
      --rail: 195px;
    }
    .sidebar {
      padding-inline: 14px;
    }
    .page-heading {
      gap: 20px;
    }
  }
  @media (max-width: 760px) {
    .sidebar {
      position: static;
      width: 100%;
      border-right: 0;
      border-bottom: 1px solid var(--line);
      padding: 19px 22px 15px;
      gap: 19px;
    }
    .brand {
      margin: 0;
    }
    .brand-word {
      font-size: 26px;
    }
    .brand-caption {
      margin-top: 3px;
      font-size: 9px;
    }
    .sidebar nav {
      margin: 0;
      flex-direction: row;
      gap: 6px;
    }
    .nav-link {
      font-size: 12px;
      gap: 8px;
      padding: 9px 13px;
    }
    .nav-link svg {
      width: 15px;
      height: 15px;
    }
    .sidebar-footer {
      display: none;
    }
    .workspace {
      margin-left: 0;
      min-height: calc(100svh - 147px);
    }
    .page {
      padding: 24px 22px max(24px, env(safe-area-inset-bottom));
    }
    .page-topline {
      margin-bottom: 35px;
      font-size: 10px;
      gap: 12px;
    }
    .private-label {
      font-size: 9px;
      gap: 6px;
    }
    .page-heading {
      align-items: flex-start;
      flex-direction: column;
      gap: 23px;
      margin-bottom: 32px;
    }
    .eyebrow {
      font-size: 9px;
      margin-bottom: 13px;
    }
    .intro {
      font-size: 13px;
      line-height: 1.6;
      margin-top: 12px;
    }
    .page-footer {
      margin-top: 38px;
      font-size: 9px;
    }
  }
}

@layer page {
  .detail-page {
    max-width: 1320px;
  }
  .detail-page .page-topline {
    margin-bottom: 41px;
  }
  .detail-page .page-heading {
    margin-bottom: 31px;
  }
  figure {
    border: 1px solid var(--line);
    border-radius: 11px;
    overflow: hidden;
    background: #e9ede5;
  }
  .preview {
    display: grid;
    place-items: center;
    padding: 30px;
    min-height: 300px;
  }
  .preview img {
    display: block;
    max-width: 100%;
    max-height: 75vh;
    width: auto;
    height: auto;
    box-shadow: 0 3px 18px #1b231a0d;
  }
  figcaption {
    background: var(--surface);
    border-top: 1px solid var(--line);
    padding: 16px 22px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    font-size: 10px;
    color: var(--muted);
  }
  .image-credit {
    display: inline-flex;
    gap: 9px;
    align-items: center;
  }
  .meta-separator {
    display: inline-block;
    color: #c2c9bd;
    padding: 0 8px;
  }
  .generation-prompt {
    margin-top: 24px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--surface);
    overflow: hidden;
  }
  .generation-prompt summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    cursor: pointer;
    padding: 22px 25px;
    list-style: none;
  }
  .generation-prompt summary::-webkit-details-marker {
    display: none;
  }
  .generation-prompt .section-label {
    display: block;
    font-size: 8px;
    margin-bottom: 5px;
  }
  .summary-title {
    display: block;
    font-size: 14px;
    font-weight: 500;
    letter-spacing: -0.015em;
  }
  .disclosure {
    color: var(--muted);
    font-size: 21px;
    font-weight: 300;
    line-height: 1;
  }
  .generation-prompt[open] .disclosure {
    transform: rotate(45deg);
  }
  .prompt-body {
    border-top: 1px solid var(--line);
    padding: 23px 25px 25px;
  }
  .prompt-note {
    font-size: 11px;
    color: var(--muted);
    max-width: 650px;
    line-height: 1.8;
  }
  .prompt-text {
    margin: 20px 0 0;
    padding: 21px;
    max-height: 28rem;
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    border: 1px solid #e8ece3;
    border-radius: 6px;
    background: #f8faf5;
    color: #465140;
    font:
      13px/1.8 ui-monospace,
      SFMono-Regular,
      Menlo,
      monospace;
  }
  .download-help {
    margin-top: 24px;
    color: var(--muted);
    max-width: 650px;
    font-size: 11px;
  }
  .download-help summary {
    cursor: pointer;
    min-height: 44px;
    display: flex;
    align-items: center;
    gap: 16px;
    list-style: none;
  }
  .download-help summary::-webkit-details-marker {
    display: none;
  }
  .help {
    font-size: 11px;
    line-height: 1.8;
    padding-bottom: 10px;
  }
  @media (max-width: 760px) {
    .detail-page .page-topline {
      margin-bottom: 31px;
    }
    .preview {
      padding: 12px;
      min-height: 220px;
    }
    .preview img {
      max-height: 65vh;
    }
    figcaption {
      padding: 14px;
      font-size: 9px;
      gap: 10px;
    }
    .meta-separator {
      padding: 0 4px;
    }
    .generation-prompt summary {
      padding: 19px;
    }
    .prompt-body {
      padding: 19px;
    }
    .prompt-text {
      padding: 15px;
      font-size: 12px;
    }
    .download {
      width: 100%;
    }
  }
}

    </style>
  </head>
  <body>
    <a class="skip-link" href="#main">Skip to content</a>
<aside class="sidebar" aria-label="Studio navigation">
  <a class="brand" href="/generations" aria-label="FLUX Person Compose Studio home">
    <span class="brand-word"
      >FLUX<span class="brand-dot" aria-hidden="true">\u2197</span></span
    >
    <span class="brand-caption">Person Compose Studio</span>
  </a>
  <nav aria-label="Studio">
    <a class="nav-link" href="/generations" aria-current="true">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        aria-hidden="true"
      >
        <rect x="3.5" y="3.5" width="6" height="6" rx="1.5" />
        <rect x="14.5" y="3.5" width="6" height="6" rx="1.5" />
        <rect x="3.5" y="14.5" width="6" height="6" rx="1.5" />
        <rect x="14.5" y="14.5" width="6" height="6" rx="1.5" />
      </svg>
      Generations
    </a>
    <a class="nav-link" href="/connect" >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        aria-hidden="true"
      >
        <path d="M3 7h7m4 0h7M3 17h11m4 0h3" />
        <circle cx="12" cy="7" r="2.5" />
        <circle cx="16" cy="17" r="2.5" />
      </svg>
      Connection
    </a>
  </nav>
  <div class="sidebar-footer">
    <span class="privacy-dot" aria-hidden="true"></span> Private workspace
  </div>
</aside>

    <main id="main" class="workspace">
      <div class="page detail-page">
        <div class="page-topline">
          <a href="/generations"
            ><span aria-hidden="true">\u2190</span> Back to generations</a
          ><span class="private-label"
            ><span class="privacy-dot" aria-hidden="true"></span> Private
            composition</span
          >
        </div>
        <header class="page-heading heading">
          <div>
            <p class="eyebrow">THE FINISHED FRAME</p>
            <h1>Your composition<span class="heading-dot">.</span></h1>
            <p class="intro">Preview the full image, or save a copy.</p>
          </div>
          <a
            class="button button-primary download"
            href="/download/__RESULT_PATH__"
            download
            ><svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              aria-hidden="true"
            >
              <path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4" />
            </svg>
            Download __FORMAT__</a
          >
        </header>
        <figure>
          <div class="preview">
            <img
              src="/image/__RESULT_PATH__"
              alt="Your completed FLUX person composition"
              fetchpriority="high"
            />
          </div>
          <figcaption>
            <span class="image-credit"
              ><span class="privacy-dot" aria-hidden="true"></span> BFL FLUX 3
              Image</span
            ><span>__FORMAT__ <span class="meta-separator">/</span> __SIZE__</span>
          </figcaption>
        </figure>
        <details class="generation-prompt" open>
          <summary>
            <span
              ><span class="section-label">BEHIND THE IMAGE</span
              ><span class="summary-title">Generation prompt</span></span
            ><span class="disclosure" aria-hidden="true">+</span>
          </summary>
          <div class="prompt-body">
            <p class="prompt-note">__PROMPT_NOTE__</p>
            <pre class="prompt-text">__PROMPT_TEXT__</pre>
          </div>
        </details>
        <details class="download-help">
          <summary>Saving on iPhone or iPad <span aria-hidden="true">\u2197</span></summary>
          <p class="help">
            On iPhone or iPad, Download may open the system share sheet. Choose Save
            Image or Save to Files when available. You can also touch and hold the
            preview to see the image actions supported by your browser.
          </p>
        </details>
        <footer class="page-footer">
          <span>FLUX Person Compose Studio</span
          ><a href="/generations"
            >Back to your collection <span aria-hidden="true">\u2191</span></a
          >
        </footer>
      </div>
    </main>
  </body>
</html>
`;

// worker/generations.html
var generations_default = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta
      name="viewport"
      content="width=device-width,initial-scale=1,viewport-fit=cover"
    />
    <title>Your generations \xB7 FLUX Person Compose Studio</title>
    <style>
      @layer base, components, page;
@layer base {
  :root {
    color-scheme: light;
    --canvas: #f8f9f6;
    --surface: #fff;
    --ink: #202723;
    --muted: #69716b;
    --line: #e1e5de;
    --soft: #eef1eb;
    --sage: #6f8069;
    --danger: #a54136;
    --rail: 224px;
  }
  * {
    box-sizing: border-box;
  }
  body {
    margin: 0;
    background: var(--canvas);
    color: var(--ink);
    font:
      14px/1.6 -apple-system,
      BlinkMacSystemFont,
      'Segoe UI',
      sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  a {
    color: inherit;
    text-underline-offset: 4px;
  }
  button,
  input {
    font: inherit;
  }
  button,
  a,
  input,
  summary {
    -webkit-tap-highlight-color: transparent;
  }
  button {
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.55;
    cursor: wait;
  }
  a:focus-visible,
  button:focus-visible,
  input:focus-visible,
  summary:focus-visible {
    outline: 2px solid var(--sage);
    outline-offset: 4px;
  }
  p,
  h1,
  h2,
  h3,
  figure {
    margin: 0;
  }
  h1 {
    font-size: clamp(32px, 3.3vw, 48px);
    line-height: 1.12;
    letter-spacing: -0.055em;
    font-weight: 500;
  }
  h2 {
    font-size: 24px;
    line-height: 1.25;
    letter-spacing: -0.035em;
    font-weight: 500;
  }
  h3 {
    font-size: 14px;
    font-weight: 600;
  }
  svg {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
  }
  [hidden] {
    display: none !important;
  }
  ::selection {
    background: #dce7d5;
  }
  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      animation: none !important;
      transition: none !important;
      scroll-behavior: auto !important;
    }
  }
}
@layer components {
  .sidebar {
    width: var(--rail);
    position: fixed;
    inset: 0 auto 0 0;
    display: flex;
    flex-direction: column;
    padding: 39px 22px 24px;
    border-right: 1px solid var(--line);
    background: var(--canvas);
    z-index: 5;
  }
  .brand {
    display: flex;
    flex-direction: column;
    text-decoration: none;
    margin: 0 16px;
    align-self: flex-start;
  }
  .brand-word {
    font-size: 32px;
    letter-spacing: -0.075em;
    font-weight: 800;
    line-height: 1.15;
  }
  .brand-dot {
    font-size: 19px;
    display: inline-block;
    margin-left: 7px;
    font-weight: 400;
    vertical-align: top;
    padding-top: 3px;
  }
  .brand-caption {
    font-size: 10px;
    letter-spacing: 0.035em;
    margin-top: 6px;
    color: var(--muted);
  }
  .sidebar nav {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 54px;
  }
  .nav-link {
    padding: 11px 14px;
    min-height: 44px;
    border-radius: 7px;
    display: flex;
    gap: 12px;
    align-items: center;
    color: var(--muted);
    text-decoration: none;
    font-size: 14px;
    transition:
      background 0.15s,
      color 0.15s;
  }
  .nav-link:hover {
    background: var(--soft);
    color: var(--ink);
  }
  .nav-link[aria-current] {
    background: var(--ink);
    color: #fff;
  }
  .sidebar-footer {
    margin-top: auto;
    padding: 20px 14px 0;
    border-top: 1px solid var(--line);
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--muted);
    font-size: 11px;
  }
  .privacy-dot {
    display: inline-block;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--sage);
    flex-shrink: 0;
  }
  .skip-link {
    position: fixed;
    z-index: 10;
    left: 16px;
    top: -70px;
    padding: 10px 16px;
    background: var(--ink);
    color: white;
    border-radius: 6px;
  }
  .skip-link:focus {
    top: 12px;
  }
  .workspace {
    margin-left: var(--rail);
    min-height: 100svh;
  }
  .page {
    max-width: 1456px;
    padding: 34px clamp(28px, 4.2vw, 68px) max(30px, env(safe-area-inset-bottom));
    margin: 0 auto;
  }
  .page-topline {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    color: var(--muted);
    font-size: 11px;
    margin-bottom: 53px;
  }
  .page-topline a {
    text-decoration: none;
    min-height: 32px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .private-label {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .page-heading {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 28px;
    margin-bottom: 45px;
  }
  .eyebrow,
  .section-label {
    font-size: 10px;
    letter-spacing: 0.14em;
    font-weight: 600;
    color: var(--muted);
  }
  .eyebrow {
    margin-bottom: 17px;
  }
  .heading-dot {
    color: var(--sage);
  }
  .intro {
    margin-top: 15px;
    color: var(--muted);
    font-size: 14px;
  }
  .button {
    min-height: 44px;
    padding: 12px 19px;
    border-radius: 7px;
    border: 1px solid transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 13px;
    font-size: 12px;
    line-height: 1.5;
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    transition:
      background 0.15s,
      border-color 0.15s;
  }
  .button-primary {
    background: var(--ink);
    color: #fff;
  }
  .button-primary:hover {
    background: #38443b;
  }
  .button-secondary {
    background: var(--surface);
    color: var(--ink);
    border-color: var(--line);
  }
  .button-secondary:hover {
    background: var(--soft);
    border-color: #cbd2c6;
  }
  .button-danger {
    background: var(--danger);
    color: #fff;
  }
  .button-danger:hover {
    background: #87362c;
  }
  .text-button {
    border: 0;
    background: transparent;
    font-size: 12px;
    padding: 10px 0;
    min-height: 44px;
    text-decoration: underline;
    text-underline-offset: 4px;
    color: var(--muted);
  }
  .page-footer {
    margin-top: 58px;
    padding-top: 20px;
    border-top: 1px solid var(--line);
    display: flex;
    justify-content: space-between;
    gap: 16px;
    color: var(--muted);
    font-size: 10px;
  }
  .page-footer a {
    text-decoration: none;
  }
  .state-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid var(--line);
    border-radius: 20px;
    padding: 4px 9px;
    font-size: 10px;
    color: var(--muted);
    white-space: nowrap;
  }
  .state-pill[data-state='ready'] {
    color: #4a6543;
    background: #f0f5ec;
    border-color: #dce6d5;
  }
  .state-pill[data-state='ready']::before {
    content: '';
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: #648258;
  }
  .state-pill[data-state='error'] {
    color: var(--danger);
    background: #fff5f2;
    border-color: #ecd6d1;
  }
  @media (min-width: 1700px) {
    .page {
      padding-top: 42px;
    }
  }
  @media (max-width: 1100px) {
    :root {
      --rail: 195px;
    }
    .sidebar {
      padding-inline: 14px;
    }
    .page-heading {
      gap: 20px;
    }
  }
  @media (max-width: 760px) {
    .sidebar {
      position: static;
      width: 100%;
      border-right: 0;
      border-bottom: 1px solid var(--line);
      padding: 19px 22px 15px;
      gap: 19px;
    }
    .brand {
      margin: 0;
    }
    .brand-word {
      font-size: 26px;
    }
    .brand-caption {
      margin-top: 3px;
      font-size: 9px;
    }
    .sidebar nav {
      margin: 0;
      flex-direction: row;
      gap: 6px;
    }
    .nav-link {
      font-size: 12px;
      gap: 8px;
      padding: 9px 13px;
    }
    .nav-link svg {
      width: 15px;
      height: 15px;
    }
    .sidebar-footer {
      display: none;
    }
    .workspace {
      margin-left: 0;
      min-height: calc(100svh - 147px);
    }
    .page {
      padding: 24px 22px max(24px, env(safe-area-inset-bottom));
    }
    .page-topline {
      margin-bottom: 35px;
      font-size: 10px;
      gap: 12px;
    }
    .private-label {
      font-size: 9px;
      gap: 6px;
    }
    .page-heading {
      align-items: flex-start;
      flex-direction: column;
      gap: 23px;
      margin-bottom: 32px;
    }
    .eyebrow {
      font-size: 9px;
      margin-bottom: 13px;
    }
    .intro {
      font-size: 13px;
      line-height: 1.6;
      margin-top: 12px;
    }
    .page-footer {
      margin-top: 38px;
      font-size: 9px;
    }
  }
}

@layer page {
  .collection-toolbar {
    border-top: 1px solid var(--line);
    padding: 21px 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 15px;
  }
  #notice {
    font-size: 11px;
    color: var(--muted);
  }
  #grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 26px 22px;
  }
  #grid:empty[aria-busy='true']::before {
    content: '';
    border-radius: 10px;
    height: 300px;
    grid-column: 1/-1;
    background: linear-gradient(110deg, #edf0e9 25%, #f4f6f0 40%, #edf0e9 55%);
    background-size: 200% 100%;
    animation: loading-shimmer 2s ease-in-out infinite;
  }
  @keyframes loading-shimmer {
    to {
      background-position: -200% 0;
    }
  }
  article {
    min-width: 0;
    overflow: hidden;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
    transition:
      box-shadow 0.2s,
      border-color 0.2s;
  }
  article:hover {
    border-color: #ccd3c6;
    box-shadow: 0 5px 22px #20272307;
  }
  article .preview {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 4/5;
    overflow: hidden;
    background: #e9ede5;
    text-decoration: none;
    color: var(--muted);
  }
  article .preview img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.35s;
  }
  article:hover .preview img {
    transform: scale(1.025);
  }
  .preview-fallback {
    text-align: center;
    padding: 20px;
    font-size: 12px;
  }
  .preview-fallback::before {
    content: '\u2733';
    display: block;
    font-size: 30px;
    margin-bottom: 10px;
    color: #8e9c84;
  }
  .body {
    padding: 17px 18px 12px;
  }
  .card-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 5px;
  }
  article h2 {
    font-size: 14px;
    font-weight: 500;
    letter-spacing: -0.02em;
  }
  time {
    color: var(--muted);
    font-size: 10px;
  }
  .prompt {
    color: var(--muted);
    font-size: 12px;
    margin: 13px 0 16px;
    line-height: 1.65;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
    min-height: 40px;
  }
  .actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border-top: 1px solid var(--line);
    padding-top: 6px;
  }
  .view {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 44px;
    color: var(--ink);
    font-size: 11px;
    text-decoration: none;
    font-weight: 500;
  }
  .view::after {
    content: '\u2197';
    color: var(--muted);
  }
  .delete {
    padding: 8px;
    margin-right: -8px;
    border: 0;
    background: transparent;
    color: #7e857d;
    min-width: 44px;
    min-height: 44px;
    border-radius: 5px;
    display: grid;
    place-items: center;
  }
  .delete svg {
    width: 15px;
    height: 15px;
  }
  .delete:hover {
    color: var(--danger);
    background: #fcf0ed;
  }
  .empty-state {
    text-align: center;
    padding: 75px 24px 90px;
    border: 1px dashed #d5ddce;
    border-radius: 12px;
    background: #fbfcf9;
  }
  .empty-symbol {
    display: block;
    font-size: 52px;
    line-height: 1;
    color: #8b9a80;
    margin-bottom: 25px;
  }
  .empty-state h2 {
    font-size: 25px;
    margin-bottom: 14px;
  }
  .empty-state p {
    max-width: 350px;
    margin: 0 auto;
    color: var(--muted);
    font-size: 13px;
  }
  .empty-note {
    display: block;
    margin-top: 29px;
    font-size: 10px;
    color: var(--muted);
    letter-spacing: 0.03em;
  }
  .pagination {
    display: flex;
    justify-content: center;
    gap: 12px;
    margin-top: 28px;
  }
  .pagination:has(button:not([hidden])) {
    margin-top: 35px;
  }
  dialog {
    width: min(460px, calc(100% - 32px));
    padding: 32px;
    border: 1px solid var(--line);
    border-radius: 13px;
    background: var(--surface);
    color: var(--ink);
    box-shadow: 0 24px 80px #14201826;
  }
  dialog::backdrop {
    background: #16231d55;
    backdrop-filter: blur(4px);
  }
  .dialog-icon {
    display: grid;
    place-items: center;
    width: 37px;
    height: 37px;
    border: 1px solid #eed7d1;
    border-radius: 50%;
    background: #fff6f3;
    color: var(--danger);
    margin-bottom: 26px;
    font-size: 22px;
  }
  dialog .eyebrow {
    font-size: 9px;
    margin-bottom: 10px;
  }
  dialog h2 {
    font-size: 25px;
    margin-bottom: 15px;
  }
  dialog p:not(.eyebrow) {
    color: var(--muted);
    font-size: 12px;
    line-height: 1.8;
  }
  dialog .actions {
    border: 0;
    padding: 0;
    margin-top: 27px;
    justify-content: flex-end;
    gap: 9px;
  }
  #delete-error:not(:empty) {
    margin-top: 12px;
    color: var(--danger);
  }
  @media (min-width: 1600px) {
    #grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  @media (max-width: 1200px) {
    #grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @media (max-width: 760px) {
    #grid {
      gap: 18px 14px;
    }
    article .preview {
      aspect-ratio: 4/5;
    }
    .body {
      padding: 13px 13px 7px;
    }
    .collection-toolbar {
      padding: 18px 0;
    }
  }
  @media (max-width: 480px) {
    #grid {
      grid-template-columns: minmax(0, 1fr);
      gap: 24px;
    }
    article .preview {
      aspect-ratio: 1;
    }
    .card-heading {
      margin-bottom: 4px;
    }
    .body {
      padding: 17px 18px 9px;
    }
    .collection-toolbar .section-label {
      font-size: 9px;
    }
    #notice {
      font-size: 10px;
    }
    dialog {
      padding: 24px;
    }
    dialog .actions {
      flex-direction: column-reverse;
      align-items: stretch;
    }
  }
}

    </style>
  </head>
  <body>
    <a class="skip-link" href="#main">Skip to content</a>
<aside class="sidebar" aria-label="Studio navigation">
  <a class="brand" href="/generations" aria-label="FLUX Person Compose Studio home">
    <span class="brand-word"
      >FLUX<span class="brand-dot" aria-hidden="true">\u2197</span></span
    >
    <span class="brand-caption">Person Compose Studio</span>
  </a>
  <nav aria-label="Studio">
    <a class="nav-link" href="/generations" aria-current="page">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        aria-hidden="true"
      >
        <rect x="3.5" y="3.5" width="6" height="6" rx="1.5" />
        <rect x="14.5" y="3.5" width="6" height="6" rx="1.5" />
        <rect x="3.5" y="14.5" width="6" height="6" rx="1.5" />
        <rect x="14.5" y="14.5" width="6" height="6" rx="1.5" />
      </svg>
      Generations
    </a>
    <a class="nav-link" href="/connect" >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        aria-hidden="true"
      >
        <path d="M3 7h7m4 0h7M3 17h11m4 0h3" />
        <circle cx="12" cy="7" r="2.5" />
        <circle cx="16" cy="17" r="2.5" />
      </svg>
      Connection
    </a>
  </nav>
  <div class="sidebar-footer">
    <span class="privacy-dot" aria-hidden="true"></span> Private workspace
  </div>
</aside>

    <main id="main" class="workspace">
      <div class="page">
        <div class="page-topline">
          <span>Studio / Library</span
          ><span class="private-label"
            ><span class="privacy-dot" aria-hidden="true"></span> Only visible to
            you</span
          >
        </div>
        <header class="page-heading">
          <div>
            <p class="eyebrow">THE COLLECTION</p>
            <h1>Your generations<span class="heading-dot">.</span></h1>
            <p class="intro">Compositions, versions, and the ideas behind them.</p>
          </div>
          <a
            class="button button-primary"
            href="https://chatgpt.com/plugins/plugin_asdk_app_sites_b692168177b881918f6176d47a06e9e5"
            target="_blank"
            rel="noopener"
            >Open in ChatGPT <span aria-hidden="true">\u2197</span></a
          >
        </header>
        <div class="collection-toolbar">
          <span class="section-label">ALL GENERATIONS</span>
          <p id="notice" role="status" aria-live="polite">Loading your collection\u2026</p>
        </div>
        <div id="grid" aria-label="Saved generations" aria-busy="true"></div>
        <section id="empty-state" class="empty-state" hidden>
          <span class="empty-symbol" aria-hidden="true">\u2733</span>
          <h2>Your collection starts here.</h2>
          <p>
            Your saved compositions will appear here. Start with a scene and a person in
            your ChatGPT conversation.
          </p>
          <span class="empty-note">Create in chat. Collect here.</span>
        </section>
        <div class="pagination">
          <button id="more" class="button button-secondary" hidden>
            Load more generations <span aria-hidden="true">\u2193</span></button
          ><button id="retry" class="button button-secondary" hidden>
            Try loading again
          </button>
        </div>
        <noscript
          >Enable JavaScript to browse and manage your saved generations.</noscript
        >
        <footer class="page-footer">
          <span>FLUX Person Compose Studio</span><span>Made with BFL FLUX 3 Image</span>
        </footer>
      </div>
    </main>
    <dialog
      id="delete-dialog"
      aria-labelledby="delete-title"
      aria-describedby="delete-description"
    >
      <span class="dialog-icon" aria-hidden="true">\u2212</span>
      <p class="eyebrow">MANAGE GENERATION</p>
      <h2 id="delete-title">Delete this generation?</h2>
      <p id="delete-description">
        This permanently removes its saved image and history entry. Drafts and reference
        photos stay. This does not cancel a BFL job or refund its charge.
      </p>
      <p id="delete-error" role="alert"></p>
      <div class="actions">
        <button id="cancel" class="button button-secondary">Keep generation</button
        ><button id="confirm" class="button button-danger">Delete generation</button>
      </div>
    </dialog>
    <script nonce="__NONCE__">
      (() => {
  // worker/ui/api.js
  var StudioRequestError = class extends Error {
    constructor(message, options) {
      super(message, options);
      this.name = "StudioRequestError";
    }
  };
  function requireSuccessfulResponse(response, body, fallback) {
    if (!response.ok)
      throw new StudioRequestError(
        typeof body?.error === "string" ? body.error : fallback
      );
    return body;
  }
  async function postJSON(path, body, fallback = "The request failed. Please try again.") {
    let response;
    try {
      response = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body)
      });
    } catch (cause) {
      throw new StudioRequestError(
        "Could not reach Studio. Check your connection and try again.",
        { cause }
      );
    }
    let data;
    try {
      data = await response.json();
    } catch (cause) {
      throw new StudioRequestError(
        "Studio returned an unreadable response. Please try again.",
        { cause }
      );
    }
    return requireSuccessfulResponse(response, data, fallback);
  }
  function callTool(name, args = {}) {
    return postJSON("/api/tool", { name, arguments: args });
  }

  // worker/ui/generations.js
  var grid = document.getElementById("grid");
  var notice = document.getElementById("notice");
  var more = document.getElementById("more");
  var retry = document.getElementById("retry");
  var dialog = document.getElementById("delete-dialog");
  var confirmButton = document.getElementById("confirm");
  var cancelButton = document.getElementById("cancel");
  var deleteError = document.getElementById("delete-error");
  var emptyState = document.getElementById("empty-state");
  var items = /* @__PURE__ */ new Map();
  var cursor;
  var selected;
  var busy = false;
  function key(item) {
    return \`\${item.draft_id}/\${item.request_id}\`;
  }
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }
  function render() {
    grid.replaceChildren();
    const sorted = [...items.values()].sort(
      (a, b) => (b.created || "").localeCompare(a.created || "")
    );
    for (const item of sorted) {
      const card = element("article");
      const preview = element(item.view_url ? "a" : "div", "preview");
      if (item.view_url) {
        preview.href = item.view_url;
        preview.setAttribute("aria-label", "View composition");
        const image = element("img");
        image.src = item.image_url;
        image.alt = "Generated person composition";
        image.loading = "lazy";
        image.decoding = "async";
        image.addEventListener(
          "error",
          () => preview.replaceChildren(
            element("span", "preview-fallback", "Preview unavailable")
          )
        );
        preview.append(image);
      } else preview.append(element("span", "preview-fallback", item.status));
      const body = element("div", "body");
      const heading = element("div", "card-heading");
      const state = element("span", "state-pill", item.status);
      state.dataset.state = item.status === "Ready" ? "ready" : ["Pending", "Reasoning", "Generating", "Submitting"].includes(item.status) ? "pending" : "error";
      heading.append(element("h2", "", "Person composition"), state);
      body.append(heading);
      const time = element("time");
      if (item.created) {
        time.dateTime = item.created;
        time.textContent = new Date(item.created).toLocaleDateString(void 0, {
          day: "numeric",
          month: "short",
          year: "numeric"
        });
      }
      body.append(time);
      body.append(
        element(
          "p",
          "prompt",
          item.prompt ? item.prompt.slice(0, 180) : "No caption saved"
        )
      );
      const actions = element("div", "actions");
      if (item.view_url) {
        const view = element("a", "view", "View composition");
        view.href = item.view_url;
        actions.append(view);
      }
      const remove = element("button", "delete");
      remove.setAttribute(
        "aria-label",
        \`Delete generation\${time.textContent ? " from " + time.textContent : ""}\`
      );
      remove.title = "Delete generation";
      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      icon.setAttribute("viewBox", "0 0 24 24");
      icon.setAttribute("fill", "none");
      icon.setAttribute("stroke", "currentColor");
      icon.setAttribute("stroke-width", "1.5");
      icon.setAttribute("aria-hidden", "true");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7");
      icon.append(path);
      remove.append(icon);
      remove.addEventListener("click", () => {
        selected = item;
        deleteError.textContent = "";
        dialog.showModal();
        cancelButton.focus();
      });
      actions.append(remove);
      body.append(actions);
      card.append(preview, body);
      grid.append(card);
    }
    notice.textContent = items.size ? \`\${items.size} generation\${items.size === 1 ? "" : "s"} shown\${cursor ? " \\xB7 more available" : ""}\` : cursor ? "No generations on this page. Load more to continue." : "No saved generations yet.";
    emptyState.hidden = items.size > 0 || !!cursor;
    more.hidden = !cursor;
  }
  async function load() {
    if (busy) return;
    busy = true;
    grid.setAttribute("aria-busy", "true");
    more.disabled = true;
    retry.hidden = true;
    try {
      const page = await callTool("compose_generations", cursor ? { cursor } : {});
      for (const item of page.generations) items.set(key(item), item);
      cursor = page.next_cursor;
      render();
    } catch (error) {
      notice.textContent = error.message;
      retry.hidden = false;
    } finally {
      busy = false;
      grid.setAttribute("aria-busy", "false");
      more.disabled = false;
    }
  }
  more.addEventListener("click", load);
  retry.addEventListener("click", load);
  cancelButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    if (confirmButton.disabled) event.preventDefault();
  });
  confirmButton.addEventListener("click", async () => {
    if (!selected || confirmButton.disabled) return;
    confirmButton.disabled = true;
    cancelButton.disabled = true;
    deleteError.textContent = "";
    try {
      await callTool("compose_delete_generation", {
        draft_id: selected.draft_id,
        request_id: selected.request_id
      });
      items.delete(key(selected));
      dialog.close();
      render();
      notice.textContent = "Generation deleted.";
      notice.tabIndex = -1;
      notice.focus();
    } catch (error) {
      deleteError.textContent = error.message;
    } finally {
      confirmButton.disabled = false;
      cancelButton.disabled = false;
    }
  });
  load();
})();
;
    </script>
  </body>
</html>
`;

// worker/domain/errors.js
var StudioError = class extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = new.target.name;
  }
};
var ValidationError = class extends StudioError {
};
var MissingReferenceError = class extends StudioError {
};
var GenerationNotReadyError = class extends StudioError {
};

// worker/domain/guards.js
function requireIdentifier(value) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(value)) {
    throw new ValidationError("Invalid identifier");
  }
  return value;
}
function requireImageRole(role) {
  if (!["scene", "person", "reference"].includes(role))
    throw new ValidationError("Invalid image role");
}
function requireReferencePair({ scene, person }) {
  if (!scene || !person)
    throw new MissingReferenceError("Add scene and person images first");
}
function requireRevisedPrompt(pending) {
  if (pending)
    throw new ValidationError(
      "Save the complete revised composition prompt before generating this fresh version"
    );
}
function requireGenerationReady(ready, message) {
  if (!ready) throw new GenerationNotReadyError(message);
}
function requireChoices(choices) {
  if (JSON.stringify(choices).length > 1e4)
    throw new ValidationError("Choices too long");
}
function requireOutfits(outfits) {
  if (!Array.isArray(outfits) || outfits.length > 6)
    throw new ValidationError("Invalid outfits");
}
function requireEditInstruction(instruction) {
  if (typeof instruction !== "string" || !instruction.trim() || instruction.length > 2e4)
    throw new ValidationError("Provide the follow-up edit instruction");
}
function requireOriginalRevisionReferences(parent, referenceMode) {
  if (parent && referenceMode !== "original")
    throw new ValidationError(
      "This older draft uses a generated base. Create a fresh prompt revision with compose_edit from its completed source version."
    );
}

// worker/domain/identity.js
var identifier = requireIdentifier;
var GenerationRef = class {
  constructor(draftId, requestId) {
    this.draftId = identifier(draftId);
    this.requestId = identifier(requestId);
    Object.freeze(this);
  }
  toJSON() {
    return { draft_id: this.draftId, request_id: this.requestId };
  }
};

// worker/domain/reference-guards.js
var MAX_ADDITIONAL_REFERENCES = 8;
var MAX_REFERENCE_BYTES = 20 * 1024 * 1024;
function requireReferenceKey(key) {
  if (typeof key !== "string" || !/^[a-z][a-z0-9_-]{0,39}$/.test(key) || ["scene", "person"].includes(key) || key.startsWith("ref_image_"))
    throw new ValidationError(
      "Use a short lowercase reference key, such as outfit or shoes"
    );
  return key;
}
function requireReferencePurpose(purpose) {
  if (typeof purpose !== "string" || !purpose.trim() || purpose.length > 500)
    throw new ValidationError(
      "Describe what to use from this reference in 1\u2013500 characters"
    );
  return purpose.trim();
}
function requireReferenceCapacity(references, key) {
  if (references.length >= MAX_ADDITIONAL_REFERENCES && !references.some((item) => item.key === key))
    throw new ValidationError(
      "Use at most eight additional references (ten images including scene and person)"
    );
}
function requireReferenceExists(references, key) {
  if (!references.some((item) => item.key === key))
    throw new MissingReferenceError(
      "That optional reference is not attached to this draft"
    );
}
function requireReferenceBudget(bytes) {
  if (bytes > MAX_REFERENCE_BYTES)
    throw new ValidationError(
      "Combined reference images must be at most 20 MiB; use smaller images or remove an optional reference"
    );
}
function requireStoredReference(asset2) {
  if (!asset2)
    throw new MissingReferenceError(
      "A saved reference image is unavailable; attach it again before generating"
    );
  return asset2;
}
function requirePromptReferences(text, count) {
  for (const match of text.matchAll(/ref_image_(\d+)/g)) {
    if (Number(match[1]) >= count)
      throw new ValidationError(
        "The prompt or layout cites an image that is not attached; read the draft reference_map"
      );
  }
}

// worker/domain/generation-settings.js
var DEFAULT_RESOLUTION = "2k";
var RESOLUTIONS = Object.freeze([
  "768sq",
  "1k",
  "1.5k",
  "2k",
  "4k",
  "match_input"
]);
function requireResolution(value = DEFAULT_RESOLUTION) {
  if (!RESOLUTIONS.includes(value))
    throw new ValidationError(
      "Choose an output resolution: 768sq, 1k, 1.5k, 2k, 4k or match_input"
    );
  return value;
}

// worker/domain/layout-guards.js
function validPrompt(value, referenceCount = 2) {
  if (typeof value !== "string" || value.trim().length < 30 || value.length > 3e4)
    throw new ValidationError("Provide a complete composition prompt");
  if (/@[A-Za-z_][\w-]*/.test(value))
    throw new ValidationError("Use image 1 for the scene and image 2 for the person");
  requirePromptReferences(value, referenceCount);
  return value;
}
function checkBox(box) {
  if (!Array.isArray(box) || box.length !== 4 || box.some((x) => !Number.isInteger(x) || x < 0 || x > 1e3) || box[0] >= box[2] || box[1] >= box[3])
    throw new ValidationError(
      "Boxes must be [top,left,bottom,right] integers on a 0\u20131000 grid with positive area"
    );
}
function validateRows(rows, referenceCount = 2) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 64)
    throw new ValidationError("Save 1\u201364 measured bounding-box rows before generating");
  const ids = /* @__PURE__ */ new Set();
  for (const r of rows) {
    requireRowShape(r);
    requireRowIdentity(r, ids);
    ids.add(r.id);
    requireRowDescription(r);
    requireRowReference(r, referenceCount);
    requirePromptReferences(r.desc, referenceCount);
    requireRowBoxes(r);
    requireChangedRegion(r);
  }
  return JSON.parse(JSON.stringify(rows));
}
function requireRowShape(r) {
  if (!r || typeof r !== "object" || Object.keys(r).sort().join(",") !== "desc,from,id,src_bbox,tgt_bbox")
    throw new ValidationError(
      "Each row needs exactly id, from, src_bbox, tgt_bbox, desc"
    );
}
function requireRowIdentity(r, ids) {
  if (typeof r.id !== "string" || !/^[a-z][a-z0-9_]*_[0-9]+$/.test(r.id) || /^ref_image_/.test(r.id) || ids.has(r.id))
    throw new ValidationError(
      "Use unique lowercase element IDs ending in _1, _2, etc."
    );
}
function requireRowDescription(r) {
  if (typeof r.desc !== "string" || !r.desc.trim() || r.desc.length > 4e3)
    throw new ValidationError("Each box needs a concrete description");
}
function requireRowReference(r, referenceCount) {
  if (r.from !== null && (typeof r.from !== "string" || !/^ref_image_[0-9]$/.test(r.from) || Number(r.from.slice(10)) >= referenceCount))
    throw new ValidationError(
      "Box references must match an attached image in the draft reference_map"
    );
}
function requireRowBoxes(r) {
  if (r.from === null) {
    if (r.src_bbox !== null || r.tgt_bbox === null)
      throw new ValidationError("New rows require null source and a target box");
  } else if (r.src_bbox === null)
    throw new ValidationError("Reference rows need a source box");
  if (r.src_bbox !== null) checkBox(r.src_bbox);
  if (r.tgt_bbox !== null) checkBox(r.tgt_bbox);
}
function requireChangedRegion(r) {
  if (r.from === "ref_image_0" && JSON.stringify(r.src_bbox) === JSON.stringify(r.tgt_bbox))
    throw new ValidationError(
      "Preservation boxes are disabled. Use boxes only for changed regions; omit preservation instructions."
    );
}

// worker/domain/layout.js
var ReplacementLayout = class {
  constructor({ prompt, boxes, references = [] }) {
    this.caption = validPrompt(prompt, 2 + references.length);
    for (const reference of references)
      requirePromptReferences(reference.purpose, 2 + references.length);
    this.references = references;
    this.rows = validateRows(boxes, 2 + references.length).map(
      (row) => new ReplacementRegion(row)
    );
  }
  toPrompt() {
    const actions = this.rows.map((region) => region.instruction()).join(" ");
    return "Edit <ref_image_0> (image 1) directly. Use <ref_image_1> (image 2) as the identity reference for the edited person.\n\n" + (this.references.length ? this.references.map(
      (reference, index) => `Use <ref_image_${index + 2}> (image ${index + 3}) for ${reference.key}: ${reference.purpose}.`
    ).join("\n") + "\n\n" : "") + this.caption + "\n\n" + actions + "\n" + JSON.stringify(this.rows);
  }
};
var ReplacementRegion = class {
  #row;
  constructor(row) {
    this.#row = structuredClone(row);
  }
  instruction() {
    const { id, from, tgt_bbox, desc } = this.#row;
    const tag = "<" + id + ">";
    if (tgt_bbox === null)
      return "Remove " + tag + " from <" + from + "> and restore the scene behind it.";
    if (from === null) return "Create " + tag + " in its target box: " + desc + ".";
    return "Place " + tag + " from <" + from + "> in its target box: " + desc + ".";
  }
  toJSON() {
    return structuredClone(this.#row);
  }
};

// worker/domain/composition.js
var copy = (value) => JSON.parse(JSON.stringify(value));
var ReferenceImages = class {
  constructor({ scene, person, references = [] }) {
    this.scene = scene;
    this.person = person;
    this.additional = structuredClone(references);
  }
  requirePair() {
    requireReferencePair(this);
    return this;
  }
  entries() {
    return [
      ...["scene", "person"].filter((role) => this[role]).map((role) => [role, structuredClone(this[role])]),
      ...this.additional.map((reference, index) => [
        `ref_image_${index + 2}`,
        structuredClone(reference)
      ])
    ];
  }
  mapping() {
    return this.entries().map(([role, reference]) => {
      const index = role === "scene" ? 0 : role === "person" ? 1 : Number(role.slice(10));
      return {
        role,
        id: reference.id,
        key: reference.key || role,
        purpose: reference.purpose || role,
        tag: `ref_image_${index}`,
        image_number: index + 1
      };
    });
  }
};
var Composition = class _Composition {
  #record;
  constructor(record) {
    this.#record = copy({
      ...record,
      resolution: record.resolution ?? DEFAULT_RESOLUTION
    });
  }
  static create(id, now) {
    return new _Composition({
      id,
      choices: { mode: "replace", clothing: "reference", pose: "scene" },
      prompt: "",
      updated: now
    });
  }
  get id() {
    return this.#record.id;
  }
  get parent() {
    return structuredClone(this.#record.parent || null);
  }
  get references() {
    return new ReferenceImages(this.#record);
  }
  attach(role, image) {
    this.#record[role] = image;
    this.#record.prompt = "";
    this.#record.boxes = [];
    this.#record.outfits = [];
  }
  validateReferenceAttachment(key, purpose) {
    requireReferenceKey(key);
    requireReferencePurpose(purpose);
    requireReferenceCapacity(this.#record.references || [], key);
  }
  attachReference(key, purpose, image) {
    this.validateReferenceAttachment(key, purpose);
    const references = this.#record.references || [];
    const entry = { ...copy(image), key, purpose: requireReferencePurpose(purpose) };
    const index = references.findIndex((item) => item.key === key);
    if (index < 0) references.push(entry);
    else references[index] = entry;
    this.#record.references = references;
    this.#record.revision_pending = true;
  }
  removeReference(key) {
    requireReferenceKey(key);
    requireReferenceExists(this.#record.references || [], key);
    this.#record.references = this.#record.references.filter(
      (item) => item.key !== key
    );
    this.#record.boxes = [];
    this.#record.revision_pending = true;
  }
  revise(changes) {
    if (changes.resolution !== void 0)
      this.#record.resolution = requireResolution(changes.resolution);
    if (changes.boxes !== void 0)
      this.#record.boxes = validateRows(
        changes.boxes,
        2 + (this.#record.references || []).length
      );
    if (changes.prompt !== void 0) {
      this.#record.prompt = validPrompt(
        changes.prompt,
        2 + (this.#record.references || []).length
      );
      delete this.#record.revision_pending;
    }
    if (changes.choices) {
      requireChoices(changes.choices);
      this.#record.choices = copy(changes.choices);
    }
    if (changes.outfits) {
      requireOutfits(changes.outfits);
      this.#record.outfits = changes.outfits.map((outfit) => ({
        title: String(outfit.title).slice(0, 100),
        description: String(outfit.description).slice(0, 1e3)
      }));
    }
  }
  generationInput() {
    requireOriginalRevisionReferences(this.#record.parent, this.#record.reference_mode);
    requireRevisedPrompt(this.#record.revision_pending);
    this.references.requirePair();
    return {
      prompt: new ReplacementLayout(this.#record).toPrompt(),
      snapshot: copy({
        resolution: requireResolution(this.#record.resolution),
        scene: this.#record.scene,
        person: this.#record.person,
        references: this.#record.references || [],
        prompt: this.#record.prompt,
        boxes: this.#record.boxes,
        parent: this.#record.parent || null,
        choices: this.#record.choices,
        outfits: this.#record.outfits || [],
        reference_mode: this.#record.reference_mode || null
      })
    };
  }
  branch({ id, source, references, generation, instruction, now }) {
    requireEditInstruction(instruction);
    requireReferencePair(references);
    return new _Composition({
      id,
      ...copy(references),
      resolution: requireResolution(source.resolution),
      reference_mode: "original",
      parent: generation.ref.toJSON(),
      choices: copy(source.choices || {}),
      outfits: copy(source.outfits || []),
      prompt: source.prompt || "",
      boxes: copy(
        !source.parent || source.reference_mode === "original" ? source.boxes || [] : []
      ),
      revision_instruction: instruction.trim(),
      revision_pending: true,
      updated: now
    });
  }
  markSubmitted(requestId) {
    this.#record.lastJob = requestId;
  }
  touch(now) {
    this.#record.updated = now;
  }
  toJSON() {
    return copy(this.#record);
  }
  summary() {
    return {
      id: this.id,
      updated: this.#record.updated,
      hasScene: !!this.#record.scene,
      hasPerson: !!this.#record.person
    };
  }
};

// worker/domain/image-guards.js
function imageDimensions(data, mime) {
  if (mime === "image/png" && data.length > 24 && data[0] === 137 && data[1] === 80) {
    const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
    return [v.getUint32(16), v.getUint32(20)];
  }
  if (mime === "image/jpeg" && data[0] === 255 && data[1] === 216) {
    let i = 2;
    while (i + 9 < data.length) {
      if (data[i++] !== 255) continue;
      const marker = data[i++];
      if (marker === 217 || marker === 218) break;
      if (marker === 216 || marker === 0) continue;
      const len = data[i] * 256 + data[i + 1];
      if ([192, 193, 194].includes(marker))
        return [data[i + 5] * 256 + data[i + 6], data[i + 3] * 256 + data[i + 4]];
      if (len < 2) break;
      i += len;
    }
  }
  throw new ValidationError("Use a valid JPEG or PNG image");
}
function requireImageFormat(role, mime) {
  requireImageRole(role);
  if (!["image/jpeg", "image/png"].includes(mime))
    throw new ValidationError("Invalid image format");
}
function requireImageDimensions(width, height) {
  if (width < 256 || height < 256 || width * height > 16e6)
    throw new ValidationError(
      "Images must be at least 256\xD7256 and at most 16 megapixels"
    );
}

// worker/domain/image.js
var ImageUpload = class {
  constructor({ role, mime, data }) {
    requireImageFormat(role, mime);
    const [width, height] = imageDimensions(data, mime);
    requireImageDimensions(width, height);
    Object.assign(this, { role, mime, data, width, height });
  }
  reference(id) {
    return {
      id,
      mime: this.mime,
      width: this.width,
      height: this.height,
      size_bytes: this.data.length
    };
  }
};

// worker/application/polling-policy.js
var MAX_POLL_WAIT_SECONDS = 20;
var POLL_CHECK_INTERVAL_MS = 2e3;
var POLL_REQUEST_TIMEOUT_MS = 15e3;

// worker/application/errors.js
var NotFoundError = class extends StudioError {
};
var ConnectionRequiredError = class extends StudioError {
};
var ResultUnavailableError = class extends StudioError {
};

// worker/application/guards.js
function requireComposition(composition) {
  if (!composition) throw new NotFoundError("Composition not found");
  return composition;
}
function requireGeneration(generation, message = "Job not found") {
  if (!generation) throw new NotFoundError(message);
  return generation;
}
function requireStoredResult(result, message = "Result not stored yet; poll the existing job") {
  if (!result) throw new ResultUnavailableError(message);
  return result;
}
function requireBflConnection(key, message) {
  if (!key) throw new ConnectionRequiredError(message);
  return key;
}
function requireDownloadOffset(offset) {
  if (!Number.isSafeInteger(offset) || offset < 0)
    throw new ValidationError("Invalid download offset");
}
function requireBflKey(key) {
  if (typeof key !== "string" || key.trim().length < 8 || key.length > 4096)
    throw new ValidationError("Enter a valid BFL key");
  return key.trim();
}
function requireVisibleGeneration(generation) {
  if (generation.deleted) throw new NotFoundError("Generation deleted");
}
function requireGalleryCursor(cursor) {
  if (cursor !== void 0 && (typeof cursor !== "string" || cursor.length > 4096))
    throw new ValidationError("Invalid generations cursor");
}
function requirePollWait(seconds) {
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > MAX_POLL_WAIT_SECONDS)
    throw new ValidationError(
      `Polling wait must be an integer from 0 to ${MAX_POLL_WAIT_SECONDS} seconds`
    );
}
function requireUnvisitedRevision(ref, visited) {
  const key = JSON.stringify(ref.toJSON());
  if (visited.has(key) || visited.size >= 100)
    throw new ValidationError("Original reference history is invalid or too deep");
  visited.add(key);
}

// worker/application/draft-service.js
var DraftService = class {
  /** @param {import('./ports.js').Ports} ports */
  constructor(ports) {
    this.ports = ports;
  }
  async loadReferences(references) {
    const images = {};
    let total = 0;
    for (const [role, reference] of references.entries()) {
      const asset2 = await this.ports.images.get(reference.id);
      requireStoredReference(asset2);
      total += asset2.size;
      requireReferenceBudget(total);
      images[role] = { ...reference, asset: asset2 };
    }
    return images;
  }
  async composition(id) {
    const composition = await this.ports.compositions.get(id);
    requireComposition(composition);
    return composition;
  }
  async save(composition) {
    composition.touch(this.ports.now());
    await this.ports.compositions.save(composition);
    return { ...composition.toJSON(), reference_map: composition.references.mapping() };
  }
  async status(draftId) {
    return {
      connected: await this.ports.credentials.configured(),
      drafts: (await this.ports.compositions.list()).map(
        (composition) => composition.summary()
      ),
      draft_id: draftId || null
    };
  }
  async create() {
    return this.save(Composition.create(this.ports.ids(), this.ports.now()));
  }
  async read(id) {
    const composition = await this.composition(id);
    return {
      ...composition.toJSON(),
      reference_map: composition.references.mapping(),
      images: await this.loadReferences(composition.references)
    };
  }
  async attachImage(id, { role, file, reference_key, purpose }) {
    const composition = await this.composition(id);
    requireImageRole(role);
    if (role === "reference")
      composition.validateReferenceAttachment(reference_key, purpose);
    const image = new ImageUpload({
      role,
      ...await this.ports.chatImages.download(file)
    });
    let total = image.data.length;
    for (const [slot, reference] of composition.references.entries()) {
      if (slot === role || role === "reference" && reference.key === reference_key)
        continue;
      const asset2 = requireStoredReference(await this.ports.images.get(reference.id));
      total += asset2.size;
    }
    requireReferenceBudget(total);
    const imageId = this.ports.ids();
    await this.ports.images.put(imageId, image);
    if (role === "reference")
      composition.attachReference(reference_key, purpose, image.reference(imageId));
    else composition.attach(role, image.reference(imageId));
    return this.save(composition);
  }
  async removeReference(id, key) {
    const composition = await this.composition(id);
    composition.removeReference(key);
    return this.save(composition);
  }
  async update(id, changes) {
    const composition = await this.composition(id);
    composition.revise(changes);
    return this.save(composition);
  }
  async originalReferences(generation) {
    const { person, references = [] } = generation.inputSnapshot;
    const visited = /* @__PURE__ */ new Set();
    while (true) {
      const input = generation.inputSnapshot;
      if (!input.parent || input.reference_mode === "original")
        return { scene: input.scene, person, references };
      const ref = new GenerationRef(input.parent.draft_id, input.parent.request_id);
      requireUnvisitedRevision(ref, visited);
      await this.composition(ref.draftId);
      generation = requireGeneration(
        await this.ports.generations.get(ref),
        "Original reference history is unavailable; start from the original uploaded photos"
      );
      requireVisibleGeneration(generation);
    }
  }
  async edit(ref, instruction) {
    const composition = await this.composition(ref.draftId);
    const generation = await this.ports.generations.get(ref);
    requireGeneration(generation, "Select a completed generation from this draft");
    requireVisibleGeneration(generation);
    generation.requireReady("Select a completed generation from this draft");
    const source = generation.inputSnapshot;
    const references = await this.originalReferences(generation);
    const child = composition.branch({
      id: this.ports.ids(),
      source,
      references,
      generation,
      instruction,
      now: this.ports.now()
    });
    return this.save(child);
  }
};

// worker/domain/generation.js
var Generation = class _Generation {
  #record;
  constructor(record) {
    this.#record = structuredClone(record);
  }
  static start(ref, input, now, submittedPrompt) {
    return new _Generation({
      id: ref.requestId,
      draft_id: ref.draftId,
      status: "Submitting",
      created: now,
      input,
      ...submittedPrompt !== void 0 ? { submitted_prompt: submittedPrompt } : {},
      resolution: requireResolution(input.resolution),
      aspect_ratio: "auto"
    });
  }
  get resolution() {
    return this.#record.resolution ?? this.#record.input?.resolution ?? DEFAULT_RESOLUTION;
  }
  get ref() {
    return new GenerationRef(this.#record.draft_id, this.#record.id);
  }
  get deleted() {
    return this.#record.status === "Deleted";
  }
  delete(now) {
    if (this.deleted) return;
    this.#record = {
      id: this.#record.id,
      draft_id: this.#record.draft_id,
      status: "Deleted",
      deleted_at: now
    };
  }
  get ready() {
    return this.#record.status === "Ready";
  }
  get pollingUrl() {
    return this.#record.polling_url;
  }
  get sourceUrl() {
    return this.#record.result_source_url;
  }
  get references() {
    return new ReferenceImages(this.#record.input);
  }
  requireReady(message = "The result is not ready; poll the existing job first") {
    requireGenerationReady(this.ready, message);
  }
  get inputSnapshot() {
    return {
      ...structuredClone(this.#record.input || {}),
      resolution: this.resolution
    };
  }
  submitted(result) {
    Object.assign(this.#record, result);
  }
  uncertain() {
    Object.assign(this.#record, {
      status: "Unknown",
      message: "Submission outcome is uncertain. Do not submit again; check your BFL dashboard."
    });
  }
  observe(result) {
    this.#record.status = result.status;
    this.#record.progress = result.progress ?? null;
    const error = result.error || result.details?.error;
    this.#record.error = typeof error === "string" ? error.slice(0, 2e3) : null;
  }
  downloaded(sourceUrl) {
    this.#record.result_source_url = sourceUrl;
  }
  toJSON() {
    return structuredClone(this.#record);
  }
  promptDetails() {
    if (typeof this.#record.submitted_prompt === "string" && this.#record.submitted_prompt.length)
      return { text: this.#record.submitted_prompt, source: "submitted" };
    const input = this.#record.input;
    const caption = input?.prompt;
    if (typeof caption !== "string" || !caption.length)
      return { text: "", source: "unavailable" };
    try {
      return { text: new ReplacementLayout(input).toPrompt(), source: "reconstructed" };
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      return { text: caption, source: "saved" };
    }
  }
  gallerySummary() {
    const record = this.#record;
    return {
      draft_id: record.draft_id,
      request_id: record.id,
      status: record.status,
      created: record.created || null,
      prompt: record.input?.prompt || "",
      resolution: this.resolution
    };
  }
  summary() {
    const j = this.#record;
    return {
      request_id: j.id,
      status: j.status,
      created: j.created,
      parent: j.input?.parent || null,
      prompt: j.input?.prompt || null,
      boxes: j.input?.boxes || null,
      resolution: this.resolution
    };
  }
};
function isGenerationPending(status) {
  return ["Pending", "Reasoning", "Generating"].includes(status);
}

// worker/application/generation-polling.js
var canContinue = (state) => isGenerationPending(state.status) && !!state.polling_url;
function pollingResponse(state) {
  const active = canContinue(state);
  const summary = state.result ? state : {
    id: state.id,
    draft_id: state.draft_id,
    status: state.status,
    progress: state.progress ?? null,
    error: state.error ?? null,
    message: state.message ?? null
  };
  return {
    ...summary,
    polling: {
      continue_polling: active,
      retry_after_seconds: active ? POLL_CHECK_INTERVAL_MS / 1e3 : null
    }
  };
}
var GenerationPolling = class {
  constructor({ clock, check }) {
    this.clock = clock;
    this.check = check;
  }
  async wait(ref, seconds = 0) {
    requirePollWait(seconds);
    if (!seconds)
      return pollingResponse(await this.check(ref, POLL_REQUEST_TIMEOUT_MS));
    const deadline = this.clock.now() + seconds * 1e3;
    const remaining = () => Math.max(0, deadline - this.clock.now());
    const timeout = (budget) => Math.max(1, Math.ceil(Math.min(POLL_REQUEST_TIMEOUT_MS, budget)));
    let state = await this.check(ref, timeout(seconds * 1e3));
    while (canContinue(state)) {
      const delay = Math.min(POLL_CHECK_INTERVAL_MS, remaining());
      if (!delay) break;
      await this.clock.sleep(delay);
      const budget = remaining();
      if (!budget) break;
      state = await this.check(ref, timeout(budget));
    }
    return pollingResponse(state);
  }
};

// worker/application/result-descriptor.js
function resultDescriptor(generation, asset2) {
  return {
    id: generation.ref.requestId,
    draft_id: generation.ref.draftId,
    status: "Ready",
    resolution: generation.resolution,
    result: {
      available: true,
      mime: asset2.mime,
      size_bytes: asset2.size,
      fetch_url: generation.sourceUrl || null
    }
  };
}

// worker/application/generation-service.js
var GenerationService = class {
  /**
   * @param {import('./ports.js').Ports} ports
   * @param {import('./draft-service.js').DraftService} drafts
   */
  constructor(ports, drafts) {
    this.ports = ports;
    this.drafts = drafts;
    this.polling = new GenerationPolling({
      clock: ports.pollingClock,
      check: (ref, timeout) => this.poll(ref, timeout)
    });
  }
  async generation(ref) {
    await this.drafts.composition(ref.draftId);
    const generation = await this.ports.generations.get(ref);
    requireGeneration(generation);
    requireVisibleGeneration(generation);
    return generation;
  }
  async history(id, cursor) {
    const composition = await this.drafts.composition(id);
    const page = await this.ports.generations.list(id, cursor);
    return {
      draft_id: id,
      parent: composition.parent,
      generations: page.items.map((generation) => generation.summary()),
      next_cursor: page.cursor
    };
  }
  async listGenerations(cursor) {
    requireGalleryCursor(cursor);
    const page = await this.ports.generations.listAll(cursor);
    return {
      generations: page.items.map((generation) => generation.gallerySummary()),
      next_cursor: page.cursor
    };
  }
  async deleteGeneration(ref) {
    await this.drafts.composition(ref.draftId);
    const generation = requireGeneration(await this.ports.generations.get(ref));
    generation.delete(this.ports.now());
    await this.ports.generations.save(generation);
    await this.ports.results.remove(ref);
    return { ...ref.toJSON(), status: "Deleted", deleted: true };
  }
  async generate(ref) {
    const composition = await this.drafts.composition(ref.draftId);
    const existing = await this.ports.generations.get(ref);
    if (existing) return existing.toJSON();
    const input = composition.generationInput();
    const images = await this.drafts.loadReferences(composition.references);
    const key = await this.ports.credentials.get();
    requireBflConnection(key, "Connect BFL on the private setup page first");
    const generation = Generation.start(
      ref,
      input.snapshot,
      this.ports.now(),
      input.prompt
    );
    if (!await this.ports.generations.claim(generation))
      return (await this.ports.generations.get(ref) || generation).toJSON();
    try {
      generation.submitted(
        await this.ports.generator.submit(
          { prompt: input.prompt, images, resolution: input.snapshot.resolution },
          key
        )
      );
    } catch {
      generation.uncertain();
    }
    if (await this.ports.generations.save(generation) === false)
      return (await this.ports.generations.get(ref)).toJSON();
    composition.markSubmitted(ref.requestId);
    await this.drafts.save(composition);
    return generation.toJSON();
  }
  async poll(ref, timeout = POLL_REQUEST_TIMEOUT_MS) {
    const generation = await this.generation(ref);
    if (generation.ready) {
      const asset2 = await this.ports.results.head(ref);
      if (asset2) return resultDescriptor(generation, asset2);
    }
    if (!generation.pollingUrl) return generation.toJSON();
    const key = await this.ports.credentials.get();
    requireBflConnection(key, "Reconnect BFL to resume");
    const result = await this.ports.generator.poll(generation.pollingUrl, key, timeout);
    generation.observe(result);
    if (generation.ready) {
      const image = await this.ports.generator.download(result.result?.sample);
      await this.ports.results.put(ref, image);
      generation.downloaded(result.result.sample);
    }
    if (await this.ports.generations.save(generation) === false) {
      await this.ports.results.remove(ref);
      requireVisibleGeneration(await this.ports.generations.get(ref));
    }
    return generation.ready ? resultDescriptor(generation, await this.ports.results.head(ref)) : generation.toJSON();
  }
  async waitForGeneration(ref, seconds = 0) {
    return this.polling.wait(ref, seconds);
  }
};

// worker/application/result-service.js
var ResultService = class {
  /**
   * @param {import('./ports.js').Ports} ports
   * @param {(ref: import('../domain/identity.js').GenerationRef) => Promise<import('../domain/generation.js').Generation>} loadGeneration
   */
  constructor(ports, loadGeneration) {
    this.ports = ports;
    this.loadGeneration = loadGeneration;
  }
  async preview(ref) {
    const generation = await this.loadGeneration(ref);
    generation.requireReady();
    const asset2 = await this.ports.results.head(ref);
    requireStoredResult(asset2);
    return {
      ...resultDescriptor(generation, asset2),
      prompt_details: generation.promptDetails()
    };
  }
  async result(ref) {
    const generation = await this.loadGeneration(ref);
    generation.requireReady();
    const asset2 = await this.ports.results.head(ref);
    requireStoredResult(asset2);
    if (!generation.sourceUrl && generation.pollingUrl) {
      try {
        const key = await this.ports.credentials.get();
        const source = key ? await this.ports.generator.recoverUrl(generation.pollingUrl, key) : null;
        if (source) {
          generation.downloaded(source);
          await this.ports.generations.save(generation);
        }
      } catch {
      }
    }
    return resultDescriptor(generation, asset2);
  }
  async resultChunk(ref, offset) {
    const generation = await this.loadGeneration(ref);
    generation.requireReady();
    requireDownloadOffset(offset);
    const asset2 = await this.ports.results.head(ref);
    requireStoredResult(asset2);
    if (offset >= asset2.size)
      return {
        offset,
        next_offset: offset,
        total_bytes: asset2.size,
        eof: true,
        bytes: new Uint8Array()
      };
    const part = await this.ports.results.get(ref, { offset, length: 49152 });
    const bytes = await part.readBytes();
    return {
      mime: part.mime,
      offset,
      next_offset: offset + bytes.length,
      total_bytes: asset2.size,
      eof: offset + bytes.length >= asset2.size,
      bytes
    };
  }
  async download(ref) {
    const generation = await this.loadGeneration(ref);
    if (!generation.ready) return null;
    return this.ports.results.get(ref);
  }
};

// worker/application/composition-service.js
var CompositionService = class {
  /** @param {import('./ports.js').Ports} ports */
  constructor(ports) {
    this.ports = ports;
    this.drafts = new DraftService(ports);
    this.generations = new GenerationService(ports, this.drafts);
    this.results = new ResultService(ports, (ref) => this.generations.generation(ref));
  }
  status(draftId) {
    return this.drafts.status(draftId);
  }
  create() {
    return this.drafts.create();
  }
  read(id) {
    return this.drafts.read(id);
  }
  attachImage(id, input) {
    return this.drafts.attachImage(id, input);
  }
  removeReference(id, key) {
    return this.drafts.removeReference(id, key);
  }
  update(id, changes) {
    return this.drafts.update(id, changes);
  }
  edit(ref, instruction) {
    return this.drafts.edit(ref, instruction);
  }
  history(id, cursor) {
    return this.generations.history(id, cursor);
  }
  listGenerations(cursor) {
    return this.generations.listGenerations(cursor);
  }
  deleteGeneration(ref) {
    return this.generations.deleteGeneration(ref);
  }
  generate(ref) {
    return this.generations.generate(ref);
  }
  poll(ref, timeout) {
    return this.generations.poll(ref, timeout);
  }
  waitForGeneration(ref, seconds = 0) {
    return this.generations.waitForGeneration(ref, seconds);
  }
  preview(ref) {
    return this.results.preview(ref);
  }
  result(ref) {
    return this.results.result(ref);
  }
  resultChunk(ref, offset) {
    return this.results.resultChunk(ref, offset);
  }
  download(ref) {
    return this.results.download(ref);
  }
  async connect(key) {
    const validatedKey = requireBflKey(key);
    await this.ports.generator.verify(validatedKey);
    await this.ports.credentials.save(validatedKey);
    return { connected: true };
  }
  async disconnect() {
    await this.ports.credentials.remove();
    return { connected: false };
  }
};

// worker/adapters/inbound/errors.js
var AuthenticationError = class extends StudioError {
};
var UnknownToolError = class extends StudioError {
};
var UnsupportedResourceError = class extends StudioError {
};
var ForbiddenError = class extends StudioError {
  constructor() {
    super("Forbidden");
    this.httpStatus = 403;
  }
};
var HttpResponseError = class extends StudioError {
  constructor(body, httpStatus) {
    super(body || "Method not allowed");
    Object.assign(this, { body, httpStatus });
  }
};
var MethodNotAllowedError = class extends HttpResponseError {
  constructor(body = null) {
    super(body, 405);
  }
};
var DownloadNotFoundError = class extends HttpResponseError {
  constructor(message) {
    super(message, 404);
  }
};

// worker/adapters/inbound/guards.js
function requireAuthenticatedUser(request) {
  const userId = request.headers.get("oai-authenticated-user-id");
  if (!userId)
    throw new AuthenticationError("Sign in to your private Studio to continue");
  return identifier(userId);
}
function requireApiWrite(request, url) {
  if (request.method !== "POST" || request.headers.get("origin") !== url.origin)
    throw new ForbiddenError();
}
function requireTool(routes, name) {
  if (!Object.hasOwn(routes, name)) throw new UnknownToolError("Unknown tool");
  return routes[name];
}
function requireSupportedResourceMethod(method) {
  if (method === "resources/read")
    throw new UnsupportedResourceError(
      "This plugin uses conversational chat; custom UI is disabled"
    );
}
function requireRequestMethod(request, method, body = null) {
  if (request.method !== method) throw new MethodNotAllowedError(body);
}
function requireDownloadPath(parts) {
  if (parts.length !== 4) throw new DownloadNotFoundError("Not found");
}
function requireDownloadAsset(asset2) {
  if (!asset2) throw new DownloadNotFoundError("Result not stored");
  return asset2;
}

// worker/adapters/inbound/responses.js
function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" }
  });
}
function htmlResponse(html, { cache = "no-store", policy } = {}) {
  return new Response(html, {
    headers: {
      "content-type": "text/html;charset=utf-8",
      "cache-control": cache,
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      ...policy ? { "content-security-policy": policy } : {}
    }
  });
}
function privatePage(html, { nonce } = {}) {
  const policy = [
    "default-src 'none'",
    "img-src 'self'",
    "style-src 'unsafe-inline'",
    ...nonce ? [`script-src 'nonce-${nonce}'`, "connect-src 'self'"] : [],
    "base-uri 'none'",
    "frame-ancestors 'self'"
  ].join("; ");
  return htmlResponse(html, { cache: "private, no-store", policy });
}
function imageResponse(asset2, { inline = false } = {}) {
  const extension = asset2.mime === "image/png" ? "png" : asset2.mime === "image/webp" ? "webp" : "jpg";
  return new Response(asset2.body, {
    headers: {
      "content-type": asset2.mime,
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="flux-composition.${extension}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff"
    }
  });
}
function errorResponse(error) {
  if (error instanceof HttpResponseError)
    return new Response(error.body, { status: error.httpStatus });
  return jsonResponse(
    { error: error?.message || "Request failed" },
    error instanceof ForbiddenError ? 403 : 400
  );
}

// worker/adapters/inbound/views.js
function galleryPage(template) {
  const nonce = crypto.randomUUID();
  return privatePage(template.replaceAll("__NONCE__", nonce), { nonce });
}
function escapeText(value) {
  return value.replace(
    /[&<>"']/g,
    (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]
  );
}
function resultPage(template, ref, result, prompt = { text: "", source: "unavailable" }) {
  const format = { "image/png": "PNG", "image/jpeg": "JPEG", "image/webp": "WebP" }[result.mime] || "image";
  const size = result.size_bytes >= 1048576 ? `${(result.size_bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.ceil(result.size_bytes / 1024))} KB`;
  const promptNote = {
    submitted: "The exact prompt submitted for this version, including Studio\u2019s reference labels and layout instructions.",
    reconstructed: "Reconstructed from this version\u2019s saved prompt and layout. Older versions did not store the final submitted text.",
    saved: "Saved prompt for this version. The final submitted text is unavailable for this older version.",
    unavailable: "This older version does not include a saved generation prompt."
  }[prompt.source];
  return privatePage(
    template.replaceAll("__RESULT_PATH__", `${ref.draftId}/${ref.requestId}`).replaceAll("__FORMAT__", format).replaceAll("__SIZE__", size).replaceAll("__PROMPT_NOTE__", promptNote).replaceAll(
      "__PROMPT_TEXT__",
      () => escapeText(prompt.text || "No prompt available.")
    )
  );
}

// worker/adapters/inbound/mcp-responses.js
function toolResponse(name, data) {
  const chunk = name === "compose_result_chunk";
  const summary = {
    ...data,
    images: data.images ? Object.fromEntries(
      Object.entries(data.images).map(([role, image]) => [
        role,
        { ...image, data: void 0 }
      ])
    ) : void 0,
    polling_url: void 0,
    ...chunk ? { data: void 0 } : {}
  };
  const content = [{ type: "text", text: JSON.stringify(summary) }];
  if (name === "compose_read") {
    for (const image of Object.values(data.images || {}))
      content.push({ type: "image", data: image.data, mimeType: image.mime });
  }
  if (name === "compose_result" && data.result)
    content.push({
      type: "resource_link",
      uri: data.result.view_url,
      name: "flux-composition",
      mimeType: "text/html",
      description: "Open the private Studio detail page to preview and download the completed image."
    });
  const result = {
    content,
    structuredContent: chunk ? { ...data, polling_url: void 0 } : summary
  };
  console.info(
    JSON.stringify({
      event: "compose_tool_completed",
      tool: name,
      status: data.status || "ok",
      response_bytes: JSON.stringify(result).length,
      result_bytes: data.result?.size_bytes || null
    })
  );
  return result;
}
function attachmentStarted(file) {
  console.info(
    JSON.stringify({
      event: "compose_attachment_started",
      has_file_input: !!file && typeof file === "object",
      has_file_id: typeof file?.file_id === "string" && !!file.file_id,
      has_download_url: typeof file?.download_url === "string" && !!file.download_url
    })
  );
}
function toolFailure(name, error) {
  if (name === "compose_attach_image") {
    const code = /^ATTACHMENT_[A-Z_]+$/.test(error.code || "") ? error.code : "ATTACHMENT_DRAFT_OR_IMAGE_INVALID";
    const urlDiagnostic = error.urlRejection ? { url_rejection: error.urlRejection, download_host: error.urlHost || null } : {};
    console.warn(
      JSON.stringify({
        event: "compose_attachment_failed",
        code,
        stage: error.stage || "draft_or_image_validation",
        http_status: error.httpStatus || null,
        ...urlDiagnostic
      })
    );
    return {
      isError: true,
      content: [{ type: "text", text: error.message }],
      structuredContent: {
        error: {
          code,
          message: error.message,
          retryable: error.retryable === true,
          ...urlDiagnostic
        }
      }
    };
  }
  return { isError: true, content: [{ type: "text", text: error.message }] };
}

// worker/adapters/inbound/tool-contracts.js
var bboxSchema = {
  type: "array",
  items: { type: "integer", minimum: 0, maximum: 1e3 },
  minItems: 4,
  maxItems: 4
};
var nullableBox = { anyOf: [bboxSchema, { type: "null" }] };
var rowsSchema = {
  type: "array",
  minItems: 1,
  maxItems: 64,
  items: {
    type: "object",
    additionalProperties: false,
    properties: {
      id: { type: "string" },
      from: {
        anyOf: [
          { type: "string", enum: ["ref_image_0", "ref_image_1"] },
          { type: "null" }
        ]
      },
      src_bbox: nullableBox,
      tgt_bbox: nullableBox,
      desc: { type: "string" }
    },
    required: ["id", "from", "src_bbox", "tgt_bbox", "desc"]
  }
};
var specs = [
  [
    "compose_open",
    "Read connection and composition status for the conversational workflow",
    { draft_id: { type: "string" } }
  ],
  ["compose_status", "Read BFL connection status and saved compositions", {}],
  [
    "compose_generations",
    "List saved generations across all of the signed-in user\u2019s drafts, with pagination and private preview links. Does not generate or charge.",
    { cursor: { type: "string" } }
  ],
  [
    "compose_delete_generation",
    "Delete one generation\u2019s saved image and history entry. Preserves drafts and reference images. Keeps a minimal deletion marker to prevent request-ID reuse. Does not cancel BFL jobs or refund charges. Use only when the user requests deletion of the selected generation.",
    { draft_id: { type: "string" }, request_id: { type: "string" } }
  ],
  ["compose_create", "Create an empty composition draft", {}],
  [
    "compose_read",
    "Read a composition including all saved reference images and reference_map, mapping each key/purpose to its exact prompt tag and image number",
    { draft_id: { type: "string" } }
  ],
  [
    "compose_attach_image",
    "Attach a user-uploaded chat photo to an existing draft as scene, person or an optional named reference (role reference, reference_key and purpose) using the native file input. Downloads and stores JPEG/PNG bytes, returns saved image ID and dimensions. Never generates or charges.",
    {
      draft_id: { type: "string" },
      role: { type: "string", enum: ["scene", "person", "reference"] },
      reference_key: {
        type: "string",
        description: "For role reference: stable lowercase key, such as outfit. Reusing a key replaces that optional image in place."
      },
      purpose: {
        type: "string",
        description: "For role reference: what to take from this image, such as the coat fabric and cut. Required with reference_key for optional references."
      },
      file: {
        type: "object",
        properties: {
          download_url: { type: "string" },
          file_id: { type: "string" },
          mime_type: { type: "string" },
          file_name: { type: "string" }
        },
        required: ["download_url", "file_id"],
        additionalProperties: false
      }
    }
  ],
  [
    "compose_remove_reference",
    "Detach one optional named reference from the current draft. Preserves scene/person, old versions and shared image assets. Rebuild the complete prompt and boxes using the returned reference_map before generation. Does not generate or charge.",
    { draft_id: { type: "string" }, reference_key: { type: "string" } }
  ],
  [
    "compose_update",
    "Save creative choices, output resolution and a complete final-image prompt; does not generate",
    {
      draft_id: { type: "string" },
      prompt: { type: "string" },
      resolution: {
        type: "string",
        enum: [...RESOLUTIONS],
        description: "Output resolution requested in chat; saved on this draft. Defaults to 2k for new/legacy drafts. Resolution classes are not exact pixel dimensions; match_input follows the first reference size. Does not generate or charge."
      },
      boxes: rowsSchema,
      choices: { type: "object" },
      outfits: {
        type: "array",
        items: {
          type: "object",
          properties: { title: { type: "string" }, description: { type: "string" } },
          required: ["title", "description"]
        }
      }
    }
  ],
  [
    "compose_generate",
    "Submit one paid FLUX 3 Image generation for this draft. Never retry with a different request_id after an uncertain response.",
    { draft_id: { type: "string" }, request_id: { type: "string" } }
  ],
  [
    "compose_history",
    "List saved generations of a draft with request IDs and lineage; use these IDs to select any version for prompt revision",
    { draft_id: { type: "string" }, cursor: { type: "string" } }
  ],
  [
    "compose_edit",
    "Prepare a fresh-version draft from a completed version\u2019s saved prompt and original uploaded scene/person references. Never uses the generated output as an input. Revise the complete prompt and boxes with compose_update before compose_generate. Does not generate or charge.",
    {
      draft_id: { type: "string" },
      source_request_id: { type: "string" },
      instruction: { type: "string" }
    }
  ],
  [
    "compose_result",
    "Get the private Studio image preview page (result.view_url) and download link for a completed image; return the view_url to the user. No new generation",
    { draft_id: { type: "string" }, request_id: { type: "string" } }
  ],
  [
    "compose_result_chunk",
    "Recover a stored image in bounded 48 KiB chunks when direct download is unavailable. Reassemble locally; do not print the data.",
    {
      draft_id: { type: "string" },
      request_id: { type: "string" },
      offset: { type: "integer", minimum: 0 }
    }
  ],
  [
    "compose_poll",
    "Poll an existing generation without submitting a new one. Set wait_seconds:20 to check periodically for up to 20 seconds. When polling.continue_polling is true, automatically call compose_poll again with the SAME IDs until Ready or a terminal failure; do not ask the user to refresh. At Ready, call compose_result and deliver its view_url.",
    {
      draft_id: { type: "string" },
      request_id: { type: "string" },
      wait_seconds: { type: "integer", minimum: 0, maximum: MAX_POLL_WAIT_SECONDS }
    }
  ]
];
function toolList() {
  return specs.map(([name, description, properties]) => ({
    name,
    description,
    inputSchema: {
      type: "object",
      properties,
      additionalProperties: false,
      required: Object.keys(properties).filter(
        (x) => !(name === "compose_open") && !(name === "compose_attach_image" && ["reference_key", "purpose"].includes(x)) && !(name === "compose_poll" && x === "wait_seconds") && !(["compose_history", "compose_generations"].includes(name) && x === "cursor") && !(name === "compose_update" && ["prompt", "choices", "outfits", "boxes", "resolution"].includes(x))
      )
    },
    annotations: {
      readOnlyHint: [
        "compose_generations",
        "compose_open",
        "compose_status",
        "compose_read",
        "compose_history",
        "compose_result",
        "compose_result_chunk"
      ].includes(name),
      destructiveHint: name === "compose_delete_generation",
      ...name === "compose_delete_generation" ? { idempotentHint: true } : {},
      openWorldHint: name === "compose_generate"
    },
    ...name === "compose_attach_image" ? { _meta: { "openai/fileParams": ["file"] } } : {}
  }));
}

// worker/adapters/inbound/tool-router.js
async function invokeTool(service, name, args = {}) {
  const generationRef = () => new GenerationRef(args.draft_id, args.request_id);
  const routes = {
    compose_open: () => service.status(args.draft_id),
    compose_status: () => service.status(),
    compose_create: () => service.create(),
    compose_generations: () => service.listGenerations(args.cursor),
    compose_delete_generation: () => service.deleteGeneration(generationRef()),
    compose_read: () => service.read(args.draft_id),
    compose_attach_image: () => service.attachImage(args.draft_id, {
      role: args.role,
      file: args.file,
      reference_key: args.reference_key,
      purpose: args.purpose
    }),
    compose_remove_reference: () => service.removeReference(args.draft_id, args.reference_key),
    compose_update: () => service.update(args.draft_id, args),
    compose_history: () => service.history(args.draft_id, args.cursor),
    compose_edit: () => service.edit(
      new GenerationRef(args.draft_id, args.source_request_id),
      args.instruction
    ),
    compose_generate: () => service.generate(generationRef()),
    compose_poll: () => service.waitForGeneration(generationRef(), args.wait_seconds),
    compose_result: () => service.result(generationRef()),
    compose_result_chunk: () => service.resultChunk(generationRef(), args.offset)
  };
  return requireTool(routes, name)();
}

// worker/shared/encoding.js
function encodeBase64(data) {
  let value = "";
  for (let offset = 0; offset < data.length; offset += 8192) {
    value += String.fromCharCode(...data.subarray(offset, offset + 8192));
  }
  return btoa(value);
}
function decodeBase64(value) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

// worker/adapters/inbound/tool-presenter.js
async function present(data, origin) {
  const output = { ...data };
  delete output.submitted_prompt;
  if ("connected" in output && output.drafts) {
    output.setup_url = origin + "/connect";
    output.gallery_url = origin + "/generations";
  }
  if (output.generations)
    output.generations = output.generations.map((item) => {
      const draftId = item.draft_id || output.draft_id;
      return {
        ...item,
        draft_id: draftId,
        ...item.status === "Ready" ? {
          view_url: `${origin}/results/${draftId}/${item.request_id}`,
          image_url: `${origin}/image/${draftId}/${item.request_id}`
        } : {}
      };
    });
  if (output.result)
    output.result = {
      ...output.result,
      view_url: origin + "/results/" + output.draft_id + "/" + output.id,
      download_url: origin + "/download/" + output.draft_id + "/" + output.id
    };
  if (output.images) {
    output.images = Object.fromEntries(
      await Promise.all(
        Object.entries(output.images).map(async ([role, { asset: asset2, ...reference }]) => [
          role,
          { ...reference, data: encodeBase64(await asset2.readBytes()) }
        ])
      )
    );
  }
  if (output.bytes) {
    output.data = encodeBase64(output.bytes);
    delete output.bytes;
  }
  return output;
}

// worker/adapters/inbound/mcp.js
async function handleMcp(message, { service, origin }) {
  const { method, params = {} } = message;
  if (method === "server/discover")
    return {
      resultType: "complete",
      supportedVersions: ["2026-07-28"],
      capabilities: { tools: {} }
    };
  if (method === "initialize")
    return {
      protocolVersion: params.protocolVersion || "2025-11-25",
      serverInfo: { name: "flux-person-compose-studio", version: "1.0.0" },
      capabilities: { tools: {} }
    };
  if (method === "tools/list") return { tools: toolList() };
  if (method === "resources/list") return { resources: [] };
  requireSupportedResourceMethod(method);
  if (method !== "tools/call") return void 0;
  if (params.name === "compose_attach_image") attachmentStarted(params.arguments?.file);
  try {
    const data = await invokeTool(service(), params.name, params.arguments || {});
    return toolResponse(params.name, await present(data, origin));
  } catch (error) {
    return toolFailure(params.name, error);
  }
}

// worker/adapters/inbound/http.js
async function mcpRoute(request, context) {
  requireRequestMethod(
    request,
    "POST",
    request.method === "GET" ? "Method not allowed" : null
  );
  const message = await request.json();
  if (message.method.startsWith("notifications/"))
    return new Response(null, { status: 202 });
  const result = await handleMcp(message, context);
  if (result === void 0)
    return jsonResponse({
      jsonrpc: "2.0",
      id: message.id,
      error: { code: -32601, message: "Method not found" }
    });
  return jsonResponse({ jsonrpc: "2.0", id: message.id, result });
}
async function downloadRoute(request, url, service, inline = false) {
  requireRequestMethod(request, "GET");
  const parts = url.pathname.split("/");
  requireDownloadPath(parts);
  const asset2 = await service().download(new GenerationRef(parts[2], parts[3]));
  requireDownloadAsset(asset2);
  return imageResponse(asset2, { inline });
}
async function resultRoute(request, url, service, template) {
  requireRequestMethod(request, "GET");
  const parts = url.pathname.split("/");
  requireDownloadPath(parts);
  const ref = new GenerationRef(parts[2], parts[3]);
  const { result, prompt_details } = await service().preview(ref);
  return resultPage(template, ref, result, prompt_details);
}
async function apiRoute(request, url, service) {
  const application = service();
  requireApiWrite(request, url);
  const body = await request.json();
  if (url.pathname === "/api/connect")
    return jsonResponse(await application.connect(body.key));
  if (url.pathname === "/api/disconnect")
    return jsonResponse(await application.disconnect());
  if (url.pathname === "/api/tool")
    return jsonResponse(
      await present(
        await invokeTool(application, body.name, body.arguments || {}),
        url.origin
      )
    );
  return jsonResponse({ error: "Not found" }, 404);
}
function createHttpHandler({ serviceFor, html, resultHtml, galleryHtml }) {
  return async function handle(request) {
    const url = new URL(request.url);
    let scopedService;
    const service = () => scopedService ??= serviceFor(requireAuthenticatedUser(request));
    try {
      if (url.pathname === "/mcp")
        return await mcpRoute(request, { service, origin: url.origin });
      if (url.pathname === "/" || url.pathname === "/generations") {
        requireRequestMethod(request, "GET");
        service();
        return galleryPage(galleryHtml);
      }
      if (url.pathname.startsWith("/results/"))
        return await resultRoute(request, url, service, resultHtml);
      if (url.pathname.startsWith("/image/"))
        return await downloadRoute(request, url, service, true);
      if (url.pathname.startsWith("/download/"))
        return await downloadRoute(request, url, service);
      if (url.pathname.startsWith("/api/"))
        return await apiRoute(request, url, service);
      if (url.pathname === "/connect")
        return htmlResponse(html.replaceAll("__ORIGIN__", url.origin));
      return new Response("Not found", { status: 404 });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

// worker/adapters/outbound/errors.js
var StorageConflictError = class extends StudioError {
};
var BflError = class extends StudioError {
};
var CredentialConfigurationError = class extends StudioError {
};
var AttachmentError = class extends StudioError {
  constructor(code, message, { retryable = false, httpStatus, stage = "download", urlHost, urlRejection } = {}) {
    super(message);
    Object.assign(this, { code, retryable, httpStatus, stage, urlHost, urlRejection });
  }
};

// worker/adapters/outbound/storage-guards.js
function requireGenerationWrite(written) {
  if (!written)
    throw new StorageConflictError(
      "Generation changed concurrently; retry the same operation"
    );
}

// worker/adapters/outbound/r2-storage.js
var UserStorage = class {
  constructor(bucket, userId) {
    this.bucket = bucket;
    this.root = `users/${identifier(userId)}/`;
  }
  key(path) {
    return this.root + path;
  }
  async blob(path, options) {
    return this.bucket.get(this.key(path), options);
  }
  async metadata(path) {
    return this.bucket.head(this.key(path));
  }
  async putBlob(path, image) {
    await this.bucket.put(this.key(path), image.data, {
      httpMetadata: { contentType: image.mime }
    });
  }
  async remove(path) {
    await this.bucket.delete(this.key(path));
  }
  async read(path) {
    const object = await this.bucket.get(this.key(path));
    return object ? object.json() : null;
  }
  async write(path, value, options) {
    return this.bucket.put(this.key(path), JSON.stringify(value), {
      httpMetadata: { contentType: "application/json" },
      ...options
    });
  }
  async list(path, options) {
    const page = await this.bucket.list({ prefix: this.key(path), ...options });
    return {
      items: (await Promise.all(
        page.objects.map(
          async (object) => (await this.bucket.get(object.key))?.json()
        )
      )).filter(Boolean),
      cursor: page.truncated ? page.cursor : null
    };
  }
};
function asset(object) {
  return object ? {
    mime: object.httpMetadata.contentType,
    size: object.size,
    body: object.body,
    readBytes: async () => new Uint8Array(await object.arrayBuffer())
  } : null;
}
var R2Compositions = class {
  constructor(storage) {
    this.storage = storage;
  }
  async get(id) {
    const record = await this.storage.read(`drafts/${identifier(id)}`);
    return record ? new Composition(record) : null;
  }
  async save(composition) {
    await this.storage.write(`drafts/${composition.id}`, composition.toJSON());
  }
  async list() {
    return (await this.storage.list("drafts/", { limit: 30 })).items.map(
      (record) => new Composition(record)
    );
  }
};
var R2Generations = class {
  constructor(storage) {
    this.storage = storage;
  }
  path(ref) {
    return `jobs/${ref.draftId}/${ref.requestId}`;
  }
  async get(ref) {
    const record = await this.storage.read(this.path(ref));
    return record ? new Generation(record) : null;
  }
  async save(generation) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const object = await this.storage.blob(this.path(generation.ref));
      const current = object ? await object.json() : null;
      if (current?.status === "Deleted" && !generation.deleted) return false;
      const written = await this.storage.write(
        this.path(generation.ref),
        generation.toJSON(),
        {
          onlyIf: object ? { etagMatches: object.etag } : { etagDoesNotMatch: "*" }
        }
      );
      if (written) return true;
    }
    requireGenerationWrite(false);
  }
  async claim(generation) {
    return !!await this.storage.write(this.path(generation.ref), generation.toJSON(), {
      onlyIf: { etagDoesNotMatch: "*" }
    });
  }
  async page(prefix, cursor) {
    const page = await this.storage.list(prefix, {
      limit: 50,
      ...cursor ? { cursor } : {}
    });
    return {
      items: page.items.filter((record) => record.status !== "Deleted").map((record) => new Generation(record)),
      cursor: page.cursor
    };
  }
  async list(draftId, cursor) {
    return this.page(`jobs/${identifier(draftId)}/`, cursor);
  }
  async listAll(cursor) {
    return this.page("jobs/", cursor);
  }
};
var R2Images = class {
  constructor(storage) {
    this.storage = storage;
  }
  async get(id) {
    return asset(await this.storage.blob(`images/${identifier(id)}`));
  }
  async put(id, image) {
    await this.storage.putBlob(`images/${identifier(id)}`, image);
  }
};
var R2Results = class {
  constructor(storage) {
    this.storage = storage;
  }
  path(ref) {
    return `results/${ref.draftId}/${ref.requestId}`;
  }
  async lookup(method, ref, options) {
    return await this.storage[method](this.path(ref), options) || await this.storage[method](`results/${ref.requestId}`, options);
  }
  async get(ref, range) {
    return asset(await this.lookup("blob", ref, range ? { range } : void 0));
  }
  async head(ref) {
    const object = await this.lookup("metadata", ref);
    return object ? { mime: object.httpMetadata.contentType, size: object.size } : null;
  }
  async put(ref, image) {
    await this.storage.putBlob(this.path(ref), image);
  }
  async remove(ref) {
    await this.storage.remove(this.path(ref));
    if (!await this.storage.metadata(`results/${ref.requestId}`)) return;
    let cursor;
    do {
      const page = await this.storage.list("jobs/", {
        limit: 100,
        ...cursor ? { cursor } : {}
      });
      if (page.items.some(
        (job) => job.status !== "Deleted" && job.id === ref.requestId && job.draft_id !== ref.draftId
      ))
        return;
      cursor = page.cursor;
    } while (cursor);
    await this.storage.remove(`results/${ref.requestId}`);
  }
};
function storageAdapters(bucket, userId) {
  const storage = new UserStorage(bucket, userId);
  return {
    storage,
    compositions: new R2Compositions(storage),
    generations: new R2Generations(storage),
    images: new R2Images(storage),
    results: new R2Results(storage)
  };
}

// worker/adapters/outbound/credential-guards.js
function requireEncryptionKey(key) {
  if (!key)
    throw new CredentialConfigurationError("Credential storage needs configuration");
  return key;
}

// worker/adapters/outbound/credential-vault.js
var EncryptedCredentialVault = class {
  constructor(storage, { userId, encryptionKey }) {
    this.storage = storage;
    this.userId = userId;
    this.encryptionKey = encryptionKey;
  }
  async key() {
    requireEncryptionKey(this.encryptionKey);
    return crypto.subtle.importKey(
      "raw",
      Uint8Array.from(this.encryptionKey.match(/../g), (value) => parseInt(value, 16)),
      "AES-GCM",
      false,
      ["encrypt", "decrypt"]
    );
  }
  additionalData() {
    return new TextEncoder().encode(this.userId);
  }
  async configured() {
    return !!await this.storage.read("credential");
  }
  async get() {
    const credential = await this.storage.read("credential");
    if (!credential) return null;
    const raw = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: decodeBase64(credential.iv),
        additionalData: this.additionalData()
      },
      await this.key(),
      decodeBase64(credential.data)
    );
    return new TextDecoder().decode(raw);
  }
  async save(value) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: this.additionalData() },
      await this.key(),
      new TextEncoder().encode(value)
    );
    await this.storage.write("credential", {
      iv: encodeBase64(iv),
      data: encodeBase64(new Uint8Array(encrypted))
    });
  }
  async remove() {
    await this.storage.remove("credential");
  }
};

// worker/adapters/outbound/bfl-guards.js
function requirePollingUrl(value) {
  const url = requireUrl(value, "Invalid BFL polling host");
  if (url.protocol !== "https:" || !(url.hostname === "api.bfl.ai" || url.hostname.endsWith(".bfl.ai")) || url.username || url.password)
    throw new BflError("Invalid BFL polling host");
  return url.href;
}
function requireUrl(value, message) {
  try {
    return new URL(value);
  } catch (cause) {
    throw new BflError(message, { cause });
  }
}
function requireNoBflRedirect(response) {
  if (response.status >= 300 && response.status < 400)
    throw new BflError(
      "BFL returned an unexpected redirect. The request was stopped without forwarding credentials."
    );
}
function requireAcceptedBflKey(response) {
  if (!response.ok)
    throw new BflError(`BFL did not accept the key (HTTP ${response.status}).`);
}
function requireSuccessfulPoll(response) {
  if (!response.ok) throw new BflError("Polling failed; resume the same job later");
}
function requireResultUrl(value) {
  const url = requireUrl(value, "Invalid BFL result URL");
  if (url.protocol !== "https:" || url.username || url.password)
    throw new BflError("Invalid BFL result URL");
  if (![".bfl.ai", ".bfl.ml", ".blob.core.windows.net", ".amazonaws.com"].some(
    (suffix) => url.hostname.endsWith(suffix)
  ))
    throw new BflError("Unrecognized BFL download host; result remains at BFL");
  return url;
}
function requireResultResponse(response, mime) {
  if (!response.ok || !response.body || !["image/jpeg", "image/png", "image/webp"].includes(mime))
    throw new BflError("Result download failed; resume this job");
}
function requireResultSize(size) {
  if (size > 48 * 1024 * 1024) throw new BflError("Result too large");
}

// worker/adapters/outbound/bfl-generator.js
var BflImageGenerator = class {
  constructor(fetcher = (...args) => fetch(...args)) {
    this.fetcher = fetcher;
  }
  async request(url, options = {}) {
    const response = await this.fetcher(url, { ...options, redirect: "manual" });
    requireNoBflRedirect(response);
    return response;
  }
  async verify(key) {
    const response = await this.request("https://api.bfl.ai/v1/credits", {
      headers: { "x-key": key }
    });
    requireAcceptedBflKey(response);
  }
  async submit({ prompt, images, resolution = DEFAULT_RESOLUTION }, key) {
    requireResolution(resolution);
    const encodedImages = [];
    for (const image of Object.values(images))
      encodedImages.push(encodeBase64(await image.asset.readBytes()));
    const response = await this.request("https://api.bfl.ai/v1/flux-3-image", {
      method: "POST",
      headers: { "x-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        prompt,
        images: encodedImages,
        resolution,
        aspect_ratio: "auto",
        grounding: false
      })
    });
    if (!response.ok)
      return {
        status: "Rejected",
        message: `BFL returned HTTP ${response.status}. Check the connection, credits or request.`
      };
    const result = await response.json();
    return {
      bfl_id: result.id,
      polling_url: requirePollingUrl(result.polling_url),
      status: "Pending",
      cost: result.cost ?? null
    };
  }
  async poll(url, key, timeout = 15e3) {
    const response = await this.request(requirePollingUrl(url), {
      headers: { "x-key": key },
      signal: AbortSignal.timeout(timeout)
    });
    requireSuccessfulPoll(response);
    return response.json();
  }
  async recoverUrl(url, key) {
    const result = await this.poll(url, key, 1e4);
    if (result.status !== "Ready" || !result.result?.sample) return null;
    const sample = new URL(result.result.sample);
    return sample.protocol === "https:" && !sample.username && !sample.password ? sample.href : null;
  }
  async download(value) {
    const url = requireResultUrl(value);
    const response = await this.request(url.href, {
      signal: AbortSignal.timeout(2e4)
    });
    const mime = response.headers.get("content-type")?.split(";")[0];
    requireResultResponse(response, mime);
    const declaredSize = response.headers.get("content-length");
    if (declaredSize !== null) requireResultSize(Number(declaredSize));
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const { done, value: value2 } = await reader.read();
        if (done) break;
        size += value2.byteLength;
        requireResultSize(size);
        chunks.push(value2);
      }
    } catch (error) {
      await reader.cancel().catch(() => {
      });
      throw error;
    } finally {
      reader.releaseLock();
    }
    const data = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      data.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { mime, data };
  }
};

// worker/adapters/outbound/attachment-guards.js
var MAX_BYTES = 9 * 1024 * 1024;
var downloadFailed = () => new AttachmentError(
  "ATTACHMENT_DOWNLOAD_FAILED",
  "Could not download the attached photo from ChatGPT. Retry file access for the same attachment; keep the existing draft.",
  { retryable: true }
);
function requireAttachmentUrl(file) {
  if (!file || typeof file.file_id !== "string" || !file.file_id.trim() || typeof file.download_url !== "string" || file.download_url.length > 16384)
    throw new AttachmentError(
      "ATTACHMENT_FILE_INPUT_REQUIRED",
      "ChatGPT did not supply a usable native file input. Refresh the plugin tools and select the existing attachment; a path or file ID alone cannot attach it.",
      { stage: "file_binding" }
    );
  let url;
  try {
    url = new URL(file.download_url);
  } catch {
    throw new AttachmentError(
      "ATTACHMENT_URL_INVALID",
      "Invalid chat image download URL",
      { stage: "file_binding" }
    );
  }
  const trustedHost = url.hostname === "oaiusercontent.com" || url.hostname.endsWith(".oaiusercontent.com") || url.hostname === "files.openai.com" || url.hostname.endsWith(".blob.core.windows.net");
  const rejection = url.protocol !== "https:" ? "non_https_url" : !trustedHost ? "untrusted_host" : url.username || url.password ? "embedded_credentials" : url.port ? "nonstandard_port" : url.hash ? "url_fragment" : null;
  requireSupportedAttachmentUrl(url, rejection);
  return url.href;
}
function requireSupportedAttachmentUrl(url, rejection) {
  if (!rejection) return;
  const host = ["https:", "http:"].includes(url.protocol) && /^[a-z0-9.:[\]-]{1,253}$/i.test(url.hostname) ? url.hostname : null;
  throw new AttachmentError(
    "ATTACHMENT_URL_UNSUPPORTED",
    `Studio rejected the attachment URL: ${rejection}${host ? ` (host: ${host})` : ""}. Use the native ChatGPT file input for the existing attachment. Report this diagnostic; uploading the same photo again will not fix the URL binding.`,
    { stage: "file_binding", urlHost: host, urlRejection: rejection }
  );
}
async function requireAttachmentResponse(response) {
  if (!response.ok) {
    await response.body?.cancel();
    const redirect = response.status >= 300 && response.status < 400;
    throw new AttachmentError(
      "ATTACHMENT_HTTP_ERROR",
      redirect ? `ChatGPT file access returned a redirect (HTTP ${response.status}). Studio did not follow it; report this error instead of requesting another upload.` : `ChatGPT file access returned HTTP ${response.status}. ${response.status === 429 ? "Wait before retrying file access." : "Refresh file access for the same attachment before requesting another upload."}`,
      { httpStatus: response.status, retryable: !redirect }
    );
  }
  const length = Number(response.headers.get("content-length"));
  if (length > MAX_BYTES) {
    await response.body?.cancel();
    requireAttachmentSize(length);
  }
}
function requireAttachmentBody(body) {
  if (!body) throw downloadFailed();
  return body;
}
function requireAttachmentSize(size) {
  if (size > MAX_BYTES)
    throw new AttachmentError(
      "ATTACHMENT_TOO_LARGE",
      "Image exceeds the 9 MiB upload limit. Resize the photo and attach it again."
    );
}
function requireAttachmentMime(data) {
  const png = [137, 80, 78, 71, 13, 10, 26, 10];
  const mime = png.every((byte, i) => data[i] === byte) ? "image/png" : data[0] === 255 && data[1] === 216 && data[2] === 255 ? "image/jpeg" : null;
  if (!mime)
    throw new AttachmentError(
      "ATTACHMENT_FORMAT_UNSUPPORTED",
      "The attachment must be a JPEG or PNG photo. Convert the image and attach it again.",
      { stage: "image_validation" }
    );
  return mime;
}
function attachmentDownloadError(error, signal) {
  return signal.aborted || error instanceof TypeError ? downloadFailed() : error;
}

// worker/adapters/outbound/chat-image-source.js
var ChatImageSource = class {
  constructor(fetcher = (...args) => fetch(...args)) {
    this.fetcher = fetcher;
  }
  async download(file) {
    const url = requireAttachmentUrl(file);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2e4);
    let reader;
    try {
      const response = await this.fetcher(url, {
        redirect: "manual",
        signal: controller.signal
      });
      await requireAttachmentResponse(response);
      reader = requireAttachmentBody(response.body).getReader();
      const chunks = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        requireAttachmentSize(size);
        chunks.push(value);
      }
      const data = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        data.set(chunk, offset);
        offset += chunk.byteLength;
      }
      const mime = requireAttachmentMime(data);
      return { mime, data };
    } catch (error) {
      throw attachmentDownloadError(error, controller.signal);
    } finally {
      clearTimeout(timer);
      if (reader) {
        try {
          await reader.cancel();
        } catch {
        }
      }
    }
  }
};

// worker/adapters/outbound/polling-clock.js
var PollingClock = class {
  now() {
    return Date.now();
  }
  sleep(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }
};

// worker/core.js
function createApplication(environment, overrides = {}) {
  const generator = overrides.generator || new BflImageGenerator();
  const serviceFor = (userId) => {
    const storage = storageAdapters(environment.BUCKET, userId);
    return new CompositionService({
      compositions: storage.compositions,
      generations: storage.generations,
      images: storage.images,
      results: storage.results,
      credentials: new EncryptedCredentialVault(storage.storage, {
        userId,
        encryptionKey: environment.CREDENTIAL_ENCRYPTION_KEY
      }),
      generator,
      pollingClock: overrides.pollingClock || new PollingClock(),
      chatImages: overrides.chatImages || new ChatImageSource(),
      ids: overrides.ids || (() => crypto.randomUUID()),
      now: overrides.now || (() => (/* @__PURE__ */ new Date()).toISOString())
    });
  };
  return createHttpHandler({ serviceFor, html: studio_default, resultHtml: result_default, galleryHtml: generations_default });
}
var core_default = {
  fetch(request, environment) {
    return createApplication(environment)(request);
  }
};
export {
  createApplication,
  core_default as default
};
