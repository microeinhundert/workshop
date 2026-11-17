/*!
MIT License

Copyright (c) 2026 Aaron Decker

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/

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

@layer components {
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

  @media (max-width: 480px) {
    dialog {
      padding: 24px;
    }
    dialog .actions {
      flex-direction: column-reverse;
      align-items: stretch;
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

@layer components {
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

  @media (max-width: 480px) {
    dialog {
      padding: 24px;
    }
    dialog .actions {
      flex-direction: column-reverse;
      align-items: stretch;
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
    width: min(100%, calc(75vh * var(--image-aspect)), var(--image-width));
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
      width: min(100%, calc(65vh * var(--image-aspect)), var(--image-width));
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
              src="__PREVIEW_SRC__"
              srcset="__PREVIEW_SRCSET__"
              sizes="__PREVIEW_SIZES__"
              width="__IMAGE_WIDTH__"
              height="__IMAGE_HEIGHT__"
              style="--image-aspect: __IMAGE_RATIO__; --image-width: __IMAGE_WIDTH__px"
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
var generations_default = '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <meta\n      name="viewport"\n      content="width=device-width,initial-scale=1,viewport-fit=cover"\n    />\n    <title>Your generations \xB7 FLUX Person Compose Studio</title>\n    <style>\n      @layer base, components, page;\n@layer base {\n  :root {\n    color-scheme: light;\n    --canvas: #f8f9f6;\n    --surface: #fff;\n    --ink: #202723;\n    --muted: #69716b;\n    --line: #e1e5de;\n    --soft: #eef1eb;\n    --sage: #6f8069;\n    --danger: #a54136;\n    --rail: 224px;\n  }\n  * {\n    box-sizing: border-box;\n  }\n  body {\n    margin: 0;\n    background: var(--canvas);\n    color: var(--ink);\n    font:\n      14px/1.6 -apple-system,\n      BlinkMacSystemFont,\n      \'Segoe UI\',\n      sans-serif;\n    -webkit-font-smoothing: antialiased;\n  }\n  a {\n    color: inherit;\n    text-underline-offset: 4px;\n  }\n  button,\n  input {\n    font: inherit;\n  }\n  button,\n  a,\n  input,\n  summary {\n    -webkit-tap-highlight-color: transparent;\n  }\n  button {\n    cursor: pointer;\n  }\n  button:disabled {\n    opacity: 0.55;\n    cursor: wait;\n  }\n  a:focus-visible,\n  button:focus-visible,\n  input:focus-visible,\n  summary:focus-visible {\n    outline: 2px solid var(--sage);\n    outline-offset: 4px;\n  }\n  p,\n  h1,\n  h2,\n  h3,\n  figure {\n    margin: 0;\n  }\n  h1 {\n    font-size: clamp(32px, 3.3vw, 48px);\n    line-height: 1.12;\n    letter-spacing: -0.055em;\n    font-weight: 500;\n  }\n  h2 {\n    font-size: 24px;\n    line-height: 1.25;\n    letter-spacing: -0.035em;\n    font-weight: 500;\n  }\n  h3 {\n    font-size: 14px;\n    font-weight: 600;\n  }\n  svg {\n    width: 18px;\n    height: 18px;\n    flex-shrink: 0;\n  }\n  [hidden] {\n    display: none !important;\n  }\n  ::selection {\n    background: #dce7d5;\n  }\n  @media (prefers-reduced-motion: reduce) {\n    *,\n    *::before,\n    *::after {\n      animation: none !important;\n      transition: none !important;\n      scroll-behavior: auto !important;\n    }\n  }\n}\n@layer components {\n  .sidebar {\n    width: var(--rail);\n    position: fixed;\n    inset: 0 auto 0 0;\n    display: flex;\n    flex-direction: column;\n    padding: 39px 22px 24px;\n    border-right: 1px solid var(--line);\n    background: var(--canvas);\n    z-index: 5;\n  }\n  .brand {\n    display: flex;\n    flex-direction: column;\n    text-decoration: none;\n    margin: 0 16px;\n    align-self: flex-start;\n  }\n  .brand-word {\n    font-size: 32px;\n    letter-spacing: -0.075em;\n    font-weight: 800;\n    line-height: 1.15;\n  }\n  .brand-dot {\n    font-size: 19px;\n    display: inline-block;\n    margin-left: 7px;\n    font-weight: 400;\n    vertical-align: top;\n    padding-top: 3px;\n  }\n  .brand-caption {\n    font-size: 10px;\n    letter-spacing: 0.035em;\n    margin-top: 6px;\n    color: var(--muted);\n  }\n  .sidebar nav {\n    display: flex;\n    flex-direction: column;\n    gap: 6px;\n    margin-top: 54px;\n  }\n  .nav-link {\n    padding: 11px 14px;\n    min-height: 44px;\n    border-radius: 7px;\n    display: flex;\n    gap: 12px;\n    align-items: center;\n    color: var(--muted);\n    text-decoration: none;\n    font-size: 14px;\n    transition:\n      background 0.15s,\n      color 0.15s;\n  }\n  .nav-link:hover {\n    background: var(--soft);\n    color: var(--ink);\n  }\n  .nav-link[aria-current] {\n    background: var(--ink);\n    color: #fff;\n  }\n  .sidebar-footer {\n    margin-top: auto;\n    padding: 20px 14px 0;\n    border-top: 1px solid var(--line);\n    display: flex;\n    align-items: center;\n    gap: 9px;\n    color: var(--muted);\n    font-size: 11px;\n  }\n  .privacy-dot {\n    display: inline-block;\n    width: 5px;\n    height: 5px;\n    border-radius: 50%;\n    background: var(--sage);\n    flex-shrink: 0;\n  }\n  .skip-link {\n    position: fixed;\n    z-index: 10;\n    left: 16px;\n    top: -70px;\n    padding: 10px 16px;\n    background: var(--ink);\n    color: white;\n    border-radius: 6px;\n  }\n  .skip-link:focus {\n    top: 12px;\n  }\n  .workspace {\n    margin-left: var(--rail);\n    min-height: 100svh;\n  }\n  .page {\n    max-width: 1456px;\n    padding: 34px clamp(28px, 4.2vw, 68px) max(30px, env(safe-area-inset-bottom));\n    margin: 0 auto;\n  }\n  .page-topline {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    gap: 20px;\n    color: var(--muted);\n    font-size: 11px;\n    margin-bottom: 53px;\n  }\n  .page-topline a {\n    text-decoration: none;\n    min-height: 32px;\n    display: inline-flex;\n    align-items: center;\n    gap: 8px;\n  }\n  .private-label {\n    display: inline-flex;\n    align-items: center;\n    gap: 8px;\n  }\n  .page-heading {\n    display: flex;\n    align-items: flex-end;\n    justify-content: space-between;\n    gap: 28px;\n    margin-bottom: 45px;\n  }\n  .eyebrow,\n  .section-label {\n    font-size: 10px;\n    letter-spacing: 0.14em;\n    font-weight: 600;\n    color: var(--muted);\n  }\n  .eyebrow {\n    margin-bottom: 17px;\n  }\n  .heading-dot {\n    color: var(--sage);\n  }\n  .intro {\n    margin-top: 15px;\n    color: var(--muted);\n    font-size: 14px;\n  }\n  .button {\n    min-height: 44px;\n    padding: 12px 19px;\n    border-radius: 7px;\n    border: 1px solid transparent;\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    gap: 13px;\n    font-size: 12px;\n    line-height: 1.5;\n    font-weight: 500;\n    text-decoration: none;\n    white-space: nowrap;\n    transition:\n      background 0.15s,\n      border-color 0.15s;\n  }\n  .button-primary {\n    background: var(--ink);\n    color: #fff;\n  }\n  .button-primary:hover {\n    background: #38443b;\n  }\n  .button-secondary {\n    background: var(--surface);\n    color: var(--ink);\n    border-color: var(--line);\n  }\n  .button-secondary:hover {\n    background: var(--soft);\n    border-color: #cbd2c6;\n  }\n  .button-danger {\n    background: var(--danger);\n    color: #fff;\n  }\n  .button-danger:hover {\n    background: #87362c;\n  }\n  .text-button {\n    border: 0;\n    background: transparent;\n    font-size: 12px;\n    padding: 10px 0;\n    min-height: 44px;\n    text-decoration: underline;\n    text-underline-offset: 4px;\n    color: var(--muted);\n  }\n  .page-footer {\n    margin-top: 58px;\n    padding-top: 20px;\n    border-top: 1px solid var(--line);\n    display: flex;\n    justify-content: space-between;\n    gap: 16px;\n    color: var(--muted);\n    font-size: 10px;\n  }\n  .page-footer a {\n    text-decoration: none;\n  }\n  .state-pill {\n    display: inline-flex;\n    align-items: center;\n    gap: 6px;\n    border: 1px solid var(--line);\n    border-radius: 20px;\n    padding: 4px 9px;\n    font-size: 10px;\n    color: var(--muted);\n    white-space: nowrap;\n  }\n  .state-pill[data-state=\'ready\'] {\n    color: #4a6543;\n    background: #f0f5ec;\n    border-color: #dce6d5;\n  }\n  .state-pill[data-state=\'ready\']::before {\n    content: \'\';\n    width: 4px;\n    height: 4px;\n    border-radius: 50%;\n    background: #648258;\n  }\n  .state-pill[data-state=\'error\'] {\n    color: var(--danger);\n    background: #fff5f2;\n    border-color: #ecd6d1;\n  }\n  @media (min-width: 1700px) {\n    .page {\n      padding-top: 42px;\n    }\n  }\n  @media (max-width: 1100px) {\n    :root {\n      --rail: 195px;\n    }\n    .sidebar {\n      padding-inline: 14px;\n    }\n    .page-heading {\n      gap: 20px;\n    }\n  }\n  @media (max-width: 760px) {\n    .sidebar {\n      position: static;\n      width: 100%;\n      border-right: 0;\n      border-bottom: 1px solid var(--line);\n      padding: 19px 22px 15px;\n      gap: 19px;\n    }\n    .brand {\n      margin: 0;\n    }\n    .brand-word {\n      font-size: 26px;\n    }\n    .brand-caption {\n      margin-top: 3px;\n      font-size: 9px;\n    }\n    .sidebar nav {\n      margin: 0;\n      flex-direction: row;\n      gap: 6px;\n    }\n    .nav-link {\n      font-size: 12px;\n      gap: 8px;\n      padding: 9px 13px;\n    }\n    .nav-link svg {\n      width: 15px;\n      height: 15px;\n    }\n    .sidebar-footer {\n      display: none;\n    }\n    .workspace {\n      margin-left: 0;\n      min-height: calc(100svh - 147px);\n    }\n    .page {\n      padding: 24px 22px max(24px, env(safe-area-inset-bottom));\n    }\n    .page-topline {\n      margin-bottom: 35px;\n      font-size: 10px;\n      gap: 12px;\n    }\n    .private-label {\n      font-size: 9px;\n      gap: 6px;\n    }\n    .page-heading {\n      align-items: flex-start;\n      flex-direction: column;\n      gap: 23px;\n      margin-bottom: 32px;\n    }\n    .eyebrow {\n      font-size: 9px;\n      margin-bottom: 13px;\n    }\n    .intro {\n      font-size: 13px;\n      line-height: 1.6;\n      margin-top: 12px;\n    }\n    .page-footer {\n      margin-top: 38px;\n      font-size: 9px;\n    }\n  }\n}\n\n@layer components {\n  dialog {\n    width: min(460px, calc(100% - 32px));\n    padding: 32px;\n    border: 1px solid var(--line);\n    border-radius: 13px;\n    background: var(--surface);\n    color: var(--ink);\n    box-shadow: 0 24px 80px #14201826;\n  }\n  dialog::backdrop {\n    background: #16231d55;\n    backdrop-filter: blur(4px);\n  }\n  .dialog-icon {\n    display: grid;\n    place-items: center;\n    width: 37px;\n    height: 37px;\n    border: 1px solid #eed7d1;\n    border-radius: 50%;\n    background: #fff6f3;\n    color: var(--danger);\n    margin-bottom: 26px;\n    font-size: 22px;\n  }\n  dialog .eyebrow {\n    font-size: 9px;\n    margin-bottom: 10px;\n  }\n  dialog h2 {\n    font-size: 25px;\n    margin-bottom: 15px;\n  }\n  dialog p:not(.eyebrow) {\n    color: var(--muted);\n    font-size: 12px;\n    line-height: 1.8;\n  }\n  dialog .actions {\n    border: 0;\n    padding: 0;\n    margin-top: 27px;\n    justify-content: flex-end;\n    gap: 9px;\n  }\n  #delete-error:not(:empty) {\n    margin-top: 12px;\n    color: var(--danger);\n  }\n\n  @media (max-width: 480px) {\n    dialog {\n      padding: 24px;\n    }\n    dialog .actions {\n      flex-direction: column-reverse;\n      align-items: stretch;\n    }\n  }\n}\n\n@layer page {\n  .group-count {\n    position: absolute;\n    bottom: 14px;\n    left: 14px;\n    padding: 5px 10px;\n    background: #202723df;\n    color: white;\n    border-radius: 20px;\n    font-size: 11px;\n  }\n  .group-progress {\n    color: var(--muted);\n    font-size: 11px;\n    margin-top: 8px;\n  }\n\n  .collection-toolbar {\n    border-top: 1px solid var(--line);\n    padding: 21px 0;\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    gap: 15px;\n  }\n  #notice {\n    font-size: 11px;\n    color: var(--muted);\n  }\n  #grid {\n    display: grid;\n    grid-template-columns: repeat(3, minmax(0, 1fr));\n    gap: 26px 22px;\n  }\n  #grid:empty[aria-busy=\'true\']::before {\n    content: \'\';\n    border-radius: 10px;\n    height: 300px;\n    grid-column: 1/-1;\n    background: linear-gradient(110deg, #edf0e9 25%, #f4f6f0 40%, #edf0e9 55%);\n    background-size: 200% 100%;\n    animation: loading-shimmer 2s ease-in-out infinite;\n  }\n  @keyframes loading-shimmer {\n    to {\n      background-position: -200% 0;\n    }\n  }\n  article {\n    min-width: 0;\n    overflow: hidden;\n    background: var(--surface);\n    border: 1px solid var(--line);\n    border-radius: 10px;\n    transition:\n      box-shadow 0.2s,\n      border-color 0.2s;\n  }\n  article:hover {\n    border-color: #ccd3c6;\n    box-shadow: 0 5px 22px #20272307;\n  }\n  article .preview {\n    position: relative;\n    display: grid;\n    place-items: center;\n    aspect-ratio: 4/5;\n    overflow: hidden;\n    background: #e9ede5;\n    text-decoration: none;\n    color: var(--muted);\n  }\n  article .preview img {\n    width: 100%;\n    height: 100%;\n    object-fit: cover;\n    transition: transform 0.35s;\n  }\n  article:hover .preview img {\n    transform: scale(1.025);\n  }\n  .preview-fallback {\n    text-align: center;\n    padding: 20px;\n    font-size: 12px;\n  }\n  .preview-fallback::before {\n    content: \'\u2733\';\n    display: block;\n    font-size: 30px;\n    margin-bottom: 10px;\n    color: #8e9c84;\n  }\n  .body {\n    padding: 17px 18px 12px;\n  }\n  .card-heading {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    gap: 10px;\n    margin-bottom: 5px;\n  }\n  article h2 {\n    font-size: 14px;\n    font-weight: 500;\n    letter-spacing: -0.02em;\n  }\n  time {\n    color: var(--muted);\n    font-size: 10px;\n  }\n  .prompt {\n    color: var(--muted);\n    font-size: 12px;\n    margin: 13px 0 16px;\n    line-height: 1.65;\n    display: -webkit-box;\n    -webkit-line-clamp: 2;\n    -webkit-box-orient: vertical;\n    overflow: hidden;\n    overflow-wrap: anywhere;\n    min-height: 40px;\n  }\n  .actions {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    gap: 12px;\n    border-top: 1px solid var(--line);\n    padding-top: 6px;\n  }\n  .view {\n    display: inline-flex;\n    align-items: center;\n    justify-content: space-between;\n    gap: 16px;\n    min-height: 44px;\n    color: var(--ink);\n    font-size: 11px;\n    text-decoration: none;\n    font-weight: 500;\n  }\n  .view::after {\n    content: \'\u2197\';\n    color: var(--muted);\n  }\n  .delete {\n    padding: 8px;\n    margin-right: -8px;\n    border: 0;\n    background: transparent;\n    color: #7e857d;\n    min-width: 44px;\n    min-height: 44px;\n    border-radius: 5px;\n    display: grid;\n    place-items: center;\n  }\n  .delete svg {\n    width: 15px;\n    height: 15px;\n  }\n  .delete:hover {\n    color: var(--danger);\n    background: #fcf0ed;\n  }\n  .empty-state {\n    text-align: center;\n    padding: 75px 24px 90px;\n    border: 1px dashed #d5ddce;\n    border-radius: 12px;\n    background: #fbfcf9;\n  }\n  .empty-symbol {\n    display: block;\n    font-size: 52px;\n    line-height: 1;\n    color: #8b9a80;\n    margin-bottom: 25px;\n  }\n  .empty-state h2 {\n    font-size: 25px;\n    margin-bottom: 14px;\n  }\n  .empty-state p {\n    max-width: 350px;\n    margin: 0 auto;\n    color: var(--muted);\n    font-size: 13px;\n  }\n  .empty-note {\n    display: block;\n    margin-top: 29px;\n    font-size: 10px;\n    color: var(--muted);\n    letter-spacing: 0.03em;\n  }\n  .pagination {\n    display: flex;\n    justify-content: center;\n    gap: 12px;\n    margin-top: 28px;\n  }\n  .pagination:has(button:not([hidden])) {\n    margin-top: 35px;\n  }\n  @media (min-width: 1600px) {\n    #grid {\n      grid-template-columns: repeat(4, minmax(0, 1fr));\n    }\n  }\n  @media (max-width: 1200px) {\n    #grid {\n      grid-template-columns: repeat(2, minmax(0, 1fr));\n    }\n  }\n  @media (max-width: 760px) {\n    #grid {\n      gap: 18px 14px;\n    }\n    article .preview {\n      aspect-ratio: 4/5;\n    }\n    .body {\n      padding: 13px 13px 7px;\n    }\n    .collection-toolbar {\n      padding: 18px 0;\n    }\n  }\n  @media (max-width: 480px) {\n    #grid {\n      grid-template-columns: minmax(0, 1fr);\n      gap: 24px;\n    }\n    article .preview {\n      aspect-ratio: 1;\n    }\n    .card-heading {\n      margin-bottom: 4px;\n    }\n    .body {\n      padding: 17px 18px 9px;\n    }\n    .collection-toolbar .section-label {\n      font-size: 9px;\n    }\n    #notice {\n      font-size: 10px;\n    }\n  }\n}\n\n    </style>\n  </head>\n  <body>\n    <a class="skip-link" href="#main">Skip to content</a>\n<aside class="sidebar" aria-label="Studio navigation">\n  <a class="brand" href="/generations" aria-label="FLUX Person Compose Studio home">\n    <span class="brand-word"\n      >FLUX<span class="brand-dot" aria-hidden="true">\u2197</span></span\n    >\n    <span class="brand-caption">Person Compose Studio</span>\n  </a>\n  <nav aria-label="Studio">\n    <a class="nav-link" href="/generations" aria-current="page">\n      <svg\n        viewBox="0 0 24 24"\n        fill="none"\n        stroke="currentColor"\n        stroke-width="1.5"\n        aria-hidden="true"\n      >\n        <rect x="3.5" y="3.5" width="6" height="6" rx="1.5" />\n        <rect x="14.5" y="3.5" width="6" height="6" rx="1.5" />\n        <rect x="3.5" y="14.5" width="6" height="6" rx="1.5" />\n        <rect x="14.5" y="14.5" width="6" height="6" rx="1.5" />\n      </svg>\n      Generations\n    </a>\n    <a class="nav-link" href="/connect" >\n      <svg\n        viewBox="0 0 24 24"\n        fill="none"\n        stroke="currentColor"\n        stroke-width="1.5"\n        aria-hidden="true"\n      >\n        <path d="M3 7h7m4 0h7M3 17h11m4 0h3" />\n        <circle cx="12" cy="7" r="2.5" />\n        <circle cx="16" cy="17" r="2.5" />\n      </svg>\n      Connection\n    </a>\n  </nav>\n  <div class="sidebar-footer">\n    <span class="privacy-dot" aria-hidden="true"></span> Private workspace\n  </div>\n</aside>\n\n    <main id="main" class="workspace">\n      <div class="page">\n        <div class="page-topline">\n          <span>Studio / Library</span\n          ><span class="private-label"\n            ><span class="privacy-dot" aria-hidden="true"></span> Only visible to\n            you</span\n          >\n        </div>\n        <header class="page-heading">\n          <div>\n            <p class="eyebrow">THE COLLECTION</p>\n            <h1>Your generations<span class="heading-dot">.</span></h1>\n            <p class="intro">Compositions, versions, and the ideas behind them.</p>\n          </div>\n          <a\n            class="button button-primary"\n            href="https://chatgpt.com/plugins/plugin_asdk_app_sites_b692168177b881918f6176d47a06e9e5"\n            target="_blank"\n            rel="noopener"\n            >Open in ChatGPT <span aria-hidden="true">\u2197</span></a\n          >\n        </header>\n        <div class="collection-toolbar">\n          <span class="section-label">ALL GENERATIONS</span>\n          <p id="notice" role="status" aria-live="polite">Loading your collection\u2026</p>\n        </div>\n        <div id="grid" aria-label="Saved generations" aria-busy="true"></div>\n        <section id="empty-state" class="empty-state" hidden>\n          <span class="empty-symbol" aria-hidden="true">\u2733</span>\n          <h2>Your collection starts here.</h2>\n          <p>\n            Your saved compositions will appear here. Start with a scene and a person in\n            your ChatGPT conversation.\n          </p>\n          <span class="empty-note">Create in chat. Collect here.</span>\n        </section>\n        <div class="pagination">\n          <button id="more" class="button button-secondary" hidden>\n            Load more generations <span aria-hidden="true">\u2193</span></button\n          ><button id="retry" class="button button-secondary" hidden>\n            Try loading again\n          </button>\n        </div>\n        <noscript\n          >Enable JavaScript to browse and manage your saved generations.</noscript\n        >\n        <footer class="page-footer">\n          <span>FLUX Person Compose Studio</span><span>Made with BFL FLUX 3 Image</span>\n        </footer>\n      </div>\n    </main>\n    <dialog\n  id="delete-dialog"\n  aria-labelledby="delete-title"\n  aria-describedby="delete-description"\n>\n  <span class="dialog-icon" aria-hidden="true">\u2212</span>\n  <p class="eyebrow">MANAGE GENERATION</p>\n  <h2 id="delete-title">Delete this generation?</h2>\n  <p id="delete-description">\n    This permanently removes its saved image and history entry. Drafts and reference\n    photos stay. This does not cancel a BFL job or refund its charge.\n  </p>\n  <p id="delete-error" role="alert"></p>\n  <div class="actions">\n    <button id="cancel" class="button button-secondary">Keep generation</button\n    ><button id="confirm" class="button button-danger">Delete generation</button>\n  </div>\n</dialog>\n\n    <script nonce="__NONCE__">\n      (() => {\n  // worker/ui/api.js\n  var StudioRequestError = class extends Error {\n    constructor(message, options) {\n      super(message, options);\n      this.name = "StudioRequestError";\n    }\n  };\n  function requireSuccessfulResponse(response, body, fallback) {\n    if (!response.ok)\n      throw new StudioRequestError(\n        typeof body?.error === "string" ? body.error : fallback\n      );\n    return body;\n  }\n  async function postJSON(path, body, fallback = "The request failed. Please try again.") {\n    let response;\n    try {\n      response = await fetch(path, {\n        method: "POST",\n        headers: { "content-type": "application/json" },\n        body: JSON.stringify(body)\n      });\n    } catch (cause) {\n      throw new StudioRequestError(\n        "Could not reach Studio. Check your connection and try again.",\n        { cause }\n      );\n    }\n    let data;\n    try {\n      data = await response.json();\n    } catch (cause) {\n      throw new StudioRequestError(\n        "Studio returned an unreadable response. Please try again.",\n        { cause }\n      );\n    }\n    return requireSuccessfulResponse(response, data, fallback);\n  }\n  function callTool(name, args = {}) {\n    return postJSON("/api/tool", { name, arguments: args });\n  }\n\n  // worker/ui/delete-dialog.js\n  function createDeleteDialog(onDeleted) {\n    const dialog = document.getElementById("delete-dialog");\n    const confirm = document.getElementById("confirm");\n    const cancel = document.getElementById("cancel");\n    const error = document.getElementById("delete-error");\n    let selected;\n    cancel.addEventListener("click", () => dialog.close());\n    dialog.addEventListener("cancel", (event) => {\n      if (confirm.disabled) event.preventDefault();\n    });\n    confirm.addEventListener("click", async () => {\n      if (!selected || confirm.disabled) return;\n      confirm.disabled = cancel.disabled = true;\n      error.textContent = "";\n      try {\n        await callTool(\n          selected.kind === "bulk" ? "compose_delete_bulk" : "compose_delete_generation",\n          {\n            draft_id: selected.draft_id,\n            request_id: selected.request_id\n          }\n        );\n        dialog.close();\n        await onDeleted(selected);\n        selected = null;\n      } catch (failure) {\n        error.textContent = failure.message;\n      } finally {\n        confirm.disabled = cancel.disabled = false;\n      }\n    });\n    return (item) => {\n      selected = item;\n      const group = item.kind === "bulk";\n      document.getElementById("delete-title").textContent = group ? `Delete this ${item.count}-image group?` : "Delete this generation?";\n      document.getElementById("delete-description").textContent = group ? "This permanently removes every saved image in this group and prevents queued items from being submitted. Drafts and references stay. Running BFL jobs are not cancelled or refunded." : "This permanently removes its saved image and history entry. Drafts and reference photos stay. This does not cancel a BFL job or refund its charge.";\n      confirm.textContent = group ? "Delete group" : "Delete generation";\n      cancel.textContent = group ? "Keep group" : "Keep generation";\n      error.textContent = "";\n      dialog.showModal();\n      cancel.focus();\n    };\n  }\n\n  // worker/shared/snapshot.js\n  function immutableSnapshot(value) {\n    return freeze(structuredClone(value));\n  }\n  function freeze(value) {\n    if (value && typeof value === "object") {\n      for (const child of Object.values(value)) freeze(child);\n      Object.freeze(value);\n    }\n    return value;\n  }\n\n  // worker/ui/gallery-state.js\n  function generationKey(item) {\n    return `${item.draft_id}/${item.request_id}`;\n  }\n  var GalleryState = class _GalleryState {\n    #items;\n    constructor(items = [], cursor = null) {\n      this.#items = immutableSnapshot(items);\n      this.cursor = cursor;\n      Object.freeze(this);\n    }\n    get size() {\n      return this.#items.length;\n    }\n    get entries() {\n      return [...this.#items].sort(\n        (a, b) => (b.created || "").localeCompare(a.created || "")\n      );\n    }\n    append(page) {\n      const items = new Map(this.#items.map((item) => [generationKey(item), item]));\n      for (const item of page.generations) items.set(generationKey(item), item);\n      return new _GalleryState([...items.values()], page.next_cursor);\n    }\n    remove(item) {\n      const key = generationKey(item);\n      return new _GalleryState(\n        this.#items.filter((item2) => generationKey(item2) !== key),\n        this.cursor\n      );\n    }\n    get notice() {\n      return this.size ? `${this.size} generation${this.size === 1 ? "" : "s"} shown${this.cursor ? " \\xB7 more available" : ""}` : this.cursor ? "No generations on this page. Load more to continue." : "No saved generations yet.";\n    }\n  };\n\n  // worker/shared/preview-images.js\n  var PREVIEW_WIDTHS = Object.freeze([\n    320,\n    384,\n    480,\n    640,\n    768,\n    800,\n    960,\n    1120,\n    1280,\n    1536,\n    1600,\n    1792,\n    1920,\n    2048\n  ]);\n  var GALLERY_PREVIEW_WIDTHS = Object.freeze(\n    PREVIEW_WIDTHS.filter((width) => width <= 1280)\n  );\n  function previewImageUrl(base, width, view = "detail") {\n    return `${base.split("?")[0]}?view=${view}&width=${width}`;\n  }\n  function previewSourceSet(base, view = "detail") {\n    const widths = view === "gallery" ? GALLERY_PREVIEW_WIDTHS : PREVIEW_WIDTHS;\n    return widths.map((width) => `${previewImageUrl(base, width, view)} ${width}w`).join(", ");\n  }\n  var GALLERY_PREVIEW_SIZES = "auto, (max-width: 480px) calc(100vw - 46px), (max-width: 760px) calc(50vw - 29px), (max-width: 1200px) calc(50vw - 160px), (min-width: 1600px) 310px, calc(33vw - 120px)";\n\n  // worker/ui/gallery-view.js\n  function element(tag, className, text) {\n    const node = document.createElement(tag);\n    if (className) node.className = className;\n    if (text) node.textContent = text;\n    return node;\n  }\n  function renderGalleryCards(grid2, items, onDelete) {\n    grid2.replaceChildren();\n    for (const item of items) {\n      const card = element("article");\n      const preview = element(item.view_url ? "a" : "div", "preview");\n      if (item.view_url) {\n        preview.href = item.view_url;\n        preview.setAttribute("aria-label", "View composition");\n        if (item.image_url) {\n          const image = element("img");\n          image.alt = "Generated person composition";\n          image.loading = "lazy";\n          image.decoding = "async";\n          image.sizes = GALLERY_PREVIEW_SIZES;\n          image.srcset = previewSourceSet(item.image_url, "gallery");\n          image.src = item.image_url;\n          image.addEventListener(\n            "error",\n            () => preview.replaceChildren(\n              element("span", "preview-fallback", "Preview unavailable")\n            )\n          );\n          preview.append(image);\n        } else preview.append(element("span", "preview-fallback", item.status));\n        if (item.kind === "bulk")\n          preview.append(element("span", "group-count", `${item.count} images`));\n      } else preview.append(element("span", "preview-fallback", item.status));\n      const body = element("div", "body");\n      const heading = element("div", "card-heading");\n      const state = element("span", "state-pill", item.status);\n      state.dataset.state = item.status === "Ready" ? "ready" : ["Pending", "Reasoning", "Generating", "Submitting"].includes(item.status) ? "pending" : "error";\n      heading.append(\n        element(\n          "h2",\n          "",\n          item.kind === "bulk" ? "Generation group" : "Person composition"\n        ),\n        state\n      );\n      body.append(heading);\n      const time = element("time");\n      if (item.created) {\n        time.dateTime = item.created;\n        time.textContent = new Date(item.created).toLocaleDateString(void 0, {\n          day: "numeric",\n          month: "short",\n          year: "numeric"\n        });\n      }\n      body.append(time);\n      if (item.kind === "bulk")\n        body.append(\n          element("p", "group-progress", `${item.counts.ready} of ${item.count} ready`)\n        );\n      body.append(\n        element(\n          "p",\n          "prompt",\n          item.prompt ? item.prompt.slice(0, 180) : "No caption saved"\n        )\n      );\n      const actions = element("div", "actions");\n      if (item.view_url) {\n        const view = element(\n          "a",\n          "view",\n          item.kind === "bulk" ? "View group" : "View composition"\n        );\n        view.href = item.view_url;\n        actions.append(view);\n      }\n      const remove = element("button", "delete");\n      remove.setAttribute(\n        "aria-label",\n        `Delete ${item.kind === "bulk" ? "group" : "generation"}${time.textContent ? " from " + time.textContent : ""}`\n      );\n      remove.title = "Delete generation";\n      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");\n      icon.setAttribute("viewBox", "0 0 24 24");\n      icon.setAttribute("fill", "none");\n      icon.setAttribute("stroke", "currentColor");\n      icon.setAttribute("stroke-width", "1.5");\n      icon.setAttribute("aria-hidden", "true");\n      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");\n      path.setAttribute("d", "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7");\n      icon.append(path);\n      remove.append(icon);\n      remove.addEventListener("click", () => onDelete(item));\n      actions.append(remove);\n      body.append(actions);\n      card.append(preview, body);\n      grid2.append(card);\n    }\n  }\n\n  // worker/ui/generations.js\n  var grid = document.getElementById("grid");\n  var notice = document.getElementById("notice");\n  var more = document.getElementById("more");\n  var retry = document.getElementById("retry");\n  var emptyState = document.getElementById("empty-state");\n  var gallery = new GalleryState();\n  var busy = false;\n  var selectForDeletion = createDeleteDialog((item) => {\n    gallery = gallery.remove(item);\n    render();\n    notice.textContent = item.kind === "bulk" ? "Generation group deleted." : "Generation deleted.";\n    notice.tabIndex = -1;\n    notice.focus();\n  });\n  function render() {\n    renderGalleryCards(grid, gallery.entries, selectForDeletion);\n    notice.textContent = gallery.notice;\n    emptyState.hidden = gallery.size > 0 || !!gallery.cursor;\n    more.hidden = !gallery.cursor;\n  }\n  async function load() {\n    if (busy) return;\n    busy = true;\n    grid.setAttribute("aria-busy", "true");\n    more.disabled = true;\n    retry.hidden = true;\n    try {\n      const page = await callTool(\n        "compose_generations",\n        gallery.cursor ? { cursor: gallery.cursor } : {}\n      );\n      gallery = gallery.append(page);\n      render();\n    } catch (error) {\n      notice.textContent = error.message;\n      retry.hidden = false;\n    } finally {\n      busy = false;\n      grid.setAttribute("aria-busy", "false");\n      more.disabled = false;\n    }\n  }\n  more.addEventListener("click", load);\n  retry.addEventListener("click", load);\n  load();\n})();\n;\n    </script>\n  </body>\n</html>\n';

// worker/batch.html
var batch_default = '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <meta\n      name="viewport"\n      content="width=device-width,initial-scale=1,viewport-fit=cover"\n    />\n    <title>Generation group \xB7 FLUX Person Compose Studio</title>\n    <style>\n      @layer base, components, page;\n@layer base {\n  :root {\n    color-scheme: light;\n    --canvas: #f8f9f6;\n    --surface: #fff;\n    --ink: #202723;\n    --muted: #69716b;\n    --line: #e1e5de;\n    --soft: #eef1eb;\n    --sage: #6f8069;\n    --danger: #a54136;\n    --rail: 224px;\n  }\n  * {\n    box-sizing: border-box;\n  }\n  body {\n    margin: 0;\n    background: var(--canvas);\n    color: var(--ink);\n    font:\n      14px/1.6 -apple-system,\n      BlinkMacSystemFont,\n      \'Segoe UI\',\n      sans-serif;\n    -webkit-font-smoothing: antialiased;\n  }\n  a {\n    color: inherit;\n    text-underline-offset: 4px;\n  }\n  button,\n  input {\n    font: inherit;\n  }\n  button,\n  a,\n  input,\n  summary {\n    -webkit-tap-highlight-color: transparent;\n  }\n  button {\n    cursor: pointer;\n  }\n  button:disabled {\n    opacity: 0.55;\n    cursor: wait;\n  }\n  a:focus-visible,\n  button:focus-visible,\n  input:focus-visible,\n  summary:focus-visible {\n    outline: 2px solid var(--sage);\n    outline-offset: 4px;\n  }\n  p,\n  h1,\n  h2,\n  h3,\n  figure {\n    margin: 0;\n  }\n  h1 {\n    font-size: clamp(32px, 3.3vw, 48px);\n    line-height: 1.12;\n    letter-spacing: -0.055em;\n    font-weight: 500;\n  }\n  h2 {\n    font-size: 24px;\n    line-height: 1.25;\n    letter-spacing: -0.035em;\n    font-weight: 500;\n  }\n  h3 {\n    font-size: 14px;\n    font-weight: 600;\n  }\n  svg {\n    width: 18px;\n    height: 18px;\n    flex-shrink: 0;\n  }\n  [hidden] {\n    display: none !important;\n  }\n  ::selection {\n    background: #dce7d5;\n  }\n  @media (prefers-reduced-motion: reduce) {\n    *,\n    *::before,\n    *::after {\n      animation: none !important;\n      transition: none !important;\n      scroll-behavior: auto !important;\n    }\n  }\n}\n@layer components {\n  .sidebar {\n    width: var(--rail);\n    position: fixed;\n    inset: 0 auto 0 0;\n    display: flex;\n    flex-direction: column;\n    padding: 39px 22px 24px;\n    border-right: 1px solid var(--line);\n    background: var(--canvas);\n    z-index: 5;\n  }\n  .brand {\n    display: flex;\n    flex-direction: column;\n    text-decoration: none;\n    margin: 0 16px;\n    align-self: flex-start;\n  }\n  .brand-word {\n    font-size: 32px;\n    letter-spacing: -0.075em;\n    font-weight: 800;\n    line-height: 1.15;\n  }\n  .brand-dot {\n    font-size: 19px;\n    display: inline-block;\n    margin-left: 7px;\n    font-weight: 400;\n    vertical-align: top;\n    padding-top: 3px;\n  }\n  .brand-caption {\n    font-size: 10px;\n    letter-spacing: 0.035em;\n    margin-top: 6px;\n    color: var(--muted);\n  }\n  .sidebar nav {\n    display: flex;\n    flex-direction: column;\n    gap: 6px;\n    margin-top: 54px;\n  }\n  .nav-link {\n    padding: 11px 14px;\n    min-height: 44px;\n    border-radius: 7px;\n    display: flex;\n    gap: 12px;\n    align-items: center;\n    color: var(--muted);\n    text-decoration: none;\n    font-size: 14px;\n    transition:\n      background 0.15s,\n      color 0.15s;\n  }\n  .nav-link:hover {\n    background: var(--soft);\n    color: var(--ink);\n  }\n  .nav-link[aria-current] {\n    background: var(--ink);\n    color: #fff;\n  }\n  .sidebar-footer {\n    margin-top: auto;\n    padding: 20px 14px 0;\n    border-top: 1px solid var(--line);\n    display: flex;\n    align-items: center;\n    gap: 9px;\n    color: var(--muted);\n    font-size: 11px;\n  }\n  .privacy-dot {\n    display: inline-block;\n    width: 5px;\n    height: 5px;\n    border-radius: 50%;\n    background: var(--sage);\n    flex-shrink: 0;\n  }\n  .skip-link {\n    position: fixed;\n    z-index: 10;\n    left: 16px;\n    top: -70px;\n    padding: 10px 16px;\n    background: var(--ink);\n    color: white;\n    border-radius: 6px;\n  }\n  .skip-link:focus {\n    top: 12px;\n  }\n  .workspace {\n    margin-left: var(--rail);\n    min-height: 100svh;\n  }\n  .page {\n    max-width: 1456px;\n    padding: 34px clamp(28px, 4.2vw, 68px) max(30px, env(safe-area-inset-bottom));\n    margin: 0 auto;\n  }\n  .page-topline {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    gap: 20px;\n    color: var(--muted);\n    font-size: 11px;\n    margin-bottom: 53px;\n  }\n  .page-topline a {\n    text-decoration: none;\n    min-height: 32px;\n    display: inline-flex;\n    align-items: center;\n    gap: 8px;\n  }\n  .private-label {\n    display: inline-flex;\n    align-items: center;\n    gap: 8px;\n  }\n  .page-heading {\n    display: flex;\n    align-items: flex-end;\n    justify-content: space-between;\n    gap: 28px;\n    margin-bottom: 45px;\n  }\n  .eyebrow,\n  .section-label {\n    font-size: 10px;\n    letter-spacing: 0.14em;\n    font-weight: 600;\n    color: var(--muted);\n  }\n  .eyebrow {\n    margin-bottom: 17px;\n  }\n  .heading-dot {\n    color: var(--sage);\n  }\n  .intro {\n    margin-top: 15px;\n    color: var(--muted);\n    font-size: 14px;\n  }\n  .button {\n    min-height: 44px;\n    padding: 12px 19px;\n    border-radius: 7px;\n    border: 1px solid transparent;\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    gap: 13px;\n    font-size: 12px;\n    line-height: 1.5;\n    font-weight: 500;\n    text-decoration: none;\n    white-space: nowrap;\n    transition:\n      background 0.15s,\n      border-color 0.15s;\n  }\n  .button-primary {\n    background: var(--ink);\n    color: #fff;\n  }\n  .button-primary:hover {\n    background: #38443b;\n  }\n  .button-secondary {\n    background: var(--surface);\n    color: var(--ink);\n    border-color: var(--line);\n  }\n  .button-secondary:hover {\n    background: var(--soft);\n    border-color: #cbd2c6;\n  }\n  .button-danger {\n    background: var(--danger);\n    color: #fff;\n  }\n  .button-danger:hover {\n    background: #87362c;\n  }\n  .text-button {\n    border: 0;\n    background: transparent;\n    font-size: 12px;\n    padding: 10px 0;\n    min-height: 44px;\n    text-decoration: underline;\n    text-underline-offset: 4px;\n    color: var(--muted);\n  }\n  .page-footer {\n    margin-top: 58px;\n    padding-top: 20px;\n    border-top: 1px solid var(--line);\n    display: flex;\n    justify-content: space-between;\n    gap: 16px;\n    color: var(--muted);\n    font-size: 10px;\n  }\n  .page-footer a {\n    text-decoration: none;\n  }\n  .state-pill {\n    display: inline-flex;\n    align-items: center;\n    gap: 6px;\n    border: 1px solid var(--line);\n    border-radius: 20px;\n    padding: 4px 9px;\n    font-size: 10px;\n    color: var(--muted);\n    white-space: nowrap;\n  }\n  .state-pill[data-state=\'ready\'] {\n    color: #4a6543;\n    background: #f0f5ec;\n    border-color: #dce6d5;\n  }\n  .state-pill[data-state=\'ready\']::before {\n    content: \'\';\n    width: 4px;\n    height: 4px;\n    border-radius: 50%;\n    background: #648258;\n  }\n  .state-pill[data-state=\'error\'] {\n    color: var(--danger);\n    background: #fff5f2;\n    border-color: #ecd6d1;\n  }\n  @media (min-width: 1700px) {\n    .page {\n      padding-top: 42px;\n    }\n  }\n  @media (max-width: 1100px) {\n    :root {\n      --rail: 195px;\n    }\n    .sidebar {\n      padding-inline: 14px;\n    }\n    .page-heading {\n      gap: 20px;\n    }\n  }\n  @media (max-width: 760px) {\n    .sidebar {\n      position: static;\n      width: 100%;\n      border-right: 0;\n      border-bottom: 1px solid var(--line);\n      padding: 19px 22px 15px;\n      gap: 19px;\n    }\n    .brand {\n      margin: 0;\n    }\n    .brand-word {\n      font-size: 26px;\n    }\n    .brand-caption {\n      margin-top: 3px;\n      font-size: 9px;\n    }\n    .sidebar nav {\n      margin: 0;\n      flex-direction: row;\n      gap: 6px;\n    }\n    .nav-link {\n      font-size: 12px;\n      gap: 8px;\n      padding: 9px 13px;\n    }\n    .nav-link svg {\n      width: 15px;\n      height: 15px;\n    }\n    .sidebar-footer {\n      display: none;\n    }\n    .workspace {\n      margin-left: 0;\n      min-height: calc(100svh - 147px);\n    }\n    .page {\n      padding: 24px 22px max(24px, env(safe-area-inset-bottom));\n    }\n    .page-topline {\n      margin-bottom: 35px;\n      font-size: 10px;\n      gap: 12px;\n    }\n    .private-label {\n      font-size: 9px;\n      gap: 6px;\n    }\n    .page-heading {\n      align-items: flex-start;\n      flex-direction: column;\n      gap: 23px;\n      margin-bottom: 32px;\n    }\n    .eyebrow {\n      font-size: 9px;\n      margin-bottom: 13px;\n    }\n    .intro {\n      font-size: 13px;\n      line-height: 1.6;\n      margin-top: 12px;\n    }\n    .page-footer {\n      margin-top: 38px;\n      font-size: 9px;\n    }\n  }\n}\n\n@layer components {\n  dialog {\n    width: min(460px, calc(100% - 32px));\n    padding: 32px;\n    border: 1px solid var(--line);\n    border-radius: 13px;\n    background: var(--surface);\n    color: var(--ink);\n    box-shadow: 0 24px 80px #14201826;\n  }\n  dialog::backdrop {\n    background: #16231d55;\n    backdrop-filter: blur(4px);\n  }\n  .dialog-icon {\n    display: grid;\n    place-items: center;\n    width: 37px;\n    height: 37px;\n    border: 1px solid #eed7d1;\n    border-radius: 50%;\n    background: #fff6f3;\n    color: var(--danger);\n    margin-bottom: 26px;\n    font-size: 22px;\n  }\n  dialog .eyebrow {\n    font-size: 9px;\n    margin-bottom: 10px;\n  }\n  dialog h2 {\n    font-size: 25px;\n    margin-bottom: 15px;\n  }\n  dialog p:not(.eyebrow) {\n    color: var(--muted);\n    font-size: 12px;\n    line-height: 1.8;\n  }\n  dialog .actions {\n    border: 0;\n    padding: 0;\n    margin-top: 27px;\n    justify-content: flex-end;\n    gap: 9px;\n  }\n  #delete-error:not(:empty) {\n    margin-top: 12px;\n    color: var(--danger);\n  }\n\n  @media (max-width: 480px) {\n    dialog {\n      padding: 24px;\n    }\n    dialog .actions {\n      flex-direction: column-reverse;\n      align-items: stretch;\n    }\n  }\n}\n\n@layer page {\n  .group-toolbar {\n    display: flex;\n    justify-content: space-between;\n    align-items: center;\n    gap: 20px;\n    border-top: 1px solid var(--line);\n    padding: 20px 0;\n    margin-bottom: 12px;\n  }\n  #notice {\n    font-size: 12px;\n    color: var(--muted);\n    max-width: 650px;\n  }\n  #group-items {\n    display: grid;\n    grid-template-columns: repeat(2, minmax(0, 1fr));\n    gap: 24px;\n  }\n  .group-item {\n    min-width: 0;\n    border: 1px solid var(--line);\n    border-radius: 10px;\n    background: var(--surface);\n    overflow: hidden;\n  }\n  .item-heading {\n    padding: 18px 20px;\n    display: flex;\n    justify-content: space-between;\n    align-items: center;\n    gap: 12px;\n  }\n  .item-heading h2 {\n    font-size: 16px;\n  }\n  .item-preview {\n    min-height: 230px;\n    display: grid;\n    place-items: center;\n    background: var(--soft);\n    color: var(--muted);\n    text-align: center;\n    padding: 16px;\n    font-size: 12px;\n  }\n  .item-preview:has(img) {\n    padding: 0;\n  }\n  .item-preview img {\n    display: block;\n    width: 100%;\n    height: auto;\n  }\n  .item-actions {\n    display: flex;\n    justify-content: space-between;\n    gap: 15px;\n    align-items: center;\n    padding: 16px 20px;\n  }\n  .item-actions:empty {\n    display: none;\n  }\n  .group-prompt {\n    margin-top: 38px;\n    border-block: 1px solid var(--line);\n    padding: 22px 0;\n  }\n  .group-prompt summary {\n    cursor: pointer;\n    font-weight: 500;\n  }\n  .group-prompt p,\n  .save-note {\n    color: var(--muted);\n    font-size: 12px;\n    margin-top: 20px;\n  }\n  .group-prompt pre {\n    white-space: pre-wrap;\n    overflow-wrap: anywhere;\n    font-family: inherit;\n    font-size: 12px;\n    line-height: 1.8;\n    margin-top: 20px;\n  }\n  @media (max-width: 760px) {\n    #group-items {\n      grid-template-columns: 1fr;\n    }\n    .group-toolbar {\n      flex-direction: column;\n      align-items: flex-start;\n    }\n  }\n}\n\n    </style>\n  </head>\n  <body>\n    <a class="skip-link" href="#main">Skip to content</a>\n<aside class="sidebar" aria-label="Studio navigation">\n  <a class="brand" href="/generations" aria-label="FLUX Person Compose Studio home">\n    <span class="brand-word"\n      >FLUX<span class="brand-dot" aria-hidden="true">\u2197</span></span\n    >\n    <span class="brand-caption">Person Compose Studio</span>\n  </a>\n  <nav aria-label="Studio">\n    <a class="nav-link" href="/generations" aria-current="true">\n      <svg\n        viewBox="0 0 24 24"\n        fill="none"\n        stroke="currentColor"\n        stroke-width="1.5"\n        aria-hidden="true"\n      >\n        <rect x="3.5" y="3.5" width="6" height="6" rx="1.5" />\n        <rect x="14.5" y="3.5" width="6" height="6" rx="1.5" />\n        <rect x="3.5" y="14.5" width="6" height="6" rx="1.5" />\n        <rect x="14.5" y="14.5" width="6" height="6" rx="1.5" />\n      </svg>\n      Generations\n    </a>\n    <a class="nav-link" href="/connect" >\n      <svg\n        viewBox="0 0 24 24"\n        fill="none"\n        stroke="currentColor"\n        stroke-width="1.5"\n        aria-hidden="true"\n      >\n        <path d="M3 7h7m4 0h7M3 17h11m4 0h3" />\n        <circle cx="12" cy="7" r="2.5" />\n        <circle cx="16" cy="17" r="2.5" />\n      </svg>\n      Connection\n    </a>\n  </nav>\n  <div class="sidebar-footer">\n    <span class="privacy-dot" aria-hidden="true"></span> Private workspace\n  </div>\n</aside>\n\n    <main\n      id="main"\n      class="workspace"\n      data-draft="__BATCH_DRAFT__"\n      data-request="__BATCH_REQUEST__"\n    >\n      <div class="page">\n        <div class="page-topline">\n          <a href="/generations">\u2190 Back to generations</a\n          ><span class="private-label">Private generation group</span>\n        </div>\n        <header class="page-heading">\n          <div>\n            <p class="eyebrow">ONE IDEA. MORE POSSIBILITIES.</p>\n            <h1>Your generation group<span class="heading-dot">.</span></h1>\n            <p class="intro" id="group-summary">Loading your images\u2026</p>\n          </div>\n          <button id="delete-group" class="button button-secondary" disabled>\n            Delete group\n          </button>\n        </header>\n        <div class="group-toolbar">\n          <p id="notice" role="status" aria-live="polite">Checking saved progress\u2026</p>\n          <button id="refresh" class="button button-secondary">Refresh status</button>\n        </div>\n        <div\n          id="group-items"\n          aria-label="Images in this generation group"\n          aria-busy="true"\n        ></div>\n        <details class="group-prompt">\n          <summary>Generation prompt</summary>\n          <p>All images use this group\'s saved prompt, references and resolution.</p>\n          <pre id="group-prompt"></pre>\n        </details>\n        <p class="save-note">\n          Download saves the untouched full-resolution original. On iPhone or iPad,\n          choose Save Image or Save to Files in the share sheet when available.\n        </p>\n        <footer class="page-footer">\n          <span>FLUX Person Compose Studio</span\n          ><a href="/generations">Back to your collection \u2191</a>\n        </footer>\n      </div>\n    </main>\n    <dialog\n  id="delete-dialog"\n  aria-labelledby="delete-title"\n  aria-describedby="delete-description"\n>\n  <span class="dialog-icon" aria-hidden="true">\u2212</span>\n  <p class="eyebrow">MANAGE GENERATION</p>\n  <h2 id="delete-title">Delete this generation?</h2>\n  <p id="delete-description">\n    This permanently removes its saved image and history entry. Drafts and reference\n    photos stay. This does not cancel a BFL job or refund its charge.\n  </p>\n  <p id="delete-error" role="alert"></p>\n  <div class="actions">\n    <button id="cancel" class="button button-secondary">Keep generation</button\n    ><button id="confirm" class="button button-danger">Delete generation</button>\n  </div>\n</dialog>\n\n    <script nonce="__NONCE__">\n      (() => {\n  // worker/ui/api.js\n  var StudioRequestError = class extends Error {\n    constructor(message, options) {\n      super(message, options);\n      this.name = "StudioRequestError";\n    }\n  };\n  function requireSuccessfulResponse(response, body, fallback) {\n    if (!response.ok)\n      throw new StudioRequestError(\n        typeof body?.error === "string" ? body.error : fallback\n      );\n    return body;\n  }\n  async function postJSON(path, body, fallback = "The request failed. Please try again.") {\n    let response;\n    try {\n      response = await fetch(path, {\n        method: "POST",\n        headers: { "content-type": "application/json" },\n        body: JSON.stringify(body)\n      });\n    } catch (cause) {\n      throw new StudioRequestError(\n        "Could not reach Studio. Check your connection and try again.",\n        { cause }\n      );\n    }\n    let data;\n    try {\n      data = await response.json();\n    } catch (cause) {\n      throw new StudioRequestError(\n        "Studio returned an unreadable response. Please try again.",\n        { cause }\n      );\n    }\n    return requireSuccessfulResponse(response, data, fallback);\n  }\n  function callTool(name, args = {}) {\n    return postJSON("/api/tool", { name, arguments: args });\n  }\n\n  // worker/shared/preview-images.js\n  var PREVIEW_WIDTHS = Object.freeze([\n    320,\n    384,\n    480,\n    640,\n    768,\n    800,\n    960,\n    1120,\n    1280,\n    1536,\n    1600,\n    1792,\n    1920,\n    2048\n  ]);\n  var GALLERY_PREVIEW_WIDTHS = Object.freeze(\n    PREVIEW_WIDTHS.filter((width) => width <= 1280)\n  );\n  function previewImageUrl(base, width, view = "detail") {\n    return `${base.split("?")[0]}?view=${view}&width=${width}`;\n  }\n  function previewSourceSet(base, view = "detail") {\n    const widths = view === "gallery" ? GALLERY_PREVIEW_WIDTHS : PREVIEW_WIDTHS;\n    return widths.map((width) => `${previewImageUrl(base, width, view)} ${width}w`).join(", ");\n  }\n\n  // worker/ui/batch-view.js\n  function element(tag, className, text) {\n    const node = document.createElement(tag);\n    node.className = className;\n    if (text) node.textContent = text;\n    return node;\n  }\n  function createBatchView(root2, onDelete) {\n    const cards = /* @__PURE__ */ new Map();\n    return (items) => {\n      for (const item of items) {\n        const signature = JSON.stringify([item.status, item.error, item.image_url]);\n        const previous = cards.get(item.request_id);\n        if (previous?.signature === signature) continue;\n        const card = element("article", "group-item");\n        const heading = element("div", "item-heading");\n        heading.append(\n          element("h2", "", `Image ${item.index}`),\n          element("span", "state-pill", item.status)\n        );\n        card.append(heading);\n        const preview = element("div", "item-preview");\n        if (item.status === "Ready" && item.image_url) {\n          const image = element("img", "");\n          image.alt = `Generated composition ${item.index}`;\n          image.loading = "lazy";\n          image.decoding = "async";\n          image.sizes = "auto, (max-width: 760px) calc(100vw - 44px), (max-width: 1100px) calc((100vw - 300px) / 2), 500px";\n          image.srcset = previewSourceSet(item.image_url, "detail");\n          image.src = item.image_url;\n          image.addEventListener("error", () => {\n            preview.textContent = "Preview unavailable. You can still download the original.";\n          });\n          preview.append(image);\n        } else\n          preview.textContent = item.error || {\n            Queued: "Waiting to be submitted from your conversation.",\n            Deleted: "This image was deleted.",\n            Unknown: "Submission outcome is uncertain. Do not resubmit this item."\n          }[item.status] || "Your image is being generated.";\n        card.append(preview);\n        const actions = element("div", "item-actions");\n        if (item.download_url) {\n          const download = element("a", "button button-primary", "Download original");\n          download.href = item.download_url;\n          download.download = "";\n          actions.append(download);\n        }\n        if (item.status !== "Deleted" && item.status !== "Queued") {\n          const remove = element("button", "text-button", "Delete image");\n          remove.setAttribute("aria-label", `Delete image ${item.index}`);\n          remove.addEventListener("click", () => onDelete(item));\n          actions.append(remove);\n        }\n        card.append(actions);\n        if (previous) previous.node.replaceWith(card);\n        else root2.append(card);\n        cards.set(item.request_id, { node: card, signature });\n      }\n    };\n  }\n\n  // worker/ui/delete-dialog.js\n  function createDeleteDialog(onDeleted) {\n    const dialog = document.getElementById("delete-dialog");\n    const confirm = document.getElementById("confirm");\n    const cancel = document.getElementById("cancel");\n    const error = document.getElementById("delete-error");\n    let selected;\n    cancel.addEventListener("click", () => dialog.close());\n    dialog.addEventListener("cancel", (event) => {\n      if (confirm.disabled) event.preventDefault();\n    });\n    confirm.addEventListener("click", async () => {\n      if (!selected || confirm.disabled) return;\n      confirm.disabled = cancel.disabled = true;\n      error.textContent = "";\n      try {\n        await callTool(\n          selected.kind === "bulk" ? "compose_delete_bulk" : "compose_delete_generation",\n          {\n            draft_id: selected.draft_id,\n            request_id: selected.request_id\n          }\n        );\n        dialog.close();\n        await onDeleted(selected);\n        selected = null;\n      } catch (failure) {\n        error.textContent = failure.message;\n      } finally {\n        confirm.disabled = cancel.disabled = false;\n      }\n    });\n    return (item) => {\n      selected = item;\n      const group = item.kind === "bulk";\n      document.getElementById("delete-title").textContent = group ? `Delete this ${item.count}-image group?` : "Delete this generation?";\n      document.getElementById("delete-description").textContent = group ? "This permanently removes every saved image in this group and prevents queued items from being submitted. Drafts and references stay. Running BFL jobs are not cancelled or refunded." : "This permanently removes its saved image and history entry. Drafts and reference photos stay. This does not cancel a BFL job or refund its charge.";\n      confirm.textContent = group ? "Delete group" : "Delete generation";\n      cancel.textContent = group ? "Keep group" : "Keep generation";\n      error.textContent = "";\n      dialog.showModal();\n      cancel.focus();\n    };\n  }\n\n  // worker/ui/batch.js\n  var root = document.getElementById("main");\n  var ref = { draft_id: root.dataset.draft, request_id: root.dataset.request };\n  var notice = document.getElementById("notice");\n  var refresh = document.getElementById("refresh");\n  var removeGroup = document.getElementById("delete-group");\n  var grid = document.getElementById("group-items");\n  var current;\n  var timer;\n  var busy = false;\n  var cursor = 0;\n  var reloadRequested = false;\n  var disposed = false;\n  var selectForDeletion = createDeleteDialog(async (item) => {\n    if (item.kind === "bulk") {\n      location.href = "/generations";\n      return;\n    }\n    await load(false);\n  });\n  var renderItems = createBatchView(grid, selectForDeletion);\n  async function load(poll = true) {\n    if (disposed) return;\n    if (busy) {\n      if (!poll) reloadRequested = true;\n      return;\n    }\n    clearTimeout(timer);\n    busy = true;\n    refresh.disabled = true;\n    try {\n      current = await callTool(poll ? "compose_poll_bulk" : "compose_bulk_status", {\n        ...ref,\n        ...poll ? { poll_cursor: cursor } : {}\n      });\n      cursor = current.next_poll_cursor ?? cursor;\n      renderItems(current.items);\n      document.getElementById("group-summary").textContent = `${current.count} images \\xB7 ${current.counts.ready} ready \\xB7 ${current.resolution} resolution`;\n      document.getElementById("group-prompt").textContent = current.prompt_details?.text || "No prompt available.";\n      notice.textContent = current.submission_remaining ? `${current.counts.queued} images are queued. Continue your ChatGPT conversation to submit the remaining items.` : current.polling.continue_polling ? `${current.counts.ready} of ${current.count} ready. Updating automatically\\u2026` : current.counts.unknown ? "Some submissions need attention. Their outcome is uncertain; do not submit them again." : current.counts.failed ? `${current.counts.ready} ready \\xB7 ${current.counts.failed} unsuccessful. No failed items are retried automatically.` : current.counts.deleted === current.count ? "All images in this group have been deleted." : "Your group is ready.";\n      if (current.poll_errors?.length)\n        notice.textContent = "Some status checks could not complete. Saved images remain available; checking again\\u2026";\n      removeGroup.disabled = false;\n      if (!disposed && current.polling.continue_polling)\n        timer = setTimeout(() => load(true), 2500);\n    } catch (error) {\n      notice.textContent = error.message;\n    } finally {\n      busy = false;\n      refresh.disabled = false;\n      grid.setAttribute("aria-busy", "false");\n      if (reloadRequested && !disposed) {\n        reloadRequested = false;\n        clearTimeout(timer);\n        timer = setTimeout(() => load(false), 0);\n      }\n    }\n  }\n  refresh.addEventListener("click", () => load(true));\n  removeGroup.addEventListener("click", () => {\n    if (current) selectForDeletion(current);\n  });\n  window.addEventListener("pagehide", () => {\n    disposed = true;\n    clearTimeout(timer);\n  });\n  window.addEventListener("pageshow", (event) => {\n    if (event.persisted) {\n      disposed = false;\n      load(false);\n    }\n  });\n  load(false).then(() => {\n    if (!disposed && current?.polling.continue_polling) {\n      clearTimeout(timer);\n      timer = setTimeout(() => load(true), 1e3);\n    }\n  });\n})();\n;\n    </script>\n  </body>\n</html>\n';

// worker/domain/errors.js
var StudioError = class extends Error {
  constructor(message, options2) {
    super(message, options2);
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

// worker/shared/snapshot.js
function immutableSnapshot(value) {
  return freeze(structuredClone(value));
}
function freeze(value) {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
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
function validateRows(rows2, referenceCount = 2) {
  if (!Array.isArray(rows2) || !rows2.length || rows2.length > 64)
    throw new ValidationError("Save 1\u201364 measured bounding-box rows before generating");
  const ids = /* @__PURE__ */ new Set();
  for (const r of rows2) {
    requireRowShape(r);
    requireRowIdentity(r, ids);
    ids.add(r.id);
    requireRowDescription(r);
    requireRowReference(r, referenceCount);
    requirePromptReferences(r.desc, referenceCount);
    requireRowBoxes(r);
    requireChangedRegion(r);
  }
  return structuredClone(rows2);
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
    this.references = immutableSnapshot(references);
    this.rows = Object.freeze(
      validateRows(boxes, 2 + references.length).map(
        (row) => new ReplacementRegion(row)
      )
    );
    Object.freeze(this);
  }
  toPrompt() {
    const actions = this.rows.map((region2) => region2.instruction()).join(" ");
    return "Edit <ref_image_0> (image 1) directly. Use <ref_image_1> (image 2) as the identity reference for the edited person.\n\n" + (this.references.length ? this.references.map(
      (reference, index) => `Use <ref_image_${index + 2}> (image ${index + 3}) for ${reference.key}: ${reference.purpose}.`
    ).join("\n") + "\n\n" : "") + this.caption + "\n\n" + actions + "\n" + JSON.stringify(this.rows);
  }
};
var ReplacementRegion = class {
  #row;
  constructor(row) {
    this.#row = immutableSnapshot(row);
    Object.freeze(this);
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

// worker/domain/reference-images.js
var ReferenceImages = class {
  constructor({ scene, person, references = [] }) {
    this.scene = immutableSnapshot(scene);
    this.person = immutableSnapshot(person);
    this.additional = immutableSnapshot(references);
    Object.freeze(this);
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

// worker/domain/composition.js
var Composition = class _Composition {
  #record;
  constructor(record) {
    this.#record = immutableSnapshot({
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
    this.#record = immutableSnapshot({
      ...this.#record,
      [role]: image,
      prompt: "",
      boxes: [],
      outfits: []
    });
  }
  validateReferenceAttachment(key, purpose) {
    requireReferenceKey(key);
    requireReferencePurpose(purpose);
    requireReferenceCapacity(this.#record.references || [], key);
  }
  attachReference(key, purpose, image) {
    this.validateReferenceAttachment(key, purpose);
    const references = this.#record.references || [];
    const entry = { ...image, key, purpose: requireReferencePurpose(purpose) };
    const exists = references.some((item) => item.key === key);
    this.#record = immutableSnapshot({
      ...this.#record,
      references: exists ? references.map((item) => item.key === key ? entry : item) : [...references, entry],
      revision_pending: true
    });
  }
  removeReference(key) {
    requireReferenceKey(key);
    requireReferenceExists(this.#record.references || [], key);
    this.#record = immutableSnapshot({
      ...this.#record,
      references: this.#record.references.filter((item) => item.key !== key),
      boxes: [],
      revision_pending: true
    });
  }
  revise(changes) {
    const next = structuredClone(this.#record);
    if (changes.resolution !== void 0)
      next.resolution = requireResolution(changes.resolution);
    if (changes.boxes !== void 0)
      next.boxes = validateRows(changes.boxes, 2 + (next.references || []).length);
    if (changes.prompt !== void 0) {
      next.prompt = validPrompt(changes.prompt, 2 + (next.references || []).length);
      delete next.revision_pending;
    }
    if (changes.choices) {
      requireChoices(changes.choices);
      next.choices = structuredClone(changes.choices);
    }
    if (changes.outfits) {
      requireOutfits(changes.outfits);
      next.outfits = changes.outfits.map((outfit) => ({
        title: String(outfit.title).slice(0, 100),
        description: String(outfit.description).slice(0, 1e3)
      }));
    }
    this.#record = immutableSnapshot(next);
  }
  generationInput() {
    requireOriginalRevisionReferences(this.#record.parent, this.#record.reference_mode);
    requireRevisedPrompt(this.#record.revision_pending);
    this.references.requirePair();
    return {
      prompt: new ReplacementLayout(this.#record).toPrompt(),
      snapshot: structuredClone({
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
      ...structuredClone(references),
      resolution: requireResolution(source.resolution),
      reference_mode: "original",
      parent: generation.ref.toJSON(),
      choices: structuredClone(source.choices || {}),
      outfits: structuredClone(source.outfits || []),
      prompt: source.prompt || "",
      boxes: structuredClone(
        !source.parent || source.reference_mode === "original" ? source.boxes || [] : []
      ),
      revision_instruction: instruction.trim(),
      revision_pending: true,
      updated: now
    });
  }
  markSubmitted(requestId) {
    this.#record = immutableSnapshot({ ...this.#record, lastJob: requestId });
  }
  touch(now) {
    this.#record = immutableSnapshot({ ...this.#record, updated: now });
  }
  toJSON() {
    return structuredClone(this.#record);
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

// worker/domain/generation.js
var Generation = class _Generation {
  #record;
  constructor(record) {
    this.#record = immutableSnapshot(record);
  }
  static start(ref, input2, now, submittedPrompt, bulk) {
    return new _Generation({
      id: ref.requestId,
      draft_id: ref.draftId,
      status: "Submitting",
      ...bulk ? { batch_id: bulk.id, batch_index: bulk.index } : {},
      created: now,
      input: input2,
      ...submittedPrompt !== void 0 ? { submitted_prompt: submittedPrompt } : {},
      resolution: requireResolution(input2.resolution),
      aspect_ratio: "auto"
    });
  }
  get isBulk() {
    return false;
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
    this.#record = immutableSnapshot({
      id: this.#record.id,
      draft_id: this.#record.draft_id,
      status: "Deleted",
      deleted_at: now,
      ...this.#record.batch_id ? { batch_id: this.#record.batch_id, batch_index: this.#record.batch_index } : {}
    });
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
    this.#record = immutableSnapshot({ ...this.#record, ...result });
  }
  uncertain() {
    this.#record = immutableSnapshot({
      ...this.#record,
      status: "Unknown",
      message: "Submission outcome is uncertain. Do not submit again; check your BFL dashboard."
    });
  }
  observe(result) {
    const error = result.error || result.details?.error;
    this.#record = immutableSnapshot({
      ...this.#record,
      status: result.status,
      progress: result.progress ?? null,
      error: typeof error === "string" ? error.slice(0, 2e3) : null
    });
  }
  downloaded(sourceUrl) {
    this.#record = immutableSnapshot({ ...this.#record, result_source_url: sourceUrl });
  }
  toJSON() {
    return structuredClone(this.#record);
  }
  promptDetails() {
    if (typeof this.#record.submitted_prompt === "string" && this.#record.submitted_prompt.length)
      return { text: this.#record.submitted_prompt, source: "submitted" };
    const input2 = this.#record.input;
    const caption = input2?.prompt;
    if (typeof caption !== "string" || !caption.length)
      return { text: "", source: "unavailable" };
    try {
      return { text: new ReplacementLayout(input2).toPrompt(), source: "reconstructed" };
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
      parent: structuredClone(j.input?.parent || null),
      prompt: j.input?.prompt || null,
      boxes: structuredClone(j.input?.boxes || null),
      resolution: this.resolution
    };
  }
};
function isGenerationPending(status) {
  return ["Pending", "Reasoning", "Generating"].includes(status);
}

// worker/domain/bulk-generation.js
var MAX_BULK_COUNT = 50;
function requireBulkCount(count) {
  if (!Number.isInteger(count) || count < 1 || count > MAX_BULK_COUNT)
    throw new ValidationError(
      `Bulk count must be an integer from 1 to ${MAX_BULK_COUNT}`
    );
  return count;
}
function requireGenerationKind(generation, bulk) {
  if (!!generation.isBulk !== bulk)
    throw new ValidationError(
      bulk ? "This request ID belongs to an individual generation" : "Use the bulk tools for this generation group"
    );
}
function requireMatchingBulkCount(batch, count) {
  if (batch.count !== count)
    throw new ValidationError(
      "This bulk request ID already has a different count. Resume it with its original count; use a new request ID only for a new requested group."
    );
}
function requireSubmissionScope(ref, bulk = false) {
  if (ref.requestId.startsWith("bgi_") && !bulk)
    throw new ValidationError(
      "Bulk member IDs are reserved; resume submission through the original group"
    );
}
var BulkGeneration = class _BulkGeneration {
  #record;
  constructor(record) {
    this.#record = immutableSnapshot(record);
  }
  static create(ref, composition, count, ids, now) {
    requireBulkCount(count);
    const input2 = composition.generationInput();
    return new _BulkGeneration({
      ...ref.toJSON(),
      id: ref.requestId,
      kind: "bulk",
      status: "Queued",
      created: now,
      members: Array.from(
        { length: count },
        () => new GenerationRef(ref.draftId, "bgi_" + ids()).requestId
      ),
      snapshot: composition.toJSON(),
      submitted_prompt: input2.prompt
    });
  }
  get isBulk() {
    return true;
  }
  get deleted() {
    return this.#record.status === "Deleted";
  }
  get ref() {
    return new GenerationRef(this.#record.draft_id, this.#record.id);
  }
  get count() {
    return this.#record.members.length;
  }
  get members() {
    return this.#record.members.map((id) => new GenerationRef(this.ref.draftId, id));
  }
  get composition() {
    return new Composition(this.#record.snapshot);
  }
  delete(now) {
    this.#record = immutableSnapshot({
      ...this.ref.toJSON(),
      id: this.ref.requestId,
      kind: "bulk",
      members: this.#record.members,
      status: "Deleted",
      deleted_at: now
    });
  }
  toJSON() {
    return structuredClone(this.#record);
  }
  items(jobs) {
    return this.members.map((ref, index) => {
      const job = jobs[index]?.toJSON();
      return {
        ...ref.toJSON(),
        index: index + 1,
        status: job?.status || "Queued",
        error: job?.error || job?.message || null
      };
    });
  }
  observe(jobs) {
    if (this.deleted) return;
    const { counts, status, cover_request_id } = this.summary(jobs);
    this.#record = immutableSnapshot({
      ...this.#record,
      projection: { counts, status, cover_request_id }
    });
  }
  summary(jobs) {
    if (jobs === void 0) return { ...this.summary([]), ...this.#record.projection };
    const items = this.items(jobs);
    const counts = {
      ready: 0,
      queued: 0,
      active: 0,
      failed: 0,
      unknown: 0,
      deleted: 0
    };
    for (const item of items) {
      if (item.status === "Ready") counts.ready++;
      else if (item.status === "Queued") counts.queued++;
      else if (item.status === "Deleted") counts.deleted++;
      else if (item.status === "Unknown" || item.status === "Submitting")
        counts.unknown++;
      else if (isGenerationPending(item.status)) counts.active++;
      else counts.failed++;
    }
    const status = counts.active ? "Generating" : counts.queued ? "Queued" : counts.unknown ? "Needs attention" : counts.failed ? counts.ready ? "Partial" : "Failed" : counts.ready ? "Ready" : "Empty";
    return {
      ...this.ref.toJSON(),
      kind: "bulk",
      count: this.count,
      counts,
      status: this.deleted ? "Deleted" : status,
      created: this.#record.created || null,
      prompt: this.#record.snapshot?.prompt || "",
      resolution: this.#record.snapshot?.resolution || "2k",
      cover_request_id: items.find((item) => item.status === "Ready")?.request_id || null
    };
  }
  gallerySummary() {
    return this.summary();
  }
  detail(jobs) {
    const summary = this.summary(jobs);
    return {
      ...summary,
      items: this.items(jobs),
      prompt_details: {
        text: this.#record.submitted_prompt || "",
        source: "submitted"
      },
      submission_remaining: this.deleted ? false : summary.counts.queued > 0,
      polling: {
        continue_polling: !this.deleted && summary.counts.active > 0,
        retry_after_seconds: 2
      }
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
var PreviewUnavailableError = class extends StudioError {
  constructor(message, options2) {
    super(message, options2);
    this.code = "PREVIEW_UNAVAILABLE";
  }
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

// worker/application/bulk-service.js
var BULK_WORK_PER_CALL = 3;
function requirePollCursor(cursor) {
  if (!Number.isInteger(cursor) || cursor < 0 || cursor >= MAX_BULK_COUNT)
    throw new ValidationError(
      `Bulk poll cursor must be an integer from 0 to ${MAX_BULK_COUNT - 1}`
    );
}
var BulkService = class {
  constructor(ports, access, drafts, generations) {
    this.ports = ports;
    this.access = access;
    this.drafts = drafts;
    this.generations = generations;
  }
  async load(ref, includeDeleted = false) {
    await this.access.composition(ref.draftId);
    const batch = requireGeneration(
      await this.ports.generations.get(ref),
      "Generation group not found"
    );
    requireGenerationKind(batch, true);
    if (!includeDeleted) requireVisibleGeneration(batch);
    return batch;
  }
  async jobs(batch) {
    return Promise.all(batch.members.map((ref) => this.ports.generations.get(ref)));
  }
  async project(batch) {
    const jobs = await this.jobs(batch);
    batch.observe(jobs);
    if (await this.ports.generations.save(batch) === false)
      requireVisibleGeneration(await this.load(batch.ref, true));
    return batch.detail(jobs);
  }
  async status(ref) {
    const batch = await this.load(ref);
    return batch.detail(await this.jobs(batch));
  }
  async generate(ref, count) {
    requireBulkCount(count);
    requireSubmissionScope(ref);
    const composition = await this.access.composition(ref.draftId);
    let batch = await this.ports.generations.get(ref);
    if (!batch) {
      composition.generationInput();
      await this.drafts.loadReferences(composition.references);
      requireBflConnection(
        await this.ports.credentials.get(),
        "Connect BFL on the private setup page first"
      );
      const candidate = BulkGeneration.create(
        ref,
        composition,
        count,
        this.ports.ids,
        this.ports.now()
      );
      await this.ports.generations.claim(candidate);
      batch = requireGeneration(await this.ports.generations.get(ref));
    }
    requireGenerationKind(batch, true);
    requireMatchingBulkCount(batch, count);
    requireVisibleGeneration(batch);
    const jobs = await this.jobs(batch);
    const queued = batch.members.map((member, index) => ({ member, index })).filter(({ index }) => !jobs[index]).slice(0, BULK_WORK_PER_CALL);
    for (const { member, index } of queued) {
      await this.load(ref);
      await this.generations.generate(member, {
        composition: batch.composition,
        id: ref.requestId,
        index: index + 1
      });
    }
    return this.project(batch);
  }
  async poll(ref, cursor = 0) {
    requirePollCursor(cursor);
    const batch = await this.load(ref);
    const jobs = await this.jobs(batch);
    const indices = Array.from(
      { length: batch.count },
      (_, offset) => (cursor + offset) % batch.count
    );
    const selected = indices.filter((index) => isGenerationPending(jobs[index]?.toJSON().status)).slice(0, BULK_WORK_PER_CALL);
    const errors = [];
    for (const index of selected) {
      try {
        await this.generations.poll(batch.members[index], 5e3);
      } catch (error) {
        errors.push({ index: index + 1, message: error.message });
      }
    }
    return {
      ...await this.project(batch),
      poll_errors: errors,
      next_poll_cursor: selected.length ? (selected.at(-1) + 1) % batch.count : 0
    };
  }
  async refreshMember(ref) {
    const job = await this.ports.generations.get(ref);
    const id = job?.toJSON().batch_id;
    if (!id) return;
    const batch = await this.load(new GenerationRef(ref.draftId, id), true);
    if (!batch.deleted) await this.project(batch);
  }
  async deleteItem(ref) {
    const result = await this.generations.deleteGeneration(ref);
    await this.refreshMember(ref);
    return result;
  }
  async delete(ref) {
    const batch = await this.load(ref, true);
    batch.delete(this.ports.now());
    await this.ports.generations.save(batch);
    for (const [index, member] of batch.members.entries()) {
      const job = await this.ports.generations.get(member);
      if (job) await this.generations.deleteGeneration(member);
      else {
        await this.ports.generations.save(
          new Generation({
            id: member.requestId,
            draft_id: member.draftId,
            status: "Deleted",
            batch_id: ref.requestId,
            batch_index: index + 1,
            deleted_at: this.ports.now()
          })
        );
        await this.ports.results.remove(member);
      }
    }
    return {
      ...ref.toJSON(),
      kind: "bulk",
      status: "Deleted",
      deleted: true,
      count: batch.count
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

// worker/application/draft-service.js
var DraftService = class {
  /** @param {import('./ports.js').Ports} ports */
  constructor(ports, access) {
    this.ports = ports;
    this.access = access;
  }
  async loadReferences(references) {
    const images2 = {};
    let total = 0;
    for (const [role, reference] of references.entries()) {
      const asset2 = await this.ports.images.get(reference.id);
      requireStoredReference(asset2);
      total += asset2.size;
      requireReferenceBudget(total);
      images2[role] = { ...reference, asset: asset2 };
    }
    return images2;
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
    const composition = await this.access.composition(id);
    return {
      ...composition.toJSON(),
      reference_map: composition.references.mapping(),
      images: await this.loadReferences(composition.references)
    };
  }
  async attachImage(id, { role, file, reference_key, purpose }) {
    const composition = await this.access.composition(id);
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
    const composition = await this.access.composition(id);
    composition.removeReference(key);
    return this.save(composition);
  }
  async update(id, changes) {
    const composition = await this.access.composition(id);
    composition.revise(changes);
    return this.save(composition);
  }
  async originalReferences(generation) {
    const { person, references = [] } = generation.inputSnapshot;
    const visited = /* @__PURE__ */ new Set();
    while (true) {
      const input2 = generation.inputSnapshot;
      if (!input2.parent || input2.reference_mode === "original")
        return { scene: input2.scene, person, references };
      const ref = new GenerationRef(input2.parent.draft_id, input2.parent.request_id);
      requireUnvisitedRevision(ref, visited);
      generation = await this.access.generation(
        ref,
        "Original reference history is unavailable; start from the original uploaded photos"
      );
    }
  }
  async edit(ref, instruction) {
    const composition = await this.access.composition(ref.draftId);
    const generation = await this.access.generation(
      ref,
      "Select a completed generation from this draft"
    );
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
   * @param {import('./record-access.js').RecordAccess} access
   */
  constructor(ports, drafts, access) {
    this.ports = ports;
    this.drafts = drafts;
    this.access = access;
    this.polling = new GenerationPolling({
      clock: ports.pollingClock,
      check: (ref, timeout) => this.poll(ref, timeout)
    });
  }
  async history(id, cursor) {
    const composition = await this.access.composition(id);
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
    await this.access.composition(ref.draftId);
    const generation = requireGeneration(await this.ports.generations.get(ref));
    requireGenerationKind(generation, false);
    generation.delete(this.ports.now());
    await this.ports.generations.save(generation);
    await this.ports.results.remove(ref);
    return { ...ref.toJSON(), status: "Deleted", deleted: true };
  }
  async generate(ref, bulkSource) {
    const current = await this.access.composition(ref.draftId);
    const composition = bulkSource?.composition || current;
    const existing = await this.ports.generations.get(ref);
    if (existing) {
      requireGenerationKind(existing, false);
      return existing.toJSON();
    }
    requireSubmissionScope(ref, !!bulkSource);
    const input2 = composition.generationInput();
    const images2 = await this.drafts.loadReferences(composition.references);
    const key = await this.ports.credentials.get();
    requireBflConnection(key, "Connect BFL on the private setup page first");
    const generation = Generation.start(
      ref,
      input2.snapshot,
      this.ports.now(),
      input2.prompt,
      bulkSource
    );
    if (!await this.ports.generations.claim(generation))
      return (await this.ports.generations.get(ref) || generation).toJSON();
    if (bulkSource) {
      const batch = requireGeneration(
        await this.ports.generations.get(new GenerationRef(ref.draftId, bulkSource.id))
      );
      requireVisibleGeneration(batch);
    }
    try {
      generation.submitted(
        await this.ports.generator.submit(
          { prompt: input2.prompt, images: images2, resolution: input2.snapshot.resolution },
          key
        )
      );
    } catch {
      generation.uncertain();
    }
    if (await this.ports.generations.save(generation) === false)
      return (await this.ports.generations.get(ref)).toJSON();
    if (!bulkSource) {
      composition.markSubmitted(ref.requestId);
      await this.drafts.save(composition);
    }
    return generation.toJSON();
  }
  async poll(ref, timeout = POLL_REQUEST_TIMEOUT_MS) {
    const generation = await this.access.generation(ref);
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
   * @param {import('./record-access.js').RecordAccess} access
   */
  constructor(ports, access) {
    this.ports = ports;
    this.access = access;
  }
  async result(ref) {
    const generation = await this.access.generation(ref);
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
    const generation = await this.access.generation(ref);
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
    const part = requireStoredResult(
      await this.ports.results.get(ref, { offset, length: 49152 })
    );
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
    const generation = await this.access.generation(ref);
    if (!generation.ready) return null;
    return this.ports.results.get(ref);
  }
};

// worker/application/record-access.js
var RecordAccess = class {
  constructor({ compositions, generations }) {
    this.compositions = compositions;
    this.generations = generations;
  }
  async composition(id) {
    return requireComposition(await this.compositions.get(id));
  }
  async generation(ref, message) {
    await this.composition(ref.draftId);
    const generation = requireGeneration(await this.generations.get(ref), message);
    requireVisibleGeneration(generation);
    requireGenerationKind(generation, false);
    return generation;
  }
};

// worker/shared/preview-images.js
var PREVIEW_WIDTHS = Object.freeze([
  320,
  384,
  480,
  640,
  768,
  800,
  960,
  1120,
  1280,
  1536,
  1600,
  1792,
  1920,
  2048
]);
var GALLERY_PREVIEW_WIDTHS = Object.freeze(
  PREVIEW_WIDTHS.filter((width) => width <= 1280)
);
var PREVIEW_VERSION = "v1";
function previewImageUrl(base, width, view = "detail") {
  return `${base.split("?")[0]}?view=${view}&width=${width}`;
}
function previewSourceSet(base, view = "detail") {
  const widths = view === "gallery" ? GALLERY_PREVIEW_WIDTHS : PREVIEW_WIDTHS;
  return widths.map((width) => `${previewImageUrl(base, width, view)} ${width}w`).join(", ");
}

// worker/application/preview-policy.js
function previewSpec(width, view = "detail") {
  if (!["gallery", "detail"].includes(view))
    throw new ValidationError("Use gallery or detail preview");
  const widths = view === "gallery" ? GALLERY_PREVIEW_WIDTHS : PREVIEW_WIDTHS;
  const value = width === void 0 ? view === "gallery" ? 480 : 960 : Number(width);
  if (!widths.includes(value)) throw new ValidationError("Unsupported preview width");
  return {
    width: value,
    view,
    quality: view === "gallery" ? 78 : 84,
    key: `${PREVIEW_VERSION}/${view}-${value}`
  };
}

// worker/application/preview-service.js
var PreviewService = class {
  constructor({ results, previewRenderer }, access) {
    this.results = results;
    this.renderer = previewRenderer;
    this.access = access;
  }
  async preview(ref) {
    const generation = await this.access.generation(ref);
    generation.requireReady();
    const asset2 = await this.results.head(ref);
    requireStoredResult(asset2);
    return {
      ...resultDescriptor(generation, asset2),
      prompt_details: generation.promptDetails(),
      image_dimensions: await this.imageInfo(ref, asset2)
    };
  }
  imageSource(ref, asset2) {
    return {
      size: asset2.size,
      read: async (offset, length) => {
        if (offset >= asset2.size || length === 0) return new Uint8Array();
        const part = requireStoredResult(
          await this.results.get(ref, {
            offset,
            length: Math.min(length, asset2.size - offset)
          })
        );
        return part.readBytes();
      }
    };
  }
  async imageInfo(ref, asset2) {
    const saved = await this.results.previewInfo(ref, PREVIEW_VERSION);
    if (saved) return saved;
    const dimensions = await this.renderer.inspect(this.imageSource(ref, asset2));
    await this.access.generation(ref);
    await this.results.savePreviewInfo(ref, PREVIEW_VERSION, dimensions);
    await this.checkPreviewWrite(ref);
    return dimensions;
  }
  async checkPreviewWrite(ref) {
    try {
      await this.access.generation(ref);
    } catch (error) {
      await this.results.removePreviews(ref);
      throw error;
    }
  }
  async image(ref, width, view) {
    const spec = previewSpec(width, view);
    const generation = await this.access.generation(ref);
    generation.requireReady();
    const saved = await this.results.getPreview(ref, spec.key);
    if (saved) return saved;
    const asset2 = requireStoredResult(await this.results.head(ref));
    const rendered = await this.renderer.render(this.imageSource(ref, asset2), spec);
    await this.access.generation(ref);
    await this.results.putPreview(ref, spec.key, rendered);
    await this.checkPreviewWrite(ref);
    return requireStoredResult(await this.results.getPreview(ref, spec.key));
  }
};

// worker/application/connection-service.js
var ConnectionService = class {
  constructor({ generator, credentials }) {
    this.generator = generator;
    this.credentials = credentials;
  }
  async connect(key) {
    const validatedKey = requireBflKey(key);
    await this.generator.verify(validatedKey);
    await this.credentials.save(validatedKey);
    return { connected: true };
  }
  async disconnect() {
    await this.credentials.remove();
    return { connected: false };
  }
};

// worker/application/composition-service.js
var CompositionService = class {
  /** @param {import('./ports.js').Ports} ports */
  constructor(ports) {
    const access = new RecordAccess(ports);
    this.drafts = new DraftService(ports, access);
    this.generations = new GenerationService(ports, this.drafts, access);
    this.results = new ResultService(ports, access);
    this.previews = new PreviewService(ports, access);
    this.connection = new ConnectionService(ports);
    this.bulk = new BulkService(ports, access, this.drafts, this.generations);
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
  attachImage(id, input2) {
    return this.drafts.attachImage(id, input2);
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
    return this.bulk.deleteItem(ref);
  }
  generateBulk(ref, count) {
    return this.bulk.generate(ref, count);
  }
  bulkStatus(ref) {
    return this.bulk.status(ref);
  }
  pollBulk(ref, cursor) {
    return this.bulk.poll(ref, cursor);
  }
  deleteBulk(ref) {
    return this.bulk.delete(ref);
  }
  generate(ref) {
    return this.generations.generate(ref);
  }
  async poll(ref, timeout) {
    const state = await this.generations.poll(ref, timeout);
    await this.bulk.refreshMember(ref);
    return state;
  }
  async waitForGeneration(ref, seconds = 0) {
    const state = await this.generations.waitForGeneration(ref, seconds);
    await this.bulk.refreshMember(ref);
    return state;
  }
  preview(ref) {
    return this.previews.preview(ref);
  }
  image(ref, width, view) {
    return this.previews.image(ref, width, view);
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
  connect(key) {
    return this.connection.connect(key);
  }
  disconnect() {
    return this.connection.disconnect();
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
function imageExtension(mime) {
  return mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
}
function imageResponse(asset2) {
  return new Response(asset2.body, {
    headers: {
      "content-type": asset2.mime,
      "content-disposition": `attachment; filename="flux-composition.${imageExtension(asset2.mime)}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff"
    }
  });
}
async function previewImageResponse(asset2, conditional) {
  const etag = asset2.etag ? `"${asset2.etag}"` : void 0;
  const headers = {
    "content-type": asset2.mime,
    "cache-control": "private, no-cache",
    "content-disposition": `inline; filename="flux-preview.${imageExtension(asset2.mime)}"`,
    "x-content-type-options": "nosniff",
    ...etag ? { etag } : {}
  };
  if (etag && conditional?.split(",").some((value) => ["*", etag].includes(value.trim().replace(/^W\//, "")))) {
    if (asset2.body?.cancel) await asset2.body.cancel().catch(() => {
    });
    return new Response(null, { status: 304, headers });
  }
  return new Response(asset2.body, {
    headers: { ...headers, "content-length": String(asset2.size) }
  });
}
function errorResponse(error) {
  if (error instanceof PreviewUnavailableError || error?.code === "PREVIEW_UNAVAILABLE")
    return jsonResponse({ error: error.message }, 503);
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
function resultPage(template, ref, result, prompt = { text: "", source: "unavailable" }, image = { width: 1024, height: 1024 }) {
  const format = { "image/png": "PNG", "image/jpeg": "JPEG", "image/webp": "WebP" }[result.mime] || "image";
  const size = result.size_bytes >= 1048576 ? `${(result.size_bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.ceil(result.size_bytes / 1024))} KB`;
  const promptNote = {
    submitted: "The exact prompt submitted for this version, including Studio\u2019s reference labels and layout instructions.",
    reconstructed: "Reconstructed from this version\u2019s saved prompt and layout. Older versions did not store the final submitted text.",
    saved: "Saved prompt for this version. The final submitted text is unavailable for this older version.",
    unavailable: "This older version does not include a saved generation prompt."
  }[prompt.source];
  const base = `/image/${ref.draftId}/${ref.requestId}`;
  const ratio = image.width / image.height;
  const cap = `${image.width}px`;
  const mobile = `min(calc(100vw - 70px), ${(65 * ratio).toFixed(3)}vh, ${cap})`;
  const desktop = (rail) => `min(calc(min(calc(100vw - ${rail}px), 1320px) - clamp(28px, 4.2vw, 68px) - clamp(28px, 4.2vw, 68px) - 62px), ${(75 * ratio).toFixed(3)}vh, ${cap})`;
  const sizes = `(max-width: 760px) ${mobile}, (max-width: 1100px) ${desktop(195)}, ${desktop(224)}`;
  return privatePage(
    template.replaceAll("__RESULT_PATH__", `${ref.draftId}/${ref.requestId}`).replaceAll("__PREVIEW_SRC__", () => escapeText(previewImageUrl(base, 960))).replaceAll("__PREVIEW_SRCSET__", () => escapeText(previewSourceSet(base))).replaceAll("__PREVIEW_SIZES__", sizes).replaceAll("__IMAGE_WIDTH__", String(image.width)).replaceAll("__IMAGE_HEIGHT__", String(image.height)).replaceAll("__IMAGE_RATIO__", ratio.toFixed(6)).replaceAll("__FORMAT__", format).replaceAll("__SIZE__", size).replaceAll("__PROMPT_NOTE__", promptNote).replaceAll(
      "__PROMPT_TEXT__",
      () => escapeText(prompt.text || "No prompt available.")
    )
  );
}
function batchPage(template, ref) {
  const nonce = crypto.randomUUID();
  return privatePage(
    template.replaceAll("__BATCH_DRAFT__", ref.draftId).replaceAll("__BATCH_REQUEST__", ref.requestId).replaceAll("__NONCE__", nonce),
    { nonce }
  );
}

// worker/adapters/inbound/mcp-responses.js
function toolResponse(name, data) {
  const chunk = name === "compose_result_chunk";
  const summary = {
    ...data,
    ...data.kind === "bulk" ? { prompt_details: void 0 } : {},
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
  if (data.kind === "bulk" && data.view_url && !data.deleted)
    content.push({
      type: "resource_link",
      uri: data.view_url,
      name: "flux-generation-group",
      mimeType: "text/html",
      description: "Open this private generation group to preview and download each original image."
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
    "compose_generate_bulk",
    "Submit a user-requested group of 1\u201350 paid BFL images using one frozen draft snapshot. Starts at most three unsubmitted members per call. When submission_remaining is true, call again with the SAME draft_id, request_id and count. Each member has a stable ID; never replace a group ID after an uncertain response. Count is required from the user; each image may incur a BFL charge.",
    {
      draft_id: { type: "string" },
      request_id: { type: "string" },
      count: { type: "integer", minimum: 1, maximum: MAX_BULK_COUNT }
    }
  ],
  [
    "compose_bulk_status",
    "Read one saved generation group, progress counts and ordered member IDs without contacting BFL or submitting anything. Returns its single Studio group detail URL.",
    { draft_id: { type: "string" }, request_id: { type: "string" } }
  ],
  [
    "compose_poll_bulk",
    "Check up to three already-submitted members of a group. Never submits or charges. Continue with next_poll_cursor while polling.continue_polling is true. Queued slots require compose_generate_bulk with the original count and IDs. Deliver the group view_url.",
    {
      draft_id: { type: "string" },
      request_id: { type: "string" },
      poll_cursor: { type: "integer", minimum: 0, maximum: MAX_BULK_COUNT - 1 }
    }
  ],
  [
    "compose_delete_bulk",
    "Delete a user-selected generation group and all its saved member images/history. Reserves all member IDs, including unsubmitted slots, to prevent future submission on retry. Does not cancel or refund provider jobs. Preserves drafts/references.",
    { draft_id: { type: "string" }, request_id: { type: "string" } }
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
        (x) => !(name === "compose_open") && !(name === "compose_attach_image" && ["reference_key", "purpose"].includes(x)) && !(name === "compose_poll" && x === "wait_seconds") && !(name === "compose_poll_bulk" && x === "poll_cursor") && !(["compose_history", "compose_generations"].includes(name) && x === "cursor") && !(name === "compose_update" && ["prompt", "choices", "outfits", "boxes", "resolution"].includes(x))
      )
    },
    annotations: {
      readOnlyHint: [
        "compose_generations",
        "compose_bulk_status",
        "compose_open",
        "compose_status",
        "compose_read",
        "compose_history",
        "compose_result",
        "compose_result_chunk"
      ].includes(name),
      destructiveHint: ["compose_delete_generation", "compose_delete_bulk"].includes(
        name
      ),
      ...["compose_delete_generation", "compose_delete_bulk"].includes(name) ? { idempotentHint: true } : {},
      openWorldHint: ["compose_generate", "compose_generate_bulk"].includes(name)
    },
    ...name === "compose_attach_image" ? { _meta: { "openai/fileParams": ["file"] } } : {}
  }));
}

// worker/adapters/inbound/tool-router.js
async function invokeTool(service, name, args = {}) {
  const generationRef2 = () => new GenerationRef(args.draft_id, args.request_id);
  const routes = {
    compose_open: () => service.status(args.draft_id),
    compose_status: () => service.status(),
    compose_create: () => service.create(),
    compose_generations: () => service.listGenerations(args.cursor),
    compose_delete_generation: () => service.deleteGeneration(generationRef2()),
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
    compose_generate_bulk: () => service.generateBulk(generationRef2(), args.count),
    compose_bulk_status: () => service.bulkStatus(generationRef2()),
    compose_poll_bulk: () => service.pollBulk(generationRef2(), args.poll_cursor),
    compose_delete_bulk: () => service.deleteBulk(generationRef2()),
    compose_generate: () => service.generate(generationRef2()),
    compose_poll: () => service.waitForGeneration(generationRef2(), args.wait_seconds),
    compose_result: () => service.result(generationRef2()),
    compose_result_chunk: () => service.resultChunk(generationRef2(), args.offset)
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
function generationLinks(item, origin, draftId, view = "gallery") {
  const id = item.request_id;
  const ready = item.kind === "bulk" ? item.cover_request_id : item.status === "Ready" ? id : null;
  return {
    ...item,
    draft_id: draftId,
    ...item.kind === "bulk" ? { view_url: `${origin}/batches/${draftId}/${id}` } : item.status === "Ready" && view === "gallery" ? { view_url: `${origin}/results/${draftId}/${id}` } : {},
    ...ready ? {
      image_url: previewImageUrl(
        `${origin}/image/${draftId}/${ready}`,
        view === "gallery" ? 480 : 960,
        view
      )
    } : {}
  };
}
async function present(data, origin) {
  const output = { ...data };
  delete output.submitted_prompt;
  if ("connected" in output && output.drafts) {
    output.setup_url = origin + "/connect";
    output.gallery_url = origin + "/generations";
  }
  if (output.generations)
    output.generations = output.generations.map(
      (item) => generationLinks(item, origin, item.draft_id || output.draft_id)
    );
  if (output.kind === "bulk") {
    output.view_url = `${origin}/batches/${output.draft_id}/${output.request_id}`;
    if (output.items)
      output.items = output.items.map((item) => ({
        ...generationLinks(item, origin, item.draft_id, "detail"),
        ...item.status === "Ready" ? { download_url: `${origin}/download/${item.draft_id}/${item.request_id}` } : {}
      }));
  }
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
function generationRef(url) {
  const parts = url.pathname.split("/");
  requireDownloadPath(parts);
  return new GenerationRef(parts[2], parts[3]);
}
async function downloadRoute(request, url, service) {
  requireRequestMethod(request, "GET");
  const asset2 = await service().download(generationRef(url));
  requireDownloadAsset(asset2);
  return imageResponse(asset2);
}
async function imageRoute(request, url, service) {
  requireRequestMethod(request, "GET");
  const asset2 = await service().image(
    generationRef(url),
    url.searchParams.get("width") ?? void 0,
    url.searchParams.get("view") ?? void 0
  );
  return previewImageResponse(asset2, request.headers.get("if-none-match"));
}
async function resultRoute(request, url, service, template) {
  requireRequestMethod(request, "GET");
  const ref = generationRef(url);
  const { result, prompt_details, image_dimensions } = await service().preview(ref);
  return resultPage(template, ref, result, prompt_details, image_dimensions);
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
function createHttpHandler({
  serviceFor,
  html,
  resultHtml,
  galleryHtml,
  batchHtml
}) {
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
      if (url.pathname.startsWith("/batches/")) {
        requireRequestMethod(request, "GET");
        const ref = generationRef(url);
        await service().bulkStatus(ref);
        return batchPage(batchHtml, ref);
      }
      if (url.pathname.startsWith("/results/"))
        return await resultRoute(request, url, service, resultHtml);
      if (url.pathname.startsWith("/image/"))
        return await imageRoute(request, url, service);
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

// worker/adapters/outbound/r2/user-storage.js
var UserStorage = class {
  #bucket;
  #root;
  constructor(bucket, userId) {
    this.#bucket = bucket;
    this.#root = `users/${identifier(userId)}/`;
  }
  key(path) {
    return this.#root + path;
  }
  async blob(path, options2) {
    return this.#bucket.get(this.key(path), options2);
  }
  async metadata(path) {
    return this.#bucket.head(this.key(path));
  }
  async putBlob(path, image) {
    await this.#bucket.put(this.key(path), image.data, {
      httpMetadata: { contentType: image.mime }
    });
  }
  async remove(path) {
    await this.#bucket.delete(this.key(path));
  }
  async read(path) {
    const object = await this.#bucket.get(this.key(path));
    return object ? object.json() : null;
  }
  async write(path, value, options2) {
    return this.#bucket.put(this.key(path), JSON.stringify(value), {
      httpMetadata: { contentType: "application/json" },
      ...options2
    });
  }
  async removePrefix(path) {
    let cursor;
    do {
      const page = await this.#bucket.list({
        prefix: this.key(path),
        limit: 100,
        ...cursor ? { cursor } : {}
      });
      await Promise.all(page.objects.map((object) => this.#bucket.delete(object.key)));
      cursor = page.truncated ? page.cursor : null;
    } while (cursor);
  }
  async list(path, options2) {
    const page = await this.#bucket.list({ prefix: this.key(path), ...options2 });
    return {
      items: (await Promise.all(
        page.objects.map(
          async (object) => (await this.#bucket.get(object.key))?.json()
        )
      )).filter(Boolean),
      cursor: page.truncated ? page.cursor : null
    };
  }
};

// worker/adapters/outbound/r2/compositions.js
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

// worker/adapters/outbound/r2/generations.js
var R2Generations = class {
  constructor(storage) {
    this.storage = storage;
  }
  path(ref) {
    return `jobs/${ref.draftId}/${ref.requestId}`;
  }
  async get(ref) {
    const record = await this.storage.read(this.path(ref));
    return record ? record.kind === "bulk" ? new BulkGeneration(record) : new Generation(record) : null;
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
      items: page.items.filter((record) => record.status !== "Deleted" && !record.batch_id).map(
        (record) => record.kind === "bulk" ? new BulkGeneration(record) : new Generation(record)
      ),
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

// worker/adapters/outbound/r2/asset.js
function asset(object) {
  return object ? {
    mime: object.httpMetadata.contentType,
    etag: object.etag,
    size: object.size,
    body: object.body,
    readBytes: async () => new Uint8Array(await object.arrayBuffer())
  } : null;
}

// worker/adapters/outbound/r2/images.js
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

// worker/adapters/outbound/r2/results.js
var R2Results = class {
  constructor(storage) {
    this.storage = storage;
  }
  path(ref) {
    return `results/${ref.draftId}/${ref.requestId}`;
  }
  async lookup(method, ref, options2) {
    return await this.storage[method](this.path(ref), options2) || await this.storage[method](`results/${ref.requestId}`, options2);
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
  previewPrefix(ref) {
    return `previews/${ref.draftId}/${ref.requestId}/`;
  }
  async getPreview(ref, key) {
    return asset(await this.storage.blob(this.previewPrefix(ref) + key));
  }
  async putPreview(ref, key, image) {
    await this.storage.putBlob(this.previewPrefix(ref) + key, image);
  }
  async previewInfo(ref, version) {
    return this.storage.read(this.previewPrefix(ref) + version + "/info");
  }
  async savePreviewInfo(ref, version, value) {
    await this.storage.write(this.previewPrefix(ref) + version + "/info", value);
  }
  async removePreviews(ref) {
    await this.storage.removePrefix(this.previewPrefix(ref));
  }
  async remove(ref) {
    await this.removePreviews(ref);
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

// worker/adapters/outbound/r2-storage.js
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
  async request(url, options2 = {}) {
    const response = await this.fetcher(url, { ...options2, redirect: "manual" });
    requireNoBflRedirect(response);
    return response;
  }
  async verify(key) {
    const response = await this.request("https://api.bfl.ai/v1/credits", {
      headers: { "x-key": key }
    });
    requireAcceptedBflKey(response);
  }
  async submit({ prompt, images: images2, resolution = DEFAULT_RESOLUTION }, key) {
    requireResolution(resolution);
    const encodedImages = [];
    for (const image of Object.values(images2))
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
    const sample2 = new URL(result.result.sample);
    return sample2.protocol === "https:" && !sample2.username && !sample2.password ? sample2.href : null;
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
  const mime = png.every((byte6, i) => data[i] === byte6) ? "image/png" : data[0] === 255 && data[1] === 216 && data[2] === 255 ? "image/jpeg" : null;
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

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/abort.js
var throwIfAborted = (signal) => {
  signal?.throwIfAborted();
};
function combineAbortSignals(first, second) {
  if (first === void 0)
    return second;
  if (second === void 0 || first === second)
    return first;
  return AbortSignal.any([first, second]);
}

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/accelerator.js
var isConfiguration = (registration) => "codecs" in registration;
var resolveCodecRegistration = (registration) => {
  if (!isConfiguration(registration))
    return [...registration];
  const codecs = [...registration.codecs];
  const acceleratorIds = /* @__PURE__ */ new Set();
  for (const accelerator of registration.accelerators ?? []) {
    if (acceleratorIds.has(accelerator.id)) {
      throw new Error(`Accelerator already registered: ${accelerator.id}`);
    }
    acceleratorIds.add(accelerator.id);
    const index = codecs.findIndex((codec) => codec.format === accelerator.format);
    const reference = codecs[index];
    if (index < 0 || !reference) {
      throw new Error(`Accelerator ${accelerator.id} requires a registered ${accelerator.format} codec`);
    }
    const accelerated = accelerator.accelerate(reference);
    if (accelerated.format !== reference.format) {
      throw new Error(`Accelerator ${accelerator.id} changed codec format ${reference.format} to ${accelerated.format}`);
    }
    codecs[index] = accelerated;
  }
  return codecs;
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/errors.js
var ImageError = class extends Error {
  code;
  constructor(code, message, options2) {
    super(message, options2);
    this.name = "ImageError";
    this.code = code;
  }
};
var invalidInput = (message) => new ImageError("INVALID_INPUT", message);
var limitExceeded = (message) => new ImageError("LIMIT_EXCEEDED", message);
var truncatedInput = (message) => new ImageError("TRUNCATED_INPUT", message);
var unsupportedFormat = (message) => new ImageError("UNSUPPORTED_FORMAT", message);
var unsupportedOperation = (message) => new ImageError("UNSUPPORTED_OPERATION", message);

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/input-format.js
var magicFormats = [
  { name: "PNG", registeredFormat: "png", signatures: [[137, 80, 78, 71, 13, 10, 26, 10]] },
  { name: "JPEG", registeredFormat: "jpeg", signatures: [[255, 216, 255]] },
  {
    name: "GIF",
    registeredFormat: "gif",
    signatures: [
      [71, 73, 70, 56, 55, 97],
      [71, 73, 70, 56, 57, 97]
    ]
  },
  { name: "BMP", registeredFormat: "bmp", signatures: [[66, 77]] },
  {
    name: "Radiance HDR",
    registeredFormat: "hdr",
    signatures: [
      [35, 63, 82, 65, 68, 73, 65, 78, 67, 69],
      [35, 63, 82, 71, 66, 69]
    ]
  },
  { name: "QOI", registeredFormat: "qoi", signatures: [[113, 111, 105, 102]] },
  {
    name: "Netpbm",
    registeredFormat: "netpbm",
    signatures: [
      [80, 49],
      [80, 50],
      [80, 51],
      [80, 52],
      [80, 53],
      [80, 54],
      [80, 55],
      [80, 70],
      [80, 102]
    ]
  },
  {
    name: "TIFF",
    registeredFormat: "tiff",
    signatures: [
      [73, 73, 42, 0],
      [77, 77, 0, 42]
    ]
  },
  {
    name: "BigTIFF",
    signatures: [
      [73, 73, 43, 0, 8, 0, 0, 0],
      [77, 77, 0, 43, 0, 8, 0, 0]
    ]
  },
  { name: "PDF", signatures: [[37, 80, 68, 70, 45]] },
  { name: "ICO", registeredFormat: "ico", signatures: [[0, 0, 1, 0]] },
  { name: "CUR", signatures: [[0, 0, 2, 0]] },
  { name: "JPEG XL codestream", signatures: [[255, 10]] },
  {
    name: "JPEG XL container",
    signatures: [[0, 0, 0, 12, 74, 88, 76, 32, 13, 10, 135, 10]]
  },
  {
    name: "JPEG 2000 container",
    registeredFormat: "jp2",
    signatures: [[0, 0, 0, 12, 106, 80, 32, 32, 13, 10, 135, 10]]
  },
  { name: "JPEG 2000 codestream", signatures: [[255, 79, 255, 81]] },
  { name: "WebP", registeredFormat: "webp", signatures: [[82, 73, 70, 70]] }
];
var startsWith = (data, signature3, offset = 0) => {
  if (offset < 0 || offset + signature3.length > data.byteLength)
    return false;
  for (let index = 0; index < signature3.length; index += 1) {
    if (data[offset + index] !== signature3[index])
      return false;
  }
  return true;
};
var svgFormat = (data) => {
  let offset = startsWith(data, [239, 187, 191]) ? 3 : 0;
  while (offset < data.byteLength) {
    const value = data[offset];
    if (value !== 9 && value !== 10 && value !== 13 && value !== 32)
      break;
    offset += 1;
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(data.subarray(offset)).toLowerCase();
  let element = 0;
  const skipWhitespace = () => {
    while (text[element] === " " || text[element] === "	" || text[element] === "\r" || text[element] === "\n") {
      element += 1;
    }
  };
  skipWhitespace();
  while (element < text.length) {
    if (text.startsWith("<?", element)) {
      const end = text.indexOf("?>", element + 2);
      if (end < 0)
        return void 0;
      element = end + 2;
      skipWhitespace();
      continue;
    }
    if (text.startsWith("<!--", element)) {
      const end = text.indexOf("-->", element + 4);
      if (end < 0)
        return void 0;
      element = end + 3;
      skipWhitespace();
      continue;
    }
    if (text.startsWith("<!doctype", element)) {
      let end = element + 9;
      let quote;
      let subsetDepth = 0;
      for (; end < text.length; end += 1) {
        const character = text[end];
        if (quote) {
          if (character === quote)
            quote = void 0;
        } else if (character === '"' || character === "'")
          quote = character;
        else if (character === "[")
          subsetDepth += 1;
        else if (character === "]")
          subsetDepth = Math.max(0, subsetDepth - 1);
        else if (character === ">" && subsetDepth === 0)
          break;
      }
      if (end >= text.length)
        return void 0;
      element = end + 1;
      skipWhitespace();
      continue;
    }
    break;
  }
  if (!text.startsWith("<svg", element))
    return void 0;
  const terminator = text[element + 4];
  return terminator === ">" || terminator === "/" || terminator === " " || terminator === "	" || terminator === "\r" || terminator === "\n" ? { name: "SVG" } : void 0;
};
var isWebp = (data) => startsWith(data, [82, 73, 70, 70]) && startsWith(data, [87, 69, 66, 80], 8);
var uint32BigEndian = (data, offset) => (data[offset] ?? 0) * 16777216 + (data[offset + 1] ?? 0) * 65536 + (data[offset + 2] ?? 0) * 256 + (data[offset + 3] ?? 0) >>> 0;
var fourCharacters = (data, offset) => String.fromCharCode(data[offset] ?? 0, data[offset + 1] ?? 0, data[offset + 2] ?? 0, data[offset + 3] ?? 0);
var isobmffBrands = (data) => {
  if (data.byteLength < 16 || fourCharacters(data, 4) !== "ftyp")
    return [];
  const size32 = uint32BigEndian(data, 0);
  let contentOffset = 8;
  let declaredSize = size32 === 0 ? data.byteLength : size32;
  if (size32 === 1) {
    if (data.byteLength < 24)
      return [];
    const high = uint32BigEndian(data, 8);
    const low = uint32BigEndian(data, 12);
    const extended = BigInt(high) * 0x100000000n + BigInt(low);
    if (extended > BigInt(Number.MAX_SAFE_INTEGER))
      return [];
    declaredSize = Number(extended);
    contentOffset = 16;
  }
  const end = Math.min(data.byteLength, declaredSize);
  if (declaredSize < contentOffset + 8 || (end - contentOffset) % 4 !== 0)
    return [];
  const brands = [fourCharacters(data, contentOffset)];
  for (let offset = contentOffset + 8; offset + 4 <= end; offset += 4) {
    brands.push(fourCharacters(data, offset));
  }
  return brands;
};
var isobmffFormat = (data) => {
  const brands = isobmffBrands(data);
  if (brands.some((brand) => brand === "avif" || brand === "avis")) {
    return { name: "AVIF", registeredFormat: "avif" };
  }
  const heifBrands = /* @__PURE__ */ new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"]);
  return brands.some((brand) => heifBrands.has(brand)) ? { name: "HEIF/HEIC", registeredFormat: "heif" } : void 0;
};
var prefixedJpeg = (data) => {
  const maximumOffset = Math.min(16, data.byteLength - 3);
  for (let offset = 1; offset <= maximumOffset; offset += 1) {
    if (!startsWith(data, [255, 216, 255], offset))
      continue;
    return {
      name: "JPEG",
      registeredFormat: "jpeg",
      malformedMessage: `JPEG SOI marker starts at byte ${offset}; leading data is invalid`
    };
  }
  return void 0;
};
var tgaFormat = (data) => {
  if (data.byteLength < 18)
    return void 0;
  const colorMapType = data[1] ?? 0;
  const imageType = data[2] ?? 0;
  const colorMapDepth = data[7] ?? 0;
  const width = (data[12] ?? 0) | (data[13] ?? 0) << 8;
  const height = (data[14] ?? 0) | (data[15] ?? 0) << 8;
  const pixelDepth = data[16] ?? 0;
  const knownType = imageType === 1 || imageType === 2 || imageType === 3 || imageType === 9 || imageType === 10 || imageType === 11;
  const validDepth = imageType === 1 || imageType === 9 ? pixelDepth === 8 || pixelDepth === 16 : imageType === 3 || imageType === 11 ? pixelDepth === 8 || pixelDepth === 16 : pixelDepth === 15 || pixelDepth === 16 || pixelDepth === 24 || pixelDepth === 32;
  const validMap = colorMapType === 0 || colorMapType === 1 && (colorMapDepth === 15 || colorMapDepth === 16 || colorMapDepth === 24 || colorMapDepth === 32);
  return knownType && validDepth && validMap && width > 0 && height > 0 ? { name: "TGA", registeredFormat: "tga" } : void 0;
};
var recognizeInputFormat = (data) => {
  for (const format of magicFormats) {
    if (!format.signatures.some((signature3) => startsWith(data, signature3)))
      continue;
    if (format.name === "WebP" && !isWebp(data))
      continue;
    return format;
  }
  return isobmffFormat(data) ?? prefixedJpeg(data) ?? tgaFormat(data) ?? svgFormat(data);
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codec.js
var baseProbeBytes = 32;
var diagnosticProbeBytes = 1024;
var maximumFtypProbeBytes = 65536;
var probeByte = (data, offset) => data[offset] ?? 0;
var probeUint32 = (data, offset) => probeByte(data, offset) * 16777216 + probeByte(data, offset + 1) * 65536 + probeByte(data, offset + 2) * 256 + probeByte(data, offset + 3) >>> 0;
var ftypProbeLength = (header, sourceSize) => {
  if (header.byteLength < 8 || probeByte(header, 4) !== 102 || probeByte(header, 5) !== 116 || probeByte(header, 6) !== 121 || probeByte(header, 7) !== 112) {
    return header.byteLength;
  }
  const size32 = probeUint32(header, 0);
  let declaredSize = size32;
  if (size32 === 0)
    declaredSize = sourceSize;
  else if (size32 === 1) {
    if (header.byteLength < 16)
      return header.byteLength;
    const high = probeUint32(header, 8);
    const low = probeUint32(header, 12);
    const extended = BigInt(high) * 0x100000000n + BigInt(low);
    declaredSize = extended > BigInt(Number.MAX_SAFE_INTEGER) ? maximumFtypProbeBytes : Number(extended);
  }
  if (declaredSize < 16)
    return header.byteLength;
  return Math.min(sourceSize, declaredSize, maximumFtypProbeBytes);
};
var CodecRegistry = class {
  #codecs = [];
  constructor(codecs = []) {
    for (const codec of codecs)
      this.register(codec);
  }
  register(codec) {
    if (this.#codecs.some((candidate) => candidate.format === codec.format)) {
      throw new Error(`Codec already registered for format: ${codec.format}`);
    }
    this.#codecs.push(codec);
    return this;
  }
  get(format) {
    return this.#codecs.find((codec) => codec.format === format);
  }
  formats() {
    return this.#codecs.map((codec) => codec.format);
  }
  async detect(source, options2 = {}) {
    const initialProbeLength = Math.min(source.size, this.#codecs.reduce((maximum, codec2) => Math.max(maximum, codec2.minimumBytes), baseProbeBytes));
    let header = await source.read(0, initialProbeLength, options2);
    const expandedProbeLength = ftypProbeLength(header, source.size);
    if (expandedProbeLength > header.byteLength) {
      header = await source.read(0, expandedProbeLength, options2);
    }
    const codec = this.#codecs.find((candidate) => header.byteLength >= candidate.minimumBytes && candidate.detect(header));
    if (!codec) {
      const diagnosticLength = Math.min(source.size, diagnosticProbeBytes);
      const diagnostic = header.byteLength >= diagnosticLength ? header : await source.read(0, diagnosticLength, options2);
      const recognized = recognizeInputFormat(diagnostic);
      if (!recognized)
        throw unsupportedFormat("Input format is not recognized");
      if (recognized.malformedMessage)
        throw invalidInput(recognized.malformedMessage);
      if (!recognized.registeredFormat) {
        throw unsupportedOperation(`${recognized.name} input was recognized, but decoding is not implemented`);
      }
      if (!this.get(recognized.registeredFormat)) {
        throw unsupportedFormat(`${recognized.name} input was recognized, but its codec is not registered`);
      }
      throw invalidInput(`${recognized.name} input was recognized, but the registered codec rejected its header`);
    }
    return codec;
  }
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/crop.js
var channels = (format) => {
  if (format === "gray8")
    return 1;
  if (format === "rgb8")
    return 3;
  if (format === "rgba8")
    return 4;
  throw invalidInput(`Crop does not support ${format} pixels`);
};
var croppedBlocks = async function* (input2, sourceWidth, sourceHeight, format, crop) {
  const channelCount = channels(format);
  const sourceStride = sourceWidth * channelCount;
  const outputStride = crop.width * channelCount;
  let expectedY = 0;
  let outputY = 0;
  for await (const block of input2) {
    if (block.x !== 0 || block.y !== expectedY || block.width !== sourceWidth || block.height < 1 || block.format !== format || block.stride < sourceStride || block.data.byteLength < block.stride * (block.height - 1) + sourceStride) {
      throw invalidInput("Crop requires ordered, full-width pixel blocks");
    }
    const firstRow = Math.max(crop.y, block.y);
    const lastRow = Math.min(crop.y + crop.height, block.y + block.height);
    if (firstRow < lastRow) {
      const height = lastRow - firstRow;
      const data = new Uint8Array(outputStride * height);
      for (let row = 0; row < height; row += 1) {
        const sourceRow = firstRow - block.y + row;
        const start = sourceRow * block.stride + crop.x * channelCount;
        data.set(block.data.subarray(start, start + outputStride), row * outputStride);
      }
      yield {
        x: 0,
        y: outputY,
        width: crop.width,
        height,
        stride: outputStride,
        format,
        data
      };
      outputY += height;
    }
    expectedY += block.height;
  }
  if (expectedY !== sourceHeight || outputY !== crop.height) {
    throw invalidInput(`Crop received ${expectedY} of ${sourceHeight} source rows and produced ${outputY} of ${crop.height}`);
  }
};
var cropPixelBlocks = (input2, sourceWidth, sourceHeight, format, crop) => {
  if (crop.x === 0 && crop.y === 0 && crop.width === sourceWidth && crop.height === sourceHeight) {
    return input2;
  }
  return croppedBlocks(input2, sourceWidth, sourceHeight, format, crop);
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/limits.js
var defaultImageLimits = Object.freeze({
  maxWidth: 1e5,
  maxHeight: 1e5,
  maxPixels: 268435456,
  maxInputBytes: 134217728,
  maxFrames: 1e3,
  maxDecodedBytes: 1073741824
});
var positiveInteger = (name, value) => {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw invalidInput(`${name} must be a positive safe integer`);
  }
  return value;
};
var resolveLimits = (options2 = {}) => {
  return Object.freeze({
    maxWidth: positiveInteger("maxWidth", options2.maxWidth ?? defaultImageLimits.maxWidth),
    maxHeight: positiveInteger("maxHeight", options2.maxHeight ?? defaultImageLimits.maxHeight),
    maxPixels: positiveInteger("maxPixels", options2.maxPixels ?? defaultImageLimits.maxPixels),
    maxInputBytes: positiveInteger("maxInputBytes", options2.maxInputBytes ?? defaultImageLimits.maxInputBytes),
    maxFrames: positiveInteger("maxFrames", options2.maxFrames ?? defaultImageLimits.maxFrames),
    maxDecodedBytes: positiveInteger("maxDecodedBytes", options2.maxDecodedBytes ?? defaultImageLimits.maxDecodedBytes)
  });
};
var validateInputSize = (size, limits2) => {
  if (!Number.isSafeInteger(size) || size < 0)
    throw invalidInput("Input size is invalid");
  if (size > limits2.maxInputBytes) {
    throw limitExceeded(`Input is ${size} bytes; maxInputBytes is ${limits2.maxInputBytes}`);
  }
};
var validateImageDimensions = (width, height, frames, limits2, decodedBytesPerPixel = 4) => {
  if (!Number.isSafeInteger(decodedBytesPerPixel) || decodedBytesPerPixel < 1) {
    throw invalidInput("Decoded bytes per pixel must be a positive safe integer");
  }
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw invalidInput(`Invalid image dimensions: ${width}x${height}`);
  }
  if (width > limits2.maxWidth) {
    throw limitExceeded(`Image width ${width} exceeds maxWidth ${limits2.maxWidth}`);
  }
  if (height > limits2.maxHeight) {
    throw limitExceeded(`Image height ${height} exceeds maxHeight ${limits2.maxHeight}`);
  }
  if (!Number.isInteger(frames) || frames < 1)
    throw invalidInput(`Invalid frame count: ${frames}`);
  if (frames > limits2.maxFrames) {
    throw limitExceeded(`Image frame count ${frames} exceeds maxFrames ${limits2.maxFrames}`);
  }
  const pixels = BigInt(width) * BigInt(height);
  if (pixels > BigInt(limits2.maxPixels)) {
    throw limitExceeded(`Image has ${pixels} pixels; maxPixels is ${limits2.maxPixels}`);
  }
  const decodedBytes = pixels * BigInt(decodedBytesPerPixel);
  if (decodedBytes > BigInt(limits2.maxDecodedBytes)) {
    throw limitExceeded(`Worst-case decoded size is ${decodedBytes} bytes; maxDecodedBytes is ${limits2.maxDecodedBytes}`);
  }
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/metadata.js
var read16 = (data, offset, littleEndian) => {
  const first = data[offset];
  const second = data[offset + 1];
  if (first === void 0 || second === void 0)
    return void 0;
  return littleEndian ? first + second * 256 : first * 256 + second;
};
var read32 = (data, offset, littleEndian) => {
  const first = read16(data, offset, littleEndian);
  const second = read16(data, offset + 2, littleEndian);
  if (first === void 0 || second === void 0)
    return void 0;
  return littleEndian ? first + second * 65536 : first * 65536 + second;
};
var normalizeExifOrientation = (exif) => {
  const output = Uint8Array.from(exif);
  const littleEndian = output[0] === 73 && output[1] === 73;
  const bigEndian = output[0] === 77 && output[1] === 77;
  if (!littleEndian && !bigEndian)
    throw invalidInput("Preserved EXIF byte order is invalid");
  if (read16(output, 2, littleEndian) !== 42)
    throw invalidInput("Preserved EXIF TIFF header is invalid");
  const relativeIfd = read32(output, 4, littleEndian);
  if (relativeIfd === void 0 || relativeIfd + 2 > output.byteLength)
    throw invalidInput("Preserved EXIF IFD is out of bounds");
  const entries = read16(output, relativeIfd, littleEndian);
  if (entries === void 0 || entries > 4096)
    throw invalidInput("Preserved EXIF IFD entry count is invalid");
  for (let index = 0; index < entries; index += 1) {
    const entry = relativeIfd + 2 + index * 12;
    if (entry + 12 > output.byteLength)
      throw invalidInput("Preserved EXIF IFD is truncated");
    if (read16(output, entry, littleEndian) !== 274 || read16(output, entry + 2, littleEndian) !== 3 || read32(output, entry + 4, littleEndian) !== 1) {
      continue;
    }
    if (littleEndian) {
      output[entry + 8] = 1;
      output[entry + 9] = 0;
    } else {
      output[entry + 8] = 0;
      output[entry + 9] = 1;
    }
    return output;
  }
  return output;
};
var iccColorSpace = (profile) => {
  if (profile.byteLength < 20)
    throw invalidInput("Preserved ICC profile is truncated");
  const signature3 = String.fromCharCode(profile[16] ?? 0, profile[17] ?? 0, profile[18] ?? 0, profile[19] ?? 0);
  if (signature3 === "GRAY")
    return "gray";
  if (signature3 === "RGB ")
    return "rgb";
  return "other";
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/orient.js
var channels2 = (format) => {
  if (format === "gray8")
    return 1;
  if (format === "rgb8")
    return 3;
  if (format === "rgba8")
    return 4;
  throw invalidInput(`Orientation does not support ${format} pixels`);
};
var tileSize = 32;
var temporaryStorageError = (operation, error) => {
  if (error instanceof ImageError)
    return error;
  const code = error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : void 0;
  const capacityError = code === "ENOSPC" || code === "EDQUOT" || code === "EFBIG";
  return new ImageError(capacityError ? "LIMIT_EXCEEDED" : "UNSUPPORTED_OPERATION", `Auto-orient temporary storage ${operation} failed${code ? ` (${code})` : ""}`, { cause: error });
};
var sourcePixel = (x, y, width, height, orientation) => {
  if (orientation === 2)
    return y * width + width - 1 - x;
  if (orientation === 3)
    return (height - 1 - y) * width + width - 1 - x;
  if (orientation === 4)
    return (height - 1 - y) * width + x;
  if (orientation === 5)
    return x * width + y;
  if (orientation === 6)
    return (height - 1 - x) * width + y;
  if (orientation === 7)
    return (height - 1 - x) * width + width - 1 - y;
  if (orientation === 8)
    return x * width + width - 1 - y;
  return y * width + x;
};
var writeAll = async (store, data, position) => {
  try {
    await store.write(position, data);
  } catch (error) {
    throw temporaryStorageError("write", error);
  }
};
var readAll = async (store, data, position) => {
  try {
    await store.read(position, data);
  } catch (error) {
    throw temporaryStorageError("read", error);
  }
};
var flipHorizontal = async function* (blocks, width, height, format) {
  const channelCount = channels2(format);
  const stride = width * channelCount;
  let receivedRows = 0;
  for await (const block of blocks) {
    if (block.x !== 0 || block.y !== receivedRows || block.width !== width || block.height < 1 || block.y + block.height > height || block.format !== format || block.stride < stride || block.data.byteLength < block.stride * (block.height - 1) + stride) {
      throw invalidInput("Orientation requires ordered, full-width pixel blocks");
    }
    const data = new Uint8Array(stride * block.height);
    for (let row = 0; row < block.height; row += 1) {
      for (let x = 0; x < width; x += 1) {
        const sourceOffset = row * block.stride + (width - 1 - x) * channelCount;
        const outputOffset = row * stride + x * channelCount;
        for (let channel3 = 0; channel3 < channelCount; channel3 += 1) {
          data[outputOffset + channel3] = block.data[sourceOffset + channel3] ?? 0;
        }
      }
    }
    yield { x: 0, y: block.y, width, height: block.height, stride, format, data };
    receivedRows += block.height;
  }
  if (receivedRows !== height) {
    throw truncatedInput(`Orientation received ${receivedRows} of ${height} rows`);
  }
};
var spoolTiles = async (store, blocks, width, height, format, channelCount) => {
  const stride = width * channelCount;
  const tileStride = tileSize * channelCount;
  const tileBytes = tileStride * tileSize;
  const tilesAcross = Math.ceil(width / tileSize);
  const tileRow = new Uint8Array(tilesAcross * tileBytes);
  let receivedRows = 0;
  let tileY = 0;
  for await (const block of blocks) {
    if (block.x !== 0 || block.y !== receivedRows || block.width !== width || block.height < 1 || block.y + block.height > height || block.format !== format || block.stride < stride || block.data.byteLength < block.stride * (block.height - 1) + stride) {
      throw invalidInput("Orientation requires ordered, full-width pixel blocks");
    }
    for (let row = 0; row < block.height; row += 1) {
      const tileRowY = receivedRows % tileSize;
      for (let tileX = 0; tileX < tilesAcross; tileX += 1) {
        const sourceX = tileX * tileSize;
        const pixels = Math.min(tileSize, width - sourceX);
        const sourceOffset = row * block.stride + sourceX * channelCount;
        const targetOffset = tileX * tileBytes + tileRowY * tileStride;
        tileRow.set(block.data.subarray(sourceOffset, sourceOffset + pixels * channelCount), targetOffset);
      }
      receivedRows += 1;
      if (receivedRows % tileSize === 0) {
        await writeAll(store, tileRow, tileY * tileRow.byteLength);
        tileRow.fill(0);
        tileY += 1;
      }
    }
  }
  if (receivedRows !== height) {
    throw truncatedInput(`Orientation received ${receivedRows} of ${height} rows`);
  }
  if (receivedRows % tileSize !== 0)
    await writeAll(store, tileRow, tileY * tileRow.byteLength);
  return { tilesAcross, tileBytes };
};
var orientedBlocks = async function* (blocks, width, height, format, orientation, runtime) {
  const channelCount = channels2(format);
  const outputWidth = orientation >= 5 ? height : width;
  const outputHeight = orientation >= 5 ? width : height;
  const outputStride = outputWidth * channelCount;
  const tilesAcross = Math.ceil(width / tileSize);
  const tileRows = Math.ceil(height / tileSize);
  const tileBytes = tileSize * tileSize * channelCount;
  let store;
  let operationFailed = false;
  let operationError;
  let cleanupError;
  try {
    try {
      store = await runtime.createTemporaryStore({
        expectedBytes: tilesAcross * tileRows * tileBytes,
        prefix: "purejsimage-orient-"
      });
    } catch (error) {
      throw temporaryStorageError("setup", error);
    }
    const spooled = await spoolTiles(store, blocks, width, height, format, channelCount);
    for (let outputY = 0; outputY < outputHeight; outputY += tileSize) {
      const blockHeight = Math.min(tileSize, outputHeight - outputY);
      const data = new Uint8Array(outputStride * blockHeight);
      const cachedTiles = /* @__PURE__ */ new Map();
      for (let row = 0; row < blockHeight; row += 1) {
        for (let x = 0; x < outputWidth; x += 1) {
          const pixel = sourcePixel(x, outputY + row, width, height, orientation);
          const sourceX = pixel % width;
          const sourceY = Math.floor(pixel / width);
          const tileIndex = Math.floor(sourceY / tileSize) * tilesAcross + Math.floor(sourceX / tileSize);
          let tile = cachedTiles.get(tileIndex);
          if (!tile) {
            tile = new Uint8Array(spooled.tileBytes);
            await readAll(store, tile, tileIndex * spooled.tileBytes);
            cachedTiles.set(tileIndex, tile);
          }
          const sourceOffset = (sourceY % tileSize * tileSize + sourceX % tileSize) * channelCount;
          const outputOffset = row * outputStride + x * channelCount;
          for (let channel3 = 0; channel3 < channelCount; channel3 += 1) {
            data[outputOffset + channel3] = tile[sourceOffset + channel3] ?? 0;
          }
        }
      }
      yield {
        x: 0,
        y: outputY,
        width: outputWidth,
        height: blockHeight,
        stride: outputStride,
        format,
        data
      };
    }
  } catch (error) {
    operationFailed = true;
    operationError = error;
  } finally {
    if (store) {
      try {
        await store.close();
      } catch (error) {
        cleanupError = temporaryStorageError("close", error);
      }
    }
  }
  if (operationFailed)
    throw operationError;
  if (cleanupError)
    throw cleanupError;
};
var createOrientationTransform = (width, height, format, orientation, runtime) => {
  channels2(format);
  return {
    width: orientation >= 5 ? height : width,
    height: orientation >= 5 ? width : height,
    apply(blocks) {
      if (orientation === 1)
        return blocks;
      if (orientation === 2)
        return flipHorizontal(blocks, width, height, format);
      return orientedBlocks(blocks, width, height, format, orientation, runtime);
    }
  };
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/lut.js
var channelsFor = (format) => format === "gray8" ? 1 : format === "rgb8" ? 3 : 4;
var applyLutPixelBlocks = async function* (blocks, inputFormat, options2, abort = {}) {
  if (inputFormat !== "gray8" && inputFormat !== "rgba8") {
    throw unsupportedOperation(`LUT input must be gray8 or rgba8, received ${inputFormat}`);
  }
  if (inputFormat === "rgba8" && options2.format !== "rgba8") {
    throw unsupportedOperation(`RGBA LUT output must be rgba8, received ${options2.format}`);
  }
  const channels8 = channelsFor(options2.format);
  const expectedTableBytes = 256 * channels8;
  if (!(options2.table instanceof Uint8Array) || options2.table.byteLength !== expectedTableBytes) {
    throw invalidInput(`LUT ${options2.format} table must contain ${expectedTableBytes} bytes`);
  }
  for await (const block of blocks) {
    try {
      throwIfAborted(abort.signal);
      const inputChannels = inputFormat === "gray8" ? 1 : 4;
      const inputRowBytes = block.width * inputChannels;
      if (block.format !== inputFormat || block.height < 1 || block.stride < inputRowBytes || block.data.byteLength < block.stride * (block.height - 1) + inputRowBytes) {
        throw invalidInput(`LUT received an invalid ${inputFormat} pixel block`);
      }
      const stride = block.width * channels8;
      const output = new Uint8Array(stride * block.height);
      for (let row = 0; row < block.height; row += 1) {
        throwIfAborted(abort.signal);
        let source = row * block.stride;
        let target = row * stride;
        const end = source + inputRowBytes;
        if (inputFormat === "gray8") {
          while (source < end) {
            const index = (block.data[source] ?? 0) * channels8;
            for (let channel3 = 0; channel3 < channels8; channel3 += 1) {
              output[target + channel3] = options2.table[index + channel3] ?? 0;
            }
            source += 1;
            target += channels8;
          }
        } else {
          while (source < end) {
            output[target] = options2.table[(block.data[source] ?? 0) * 4] ?? 0;
            output[target + 1] = options2.table[(block.data[source + 1] ?? 0) * 4 + 1] ?? 0;
            output[target + 2] = options2.table[(block.data[source + 2] ?? 0) * 4 + 2] ?? 0;
            output[target + 3] = options2.table[(block.data[source + 3] ?? 0) * 4 + 3] ?? 0;
            source += 4;
            target += 4;
          }
        }
      }
      yield {
        x: block.x,
        y: block.y,
        width: block.width,
        height: block.height,
        stride,
        format: options2.format,
        data: output
      };
    } finally {
      block.release?.();
    }
  }
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/pipeline.js
var positiveDimension = (name, value) => {
  if (value !== void 0 && (!Number.isSafeInteger(value) || value < 1)) {
    throw invalidInput(`${name} must be a positive safe integer`);
  }
};
var validBackground = (background) => {
  if (background === void 0 || background === "transparent")
    return;
  if (!/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(background)) {
    throw invalidInput("Background must be transparent, #RRGGBB, or #RRGGBBAA");
  }
};
var createCropOperation = (options2) => {
  for (const [name, value] of Object.entries(options2)) {
    if (!Number.isSafeInteger(value) || (name === "x" || name === "y" ? value < 0 : value < 1)) {
      throw invalidInput(`Crop ${name} is invalid`);
    }
  }
  return Object.freeze({ type: "crop", ...options2 });
};
var createRotateOperation = (degrees, options2 = {}) => {
  if (!Number.isFinite(degrees))
    throw invalidInput("Rotate degrees must be a finite number");
  validBackground(options2.background);
  return Object.freeze({
    type: "rotate",
    degrees,
    options: Object.freeze({ ...options2 })
  });
};
var normalizedRotation = (degrees) => (degrees % 360 + 360) % 360;
var createWindowOperation = (options2) => {
  if (!Number.isFinite(options2.center))
    throw invalidInput("Window center must be finite");
  if (!Number.isFinite(options2.width) || options2.width <= 0) {
    throw invalidInput("Window width must be finite and greater than zero");
  }
  return Object.freeze({ type: "window", options: Object.freeze({ ...options2 }) });
};
var createLutOperation = (options2) => {
  const channels8 = {
    gray8: 1,
    rgb8: 3,
    rgba8: 4
  };
  if (!(options2.table instanceof Uint8Array)) {
    throw invalidInput("LUT table must be a Uint8Array");
  }
  const expectedBytes = 256 * channels8[options2.format];
  if (!Number.isSafeInteger(expectedBytes) || options2.table.byteLength !== expectedBytes) {
    throw invalidInput(`LUT ${String(options2.format)} table must contain ${expectedBytes} bytes`);
  }
  return Object.freeze({
    type: "lut",
    options: Object.freeze({ format: options2.format, table: options2.table.slice() })
  });
};
var rotationDimensions = (width, height, degrees) => {
  const normalized = normalizedRotation(degrees);
  if (normalized === 0 || normalized === 180)
    return { width, height };
  if (normalized === 90 || normalized === 270)
    return { width: height, height: width };
  const radians = normalized * Math.PI / 180;
  return {
    width: Math.max(1, Math.ceil(Math.abs(width * Math.cos(radians)) + Math.abs(height * Math.sin(radians)))),
    height: Math.max(1, Math.ceil(Math.abs(width * Math.sin(radians)) + Math.abs(height * Math.cos(radians))))
  };
};
var createResizeOperation = (options2) => {
  positiveDimension("Resize width", options2.width);
  positiveDimension("Resize height", options2.height);
  if (options2.kernel !== void 0 && options2.kernel !== "nearest" && options2.kernel !== "bilinear" && options2.kernel !== "lanczos3") {
    throw invalidInput("Resize kernel must be nearest, bilinear, or lanczos3");
  }
  if (options2.width === void 0 && options2.height === void 0) {
    throw invalidInput("Resize requires a width or height");
  }
  if ((options2.fit || options2.position || options2.background) && (!options2.width || !options2.height)) {
    throw invalidInput("Resize fit, position, and background require both width and height");
  }
  if ((options2.position || options2.background) && options2.fit !== "contain") {
    throw invalidInput("Resize position and background are only valid with fit: contain");
  }
  validBackground(options2.background);
  return Object.freeze({ type: "resize", ...options2 });
};
var createAvifEncodeOperation = (options2) => {
  validBackground(options2.background);
  return Object.freeze({ type: "encode", format: "avif", options: Object.freeze({ ...options2 }) });
};
var createJpegEncodeOperation = (options2) => {
  if (options2.quality !== void 0 && (!Number.isInteger(options2.quality) || options2.quality < 1 || options2.quality > 100)) {
    throw invalidInput("JPEG quality must be an integer from 1 to 100");
  }
  if (options2.chromaSubsampling !== void 0 && options2.chromaSubsampling !== "420" && options2.chromaSubsampling !== "422" && options2.chromaSubsampling !== "444") {
    throw invalidInput("JPEG chromaSubsampling must be 420, 422, or 444");
  }
  if (options2.restartInterval !== void 0 && (!Number.isInteger(options2.restartInterval) || options2.restartInterval < 0 || options2.restartInterval > 65535)) {
    throw invalidInput("JPEG restartInterval must be an integer from 0 to 65535");
  }
  validBackground(options2.background);
  return Object.freeze({ type: "encode", format: "jpeg", options: Object.freeze({ ...options2 }) });
};
var createPngEncodeOperation = (options2) => {
  if (options2.compressionLevel !== void 0 && (!Number.isInteger(options2.compressionLevel) || options2.compressionLevel < 0 || options2.compressionLevel > 9)) {
    throw invalidInput("PNG compressionLevel must be an integer from 0 to 9");
  }
  return Object.freeze({ type: "encode", format: "png", options: Object.freeze({ ...options2 }) });
};
var createWebpEncodeOperation = (options2) => {
  if (options2.quality !== void 0 && (!Number.isInteger(options2.quality) || options2.quality < 1 || options2.quality > 100)) {
    throw invalidInput("WebP quality must be an integer from 1 to 100");
  }
  if (options2.lossless !== void 0 && typeof options2.lossless !== "boolean") {
    throw invalidInput("WebP lossless must be a boolean");
  }
  if (options2.effort !== void 0 && (!Number.isInteger(options2.effort) || options2.effort < 0 || options2.effort > 6)) {
    throw invalidInput("WebP effort must be an integer from 0 to 6");
  }
  if (options2.nearLossless !== void 0 && (!Number.isInteger(options2.nearLossless) || options2.nearLossless < 0 || options2.nearLossless > 100)) {
    throw invalidInput("WebP nearLossless must be an integer from 0 to 100");
  }
  if (options2.nearLossless !== void 0 && options2.lossless !== true) {
    throw invalidInput("WebP nearLossless requires lossless: true");
  }
  return Object.freeze({ type: "encode", format: "webp", options: Object.freeze({ ...options2 }) });
};
var createBmpEncodeOperation = (options2) => {
  if (options2.alpha !== void 0 && typeof options2.alpha !== "boolean") {
    throw invalidInput("BMP alpha must be a boolean");
  }
  return Object.freeze({ type: "encode", format: "bmp", options: Object.freeze({ ...options2 }) });
};
var createHdrEncodeOperation = (options2) => {
  for (const [label, value] of [
    ["exposure", options2.exposure],
    ["gamma", options2.gamma]
  ]) {
    if (value !== void 0 && (!Number.isFinite(value) || value <= 0)) {
      throw invalidInput(`Radiance HDR ${label} must be finite and greater than zero`);
    }
  }
  return Object.freeze({ type: "encode", format: "hdr", options: Object.freeze({ ...options2 }) });
};
var createQoiEncodeOperation = (options2) => {
  if (options2.channels !== void 0 && options2.channels !== 3 && options2.channels !== 4) {
    throw invalidInput("QOI channels must be 3 or 4");
  }
  if (options2.colorspace !== void 0 && options2.colorspace !== "srgb" && options2.colorspace !== "linear") {
    throw invalidInput("QOI colorspace must be srgb or linear");
  }
  return Object.freeze({ type: "encode", format: "qoi", options: Object.freeze({ ...options2 }) });
};
var createNetpbmEncodeOperation = (options2) => {
  if (options2.format !== void 0 && options2.format !== "pbm" && options2.format !== "pgm" && options2.format !== "ppm" && options2.format !== "pam" && options2.format !== "pfm") {
    throw invalidInput("Netpbm format must be pbm, pgm, ppm, pam, or pfm");
  }
  if (options2.ascii !== void 0 && typeof options2.ascii !== "boolean") {
    throw invalidInput("Netpbm ascii must be a boolean");
  }
  if (options2.bitDepth !== void 0 && options2.bitDepth !== 8 && options2.bitDepth !== 16) {
    throw invalidInput("Netpbm bitDepth must be 8 or 16");
  }
  if (options2.endian !== void 0 && options2.endian !== "little" && options2.endian !== "big") {
    throw invalidInput("PFM endian must be little or big");
  }
  if (options2.scale !== void 0 && (!Number.isFinite(options2.scale) || options2.scale <= 0)) {
    throw invalidInput("PFM scale must be finite and greater than zero");
  }
  if (options2.format === "pam" && options2.ascii === true) {
    throw invalidInput("PAM does not have an ASCII encoding");
  }
  if (options2.format === "pfm" && (options2.ascii !== void 0 || options2.bitDepth !== void 0)) {
    throw invalidInput("PFM does not use ascii or bitDepth options");
  }
  return Object.freeze({
    type: "encode",
    format: "netpbm",
    options: Object.freeze({ ...options2 })
  });
};
var createTgaEncodeOperation = (options2) => {
  if (options2.alpha !== void 0 && typeof options2.alpha !== "boolean") {
    throw invalidInput("TGA alpha must be a boolean");
  }
  if (options2.rle !== void 0 && typeof options2.rle !== "boolean") {
    throw invalidInput("TGA rle must be a boolean");
  }
  return Object.freeze({ type: "encode", format: "tga", options: Object.freeze({ ...options2 }) });
};
var createTiffEncodeOperation = (options2) => {
  if (options2.compression !== void 0 && options2.compression !== "deflate") {
    throw invalidInput("TIFF compression must be deflate");
  }
  if (options2.predictor !== void 0 && options2.predictor !== "horizontal") {
    throw invalidInput("TIFF predictor must be horizontal");
  }
  if (options2.layout !== void 0 && options2.layout !== "strips" && options2.layout !== "tiles") {
    throw invalidInput("TIFF layout must be strips or tiles");
  }
  if (options2.format !== void 0 && options2.format !== "classic" && options2.format !== "bigtiff" && options2.format !== "auto") {
    throw invalidInput("TIFF format must be classic, bigtiff, or auto");
  }
  for (const [label, value] of [
    ["rowsPerStrip", options2.rowsPerStrip],
    ["tileWidth", options2.tileWidth],
    ["tileHeight", options2.tileHeight]
  ]) {
    if (value !== void 0 && (!Number.isSafeInteger(value) || value < 1)) {
      throw invalidInput(`TIFF ${label} must be a positive safe integer`);
    }
  }
  if (options2.layout === "tiles" && options2.rowsPerStrip !== void 0) {
    throw invalidInput("TIFF rowsPerStrip requires layout: strips");
  }
  if (options2.layout === "tiles" && (options2.tileWidth !== void 0 && options2.tileWidth % 16 !== 0 || options2.tileHeight !== void 0 && options2.tileHeight % 16 !== 0)) {
    throw invalidInput("TIFF tile dimensions must be multiples of 16");
  }
  if (options2.compressionLevel !== void 0 && (!Number.isInteger(options2.compressionLevel) || options2.compressionLevel < 0 || options2.compressionLevel > 9)) {
    throw invalidInput("TIFF compressionLevel must be an integer from 0 to 9");
  }
  return Object.freeze({ type: "encode", format: "tiff", options: Object.freeze({ ...options2 }) });
};
var calculateResizeDimensions = (width, height, options2) => {
  if (options2.width !== void 0 && options2.height === void 0) {
    const scale2 = options2.width / width;
    if (options2.withoutEnlargement && scale2 > 1)
      return { width, height };
    return { width: options2.width, height: Math.max(1, Math.round(height * scale2)) };
  }
  if (options2.height !== void 0 && options2.width === void 0) {
    const scale2 = options2.height / height;
    if (options2.withoutEnlargement && scale2 > 1)
      return { width, height };
    return { width: Math.max(1, Math.round(width * scale2)), height: options2.height };
  }
  const targetWidth = options2.width;
  const targetHeight = options2.height;
  if (targetWidth === void 0 || targetHeight === void 0) {
    throw invalidInput("Resize requires a width or height");
  }
  const fit = options2.fit ?? "cover";
  if (fit === "contain" || fit === "cover" || fit === "fill") {
    return { width: targetWidth, height: targetHeight };
  }
  const scale = fit === "inside" ? Math.min(targetWidth / width, targetHeight / height) : Math.max(targetWidth / width, targetHeight / height);
  const boundedScale = options2.withoutEnlargement ? Math.min(1, scale) : scale;
  return {
    width: Math.max(1, Math.round(width * boundedScale)),
    height: Math.max(1, Math.round(height * boundedScale))
  };
};
var planMetadata = (source, operations, limits2) => {
  let metadata = { ...source };
  for (const operation of operations) {
    if (operation.type === "keepExif" || operation.type === "keepIcc")
      continue;
    if (operation.type === "window") {
      metadata = {
        ...metadata,
        bitDepth: 8,
        sampleFormat: "unsigned-integer"
      };
      continue;
    }
    if (operation.type === "lut") {
      metadata = {
        ...metadata,
        bitDepth: 8,
        sampleFormat: "unsigned-integer",
        channels: operation.options.format === "gray8" ? 1 : operation.options.format === "rgb8" ? 3 : 4,
        hasAlpha: operation.options.format === "rgba8",
        colorSpace: operation.options.format === "gray8" ? "gray" : "sRGB"
      };
      continue;
    }
    if (operation.type === "autoOrient") {
      if (metadata.orientation !== void 0 && metadata.orientation >= 5 && metadata.orientation <= 8) {
        metadata = { ...metadata, width: metadata.height, height: metadata.width, orientation: 1 };
      } else if (metadata.orientation !== void 0) {
        metadata = { ...metadata, orientation: 1 };
      }
      continue;
    }
    if (operation.type === "flip" || operation.type === "flop") {
      if (metadata.orientation !== void 0)
        metadata = { ...metadata, orientation: 1 };
      continue;
    }
    if (operation.type === "rotate") {
      const dimensions = rotationDimensions(metadata.width, metadata.height, operation.degrees);
      const transparentCanvas = normalizedRotation(operation.degrees) % 90 !== 0 && (operation.options.background === void 0 || operation.options.background === "transparent" || operation.options.background.length === 9 && operation.options.background.slice(7, 9).toLowerCase() !== "ff");
      metadata = {
        ...metadata,
        ...dimensions,
        hasAlpha: metadata.hasAlpha || transparentCanvas,
        ...metadata.orientation === void 0 ? {} : { orientation: 1 }
      };
      validateImageDimensions(metadata.width, metadata.height, metadata.frames ?? 1, limits2);
      continue;
    }
    if (operation.type === "crop") {
      if (operation.x + operation.width > metadata.width || operation.y + operation.height > metadata.height) {
        throw invalidInput(`Crop ${operation.x},${operation.y} ${operation.width}x${operation.height} exceeds ${metadata.width}x${metadata.height}`);
      }
      metadata = { ...metadata, width: operation.width, height: operation.height };
      continue;
    }
    if (operation.type === "resize") {
      const transparentCanvas = operation.fit === "contain" && (operation.background === void 0 || operation.background === "transparent" || operation.background.length === 9 && operation.background.slice(7, 9).toLowerCase() !== "ff");
      metadata = {
        ...metadata,
        ...calculateResizeDimensions(metadata.width, metadata.height, operation),
        hasAlpha: metadata.hasAlpha || transparentCanvas
      };
      validateImageDimensions(metadata.width, metadata.height, metadata.frames ?? 1, limits2);
      continue;
    }
    if (operation.format === "bmp") {
      const hasAlpha = operation.options.alpha ?? metadata.hasAlpha;
      metadata = {
        ...metadata,
        format: "bmp",
        mimeType: "image/bmp",
        hasAlpha,
        bitDepth: hasAlpha ? 32 : 24
      };
      continue;
    }
    if (operation.format === "tiff") {
      metadata = {
        ...metadata,
        format: "tiff",
        mimeType: "image/tiff",
        bitDepth: 8
      };
      continue;
    }
    if (operation.format === "avif") {
      metadata = {
        ...metadata,
        format: "avif",
        mimeType: "image/avif",
        hasAlpha: false,
        bitDepth: 8,
        chromaSubsampling: "420",
        codecProfile: 0
      };
      continue;
    }
    metadata = operation.format === "jpeg" ? { ...metadata, format: "jpeg", mimeType: "image/jpeg", hasAlpha: false, bitDepth: 8 } : operation.format === "png" ? { ...metadata, format: "png", mimeType: "image/png", bitDepth: 8 } : { ...metadata, format: "webp", mimeType: "image/webp", bitDepth: 8 };
  }
  return metadata;
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/pixel.js
var resumePixelBlocks = async function* (blocks, firstOutputRow) {
  for await (const block of blocks) {
    const blockEnd = block.y + block.height;
    if (blockEnd <= firstOutputRow) {
      block.release?.();
      continue;
    }
    if (block.y < firstOutputRow) {
      const skippedRows = firstOutputRow - block.y;
      yield {
        ...block,
        y: firstOutputRow,
        height: block.height - skippedRows,
        data: block.data.subarray(skippedRows * block.stride)
      };
      continue;
    }
    yield block;
  }
};
var normalizedFormat = (format) => {
  if (format === "gray16" || format === "gray32" || format === "gray64" || format === "grayi8" || format === "grayi16" || format === "grayf16" || format === "grayf32" || format === "grayf64") {
    return "gray8";
  }
  if (format === "rgb16" || format === "rgb32" || format === "rgb64" || format === "rgbi8" || format === "rgbi16" || format === "rgbf16" || format === "rgbf32" || format === "rgbf64") {
    return "rgb8";
  }
  if (format === "yf32")
    return "gray8";
  if (format === "xyzf32")
    return "rgb8";
  if (format === "rgba16")
    return "rgba8";
  return format;
};
var normalizedPixelFormat = (format) => normalizedFormat(format);
var halfFloat = (bits) => {
  const sign = (bits & 32768) === 0 ? 1 : -1;
  const exponent = bits >>> 10 & 31;
  const fraction = bits & 1023;
  if (exponent === 0)
    return sign * 2 ** -14 * (fraction / 1024);
  if (exponent === 31)
    return fraction === 0 ? sign * Number.POSITIVE_INFINITY : Number.NaN;
  return sign * 2 ** (exponent - 15) * (1 + fraction / 1024);
};
var numericFormat = (format) => {
  if (format === "gray8") {
    return {
      channels: 1,
      bytesPerSample: 1,
      read: (data, _view, offset) => data[offset] ?? 0
    };
  }
  if (format === "gray16" || format === "rgb16" || format === "rgba16") {
    return {
      channels: format === "gray16" ? 1 : format === "rgb16" ? 3 : 4,
      bytesPerSample: 2,
      read: (data, _view, offset) => (data[offset] ?? 0) << 8 | (data[offset + 1] ?? 0)
    };
  }
  if (format === "gray32" || format === "rgb32") {
    return {
      channels: format === "gray32" ? 1 : 3,
      bytesPerSample: 4,
      read: (_data, view, offset) => view.getUint32(offset, false)
    };
  }
  if (format === "gray64" || format === "rgb64") {
    return {
      channels: format === "gray64" ? 1 : 3,
      bytesPerSample: 8,
      read: (_data, view, offset) => view.getUint32(offset, false) * 4294967296 + view.getUint32(offset + 4, false)
    };
  }
  const channels8 = format.startsWith("gray") ? 1 : format.startsWith("rgb") ? 3 : void 0;
  if (channels8 === void 0)
    return void 0;
  if (format === "grayi8" || format === "rgbi8") {
    return {
      channels: channels8,
      bytesPerSample: 1,
      read: (data, _view, offset) => (data[offset] ?? 0) << 24 >> 24
    };
  }
  if (format === "grayi16" || format === "rgbi16") {
    return {
      channels: channels8,
      bytesPerSample: 2,
      read: (data, _view, offset) => ((data[offset] ?? 0) << 8 | (data[offset + 1] ?? 0)) << 16 >> 16
    };
  }
  if (format === "grayf16" || format === "rgbf16") {
    return {
      channels: channels8,
      bytesPerSample: 2,
      read: (data, _view, offset) => halfFloat((data[offset] ?? 0) << 8 | (data[offset + 1] ?? 0))
    };
  }
  if (format === "grayf32" || format === "rgbf32") {
    return {
      channels: channels8,
      bytesPerSample: 4,
      read: (_data, view, offset) => view.getFloat32(offset, false)
    };
  }
  if (format === "grayf64" || format === "rgbf64") {
    return {
      channels: channels8,
      bytesPerSample: 8,
      read: (_data, view, offset) => view.getFloat64(offset, false)
    };
  }
  return void 0;
};
var defaultDisplayRange = (format) => {
  if (format === "gray8")
    return { black: 0, white: 255 };
  if (format === "gray32" || format === "rgb32") {
    return { black: 0, white: 4294967295 };
  }
  if (format === "gray64" || format === "rgb64") {
    return { black: 0, white: 2 ** 64 };
  }
  if (format === "grayi8" || format === "rgbi8")
    return { black: -128, white: 127 };
  if (format === "grayi16" || format === "rgbi16")
    return { black: -32768, white: 32767 };
  if (format === "grayf16" || format === "rgbf16" || format === "grayf32" || format === "rgbf32" || format === "grayf64" || format === "rgbf64") {
    return { black: 0, white: 1 };
  }
  return { black: 0, white: 65535 };
};
var displayByte = (value, range, rounding) => {
  if (Number.isNaN(value))
    return 0;
  const scaled = (value - range.black) / (range.white - range.black);
  if (scaled <= 0)
    return 0;
  if (scaled >= 1)
    return 255;
  if (rounding === "nearest")
    return Math.round(scaled * 255);
  if (rounding === "floor")
    return Math.floor(scaled * 255);
  return Math.floor(Math.round(scaled * 65535) / 257);
};
var xyzDisplayByte = (value) => {
  if (!Number.isFinite(value) || value <= 0)
    return 0;
  if (value >= 1)
    return 255;
  return Math.floor(256 * Math.sqrt(value));
};
var normalizeYF32Blocks = async function* (blocks, options2) {
  const bytesPerPixel2 = 4;
  for await (const block of blocks) {
    throwIfAborted(options2.signal);
    const rowBytes = block.width * bytesPerPixel2;
    if (block.format !== "yf32" || block.height < 1 || block.stride < rowBytes || block.data.byteLength < block.stride * (block.height - 1) + rowBytes || block.displayRanges !== void 0) {
      block.release?.();
      throw invalidInput("CIE Y normalization received an invalid pixel block");
    }
    const outputStride = block.width;
    const output = new Uint8Array(outputStride * block.height);
    const view = new DataView(block.data.buffer, block.data.byteOffset, block.data.byteLength);
    for (let row = 0; row < block.height; row += 1) {
      throwIfAborted(options2.signal);
      let source = row * block.stride;
      let target = row * outputStride;
      const end = source + rowBytes;
      while (source < end) {
        output[target] = xyzDisplayByte(view.getFloat32(source, false));
        source += bytesPerPixel2;
        target += 1;
      }
    }
    block.release?.();
    yield {
      x: block.x,
      y: block.y,
      width: block.width,
      height: block.height,
      stride: outputStride,
      format: "gray8",
      data: output
    };
  }
};
var normalizeXyzF32Blocks = async function* (blocks, options2) {
  const bytesPerPixel2 = 12;
  for await (const block of blocks) {
    throwIfAborted(options2.signal);
    const rowBytes = block.width * bytesPerPixel2;
    if (block.format !== "xyzf32" || block.height < 1 || block.stride < rowBytes || block.data.byteLength < block.stride * (block.height - 1) + rowBytes || block.displayRanges !== void 0) {
      block.release?.();
      throw invalidInput("XYZ normalization received an invalid pixel block");
    }
    const outputStride = block.width * 3;
    const output = new Uint8Array(outputStride * block.height);
    const view = new DataView(block.data.buffer, block.data.byteOffset, block.data.byteLength);
    for (let row = 0; row < block.height; row += 1) {
      throwIfAborted(options2.signal);
      let source = row * block.stride;
      let target = row * outputStride;
      const end = source + rowBytes;
      while (source < end) {
        const x = view.getFloat32(source, false);
        const y = view.getFloat32(source + 4, false);
        const z = view.getFloat32(source + 8, false);
        output[target] = xyzDisplayByte(2.69 * x - 1.276 * y - 0.414 * z);
        output[target + 1] = xyzDisplayByte(-1.022 * x + 1.978 * y + 0.044 * z);
        output[target + 2] = xyzDisplayByte(0.061 * x - 0.224 * y + 1.163 * z);
        source += bytesPerPixel2;
        target += 3;
      }
    }
    block.release?.();
    yield {
      x: block.x,
      y: block.y,
      width: block.width,
      height: block.height,
      stride: outputStride,
      format: "rgb8",
      data: output
    };
  }
};
var normalizePixelBlocks = async function* (blocks, format, options2 = {}) {
  const normalized = normalizedFormat(format);
  if (normalized === format && options2.displayRanges === void 0) {
    yield* blocks;
    return;
  }
  if (format === "yf32") {
    yield* normalizeYF32Blocks(blocks, options2);
    return;
  }
  if (format === "xyzf32") {
    yield* normalizeXyzF32Blocks(blocks, options2);
    return;
  }
  const numeric = numericFormat(format);
  if (!numeric)
    throw invalidInput(`Normalization does not support ${format} pixels`);
  if (options2.displayRanges !== void 0 && (options2.displayRanges.length !== numeric.channels || options2.displayRanges.some((range) => !Number.isFinite(range.black) || !Number.isFinite(range.white) || range.black === range.white))) {
    throw invalidInput("Numeric normalization display ranges are invalid");
  }
  const sourceRowBytes = (width) => width * numeric.channels * numeric.bytesPerSample;
  const fallbackRange = defaultDisplayRange(format);
  const rounding = format === "gray16" || format === "rgb16" || format === "rgba16" ? "nearest" : format === "gray32" || format === "gray64" || format === "rgb32" || format === "rgb64" ? "floor" : "quantum";
  for await (const block of blocks) {
    throwIfAborted(options2.signal);
    const rowBytes = sourceRowBytes(block.width);
    if (block.format !== format || block.height < 1 || block.stride < rowBytes || block.data.byteLength < block.stride * (block.height - 1) + rowBytes || block.displayRanges !== void 0 && (block.displayRanges.length !== numeric.channels || block.displayRanges.some((range) => !Number.isFinite(range.black) || !Number.isFinite(range.white) || range.black === range.white))) {
      block.release?.();
      throw invalidInput("Numeric normalization received an invalid pixel block");
    }
    const outputStride = block.width * numeric.channels;
    const output = new Uint8Array(outputStride * block.height);
    const sourceView = new DataView(block.data.buffer, block.data.byteOffset, block.data.byteLength);
    for (let row = 0; row < block.height; row += 1) {
      throwIfAborted(options2.signal);
      let source = row * block.stride;
      let target = row * outputStride;
      const end = source + rowBytes;
      let channel3 = 0;
      while (source < end) {
        const range = options2.displayRanges?.[channel3] ?? block.displayRanges?.[channel3] ?? fallbackRange;
        output[target] = displayByte(numeric.read(block.data, sourceView, source), range, rounding);
        source += numeric.bytesPerSample;
        target += 1;
        channel3 = (channel3 + 1) % numeric.channels;
      }
    }
    block.release?.();
    yield {
      x: block.x,
      y: block.y,
      width: block.width,
      height: block.height,
      stride: outputStride,
      format: normalized,
      data: output
    };
  }
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/resize.js
var outputBlockRows = 32;
var coefficientCache = /* @__PURE__ */ new Map();
var maximumCachedAxes = 16;
var channels3 = (format) => {
  if (format === "gray8")
    return 1;
  if (format === "rgb8")
    return 3;
  if (format === "rgba8")
    return 4;
  throw invalidInput(`Resize does not support ${format} pixels`);
};
var clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
var byte = (value) => clamp(Math.round(value), 0, 255);
var sinc = (value) => {
  if (Math.abs(value) < 1e-12)
    return 1;
  const radians = Math.PI * value;
  return Math.sin(radians) / radians;
};
var lanczos = (distance, scale) => {
  const value = distance * scale;
  return Math.abs(value) < 3 ? sinc(value) * sinc(value / 3) * scale : 0;
};
var appendSample = (sampleIndices, sampleWeights, sampleStart, index, weight) => {
  const last = sampleIndices.length - 1;
  if (last >= sampleStart && sampleIndices[last] === index) {
    sampleWeights[last] = (sampleWeights[last] ?? 0) + weight;
  } else {
    sampleIndices.push(index);
    sampleWeights.push(weight);
  }
};
var calculateAxis = (sourceSize, scaledSize, outputStart, outputSize, kernel) => {
  const offsets = new Uint32Array(outputSize + 1);
  const sampleIndices = [];
  const sampleWeights = [];
  for (let output = 0; output < outputSize; output += 1) {
    const scaledCoordinate = outputStart + output;
    const center = (scaledCoordinate + 0.5) * sourceSize / scaledSize - 0.5;
    offsets[output] = sampleIndices.length;
    if (kernel === "nearest") {
      sampleIndices.push(clamp(Math.floor(center + 0.5), 0, sourceSize - 1));
      sampleWeights.push(1);
      continue;
    }
    if (kernel === "bilinear") {
      const lower = Math.floor(center);
      const fraction = center - lower;
      const sampleStart = sampleIndices.length;
      appendSample(sampleIndices, sampleWeights, sampleStart, clamp(lower, 0, sourceSize - 1), 1 - fraction);
      appendSample(sampleIndices, sampleWeights, sampleStart, clamp(lower + 1, 0, sourceSize - 1), fraction);
      continue;
    }
    const filterScale = Math.min(1, scaledSize / sourceSize);
    const support = 3 / filterScale;
    const first = Math.ceil(center - support);
    const last = Math.floor(center + support);
    const weightStart = sampleWeights.length;
    let total = 0;
    for (let source = first; source <= last; source += 1) {
      const weight = lanczos(center - source, filterScale);
      if (Math.abs(weight) < 1e-12)
        continue;
      appendSample(sampleIndices, sampleWeights, weightStart, clamp(source, 0, sourceSize - 1), weight);
      total += weight;
    }
    if (Math.abs(total) < 1e-12) {
      sampleIndices.push(clamp(Math.floor(center + 0.5), 0, sourceSize - 1));
      sampleWeights.push(1);
    } else {
      for (let index = weightStart; index < sampleWeights.length; index += 1) {
        sampleWeights[index] = (sampleWeights[index] ?? 0) / total;
      }
    }
  }
  offsets[outputSize] = sampleIndices.length;
  return {
    offsets,
    indices: Uint32Array.from(sampleIndices),
    weights: Float64Array.from(sampleWeights)
  };
};
var coefficients = (sourceSize, scaledSize, outputStart, outputSize, kernel) => {
  const key = `${sourceSize}:${scaledSize}:${outputStart}:${outputSize}:${kernel}`;
  const cached = coefficientCache.get(key);
  if (cached)
    return cached;
  const created = calculateAxis(sourceSize, scaledSize, outputStart, outputSize, kernel);
  coefficientCache.set(key, created);
  if (coefficientCache.size > maximumCachedAxes) {
    const oldest = coefficientCache.keys().next().value;
    if (oldest !== void 0)
      coefficientCache.delete(oldest);
  }
  return created;
};
var parseBackground = (background) => {
  if (background === void 0 || background === "transparent")
    return [0, 0, 0, 0];
  const red = Number.parseInt(background.slice(1, 3), 16);
  const green = Number.parseInt(background.slice(3, 5), 16);
  const blue = Number.parseInt(background.slice(5, 7), 16);
  const alpha = background.length === 9 ? Number.parseInt(background.slice(7, 9), 16) : 255;
  return [red, green, blue, alpha];
};
var resizePlan = (width, height, options2) => {
  const output = calculateResizeDimensions(width, height, options2);
  const fit = options2.width !== void 0 && options2.height !== void 0 ? options2.fit ?? "cover" : void 0;
  const kernel = options2.kernel ?? "lanczos3";
  if (fit === "contain") {
    const requestedWidth = options2.width ?? output.width;
    const requestedHeight = options2.height ?? output.height;
    const scale = Math.min(requestedWidth / width, requestedHeight / height);
    const boundedScale = options2.withoutEnlargement ? Math.min(1, scale) : scale;
    const scaledWidth = Math.max(1, Math.round(width * boundedScale));
    const scaledHeight = Math.max(1, Math.round(height * boundedScale));
    return {
      canvasWidth: requestedWidth,
      canvasHeight: requestedHeight,
      scaledWidth,
      scaledHeight,
      cropX: 0,
      cropY: 0,
      contentWidth: scaledWidth,
      contentHeight: scaledHeight,
      padX: Math.floor((requestedWidth - scaledWidth) / 2),
      padY: Math.floor((requestedHeight - scaledHeight) / 2),
      background: parseBackground(options2.background),
      kernel
    };
  }
  if (fit === "cover") {
    const requestedWidth = options2.width ?? output.width;
    const requestedHeight = options2.height ?? output.height;
    const scale = Math.max(requestedWidth / width, requestedHeight / height);
    const scaledWidth = Math.max(requestedWidth, Math.round(width * scale));
    const scaledHeight = Math.max(requestedHeight, Math.round(height * scale));
    return {
      canvasWidth: requestedWidth,
      canvasHeight: requestedHeight,
      scaledWidth,
      scaledHeight,
      cropX: Math.floor((scaledWidth - requestedWidth) / 2),
      cropY: Math.floor((scaledHeight - requestedHeight) / 2),
      contentWidth: requestedWidth,
      contentHeight: requestedHeight,
      padX: 0,
      padY: 0,
      background: void 0,
      kernel
    };
  }
  return {
    canvasWidth: output.width,
    canvasHeight: output.height,
    scaledWidth: output.width,
    scaledHeight: output.height,
    cropX: 0,
    cropY: 0,
    contentWidth: output.width,
    contentHeight: output.height,
    padX: 0,
    padY: 0,
    background: void 0,
    kernel
  };
};
var resultFormat = (sourceFormat, background) => {
  if (background === void 0)
    return sourceFormat;
  if (sourceFormat === "rgba8" || background[3] < 255)
    return "rgba8";
  return "rgb8";
};
var rows = async function* (blocks, width, height, format) {
  const rowBytes = width * channels3(format);
  let expectedY = 0;
  for await (const block of blocks) {
    try {
      if (block.x !== 0 || block.y !== expectedY || block.width !== width || block.height < 1 || block.format !== format || block.stride < rowBytes || block.data.byteLength < block.stride * (block.height - 1) + rowBytes) {
        throw invalidInput("Resize requires ordered, full-width pixel blocks");
      }
      for (let row = 0; row < block.height; row += 1) {
        yield block.data.subarray(row * block.stride, row * block.stride + rowBytes);
        expectedY += 1;
      }
    } finally {
      block.release?.();
    }
  }
  if (expectedY !== height)
    throw truncatedInput(`Resize received ${expectedY} of ${height} rows`);
};
var boxShrinkFactor = (sourceSize, scaledSize, kernel) => {
  if (kernel !== "lanczos3" || scaledSize >= sourceSize)
    return 1;
  const ratio = sourceSize / scaledSize;
  let factor = 1;
  while (factor * 2 <= ratio && sourceSize % (factor * 2) === 0)
    factor *= 2;
  return factor;
};
var accumulateBoxRow = (source, format, sourceWidth, factorX, sums) => {
  const outputWidth = Math.ceil(sourceWidth / factorX);
  if (format === "gray8") {
    for (let outputX = 0; outputX < outputWidth; outputX += 1) {
      const first = outputX * factorX;
      const last = Math.min(first + factorX, sourceWidth);
      let gray = 0;
      for (let sourceX = first; sourceX < last; sourceX += 1) {
        gray += source[sourceX] ?? 0;
      }
      sums[outputX] = (sums[outputX] ?? 0) + gray;
    }
    return;
  }
  if (format === "rgb8") {
    for (let outputX = 0; outputX < outputWidth; outputX += 1) {
      const first = outputX * factorX;
      const last = Math.min(first + factorX, sourceWidth);
      let red = 0;
      let green = 0;
      let blue = 0;
      for (let sourceX = first; sourceX < last; sourceX += 1) {
        const sourceOffset = sourceX * 3;
        red += source[sourceOffset] ?? 0;
        green += source[sourceOffset + 1] ?? 0;
        blue += source[sourceOffset + 2] ?? 0;
      }
      const outputOffset = outputX * 3;
      sums[outputOffset] = (sums[outputOffset] ?? 0) + red;
      sums[outputOffset + 1] = (sums[outputOffset + 1] ?? 0) + green;
      sums[outputOffset + 2] = (sums[outputOffset + 2] ?? 0) + blue;
    }
    return;
  }
  for (let outputX = 0; outputX < outputWidth; outputX += 1) {
    const first = outputX * factorX;
    const last = Math.min(first + factorX, sourceWidth);
    let redAlpha = 0;
    let greenAlpha = 0;
    let blueAlpha = 0;
    let alpha = 0;
    for (let sourceX = first; sourceX < last; sourceX += 1) {
      const sourceOffset = sourceX * 4;
      const sourceAlpha = source[sourceOffset + 3] ?? 0;
      redAlpha += (source[sourceOffset] ?? 0) * sourceAlpha;
      greenAlpha += (source[sourceOffset + 1] ?? 0) * sourceAlpha;
      blueAlpha += (source[sourceOffset + 2] ?? 0) * sourceAlpha;
      alpha += sourceAlpha;
    }
    const outputOffset = outputX * 4;
    sums[outputOffset] = (sums[outputOffset] ?? 0) + redAlpha;
    sums[outputOffset + 1] = (sums[outputOffset + 1] ?? 0) + greenAlpha;
    sums[outputOffset + 2] = (sums[outputOffset + 2] ?? 0) + blueAlpha;
    sums[outputOffset + 3] = (sums[outputOffset + 3] ?? 0) + alpha;
  }
};
var writeBoxRow = (sums, format, sourceWidth, factorX, sourceRows, output, outputOffset) => {
  const outputWidth = Math.ceil(sourceWidth / factorX);
  if (format === "gray8") {
    for (let outputX = 0; outputX < outputWidth; outputX += 1) {
      const columns = Math.min(factorX, sourceWidth - outputX * factorX);
      output[outputOffset + outputX] = byte((sums[outputX] ?? 0) / (columns * sourceRows));
    }
    return;
  }
  if (format === "rgb8") {
    for (let outputX = 0; outputX < outputWidth; outputX += 1) {
      const columns = Math.min(factorX, sourceWidth - outputX * factorX);
      const area = columns * sourceRows;
      const sourceOffset = outputX * 3;
      const target = outputOffset + sourceOffset;
      output[target] = byte((sums[sourceOffset] ?? 0) / area);
      output[target + 1] = byte((sums[sourceOffset + 1] ?? 0) / area);
      output[target + 2] = byte((sums[sourceOffset + 2] ?? 0) / area);
    }
    return;
  }
  for (let outputX = 0; outputX < outputWidth; outputX += 1) {
    const columns = Math.min(factorX, sourceWidth - outputX * factorX);
    const area = columns * sourceRows;
    const sourceOffset = outputX * 4;
    const target = outputOffset + sourceOffset;
    const alpha = sums[sourceOffset + 3] ?? 0;
    const unpremultiply = alpha > 0 ? 1 / alpha : 0;
    output[target] = byte((sums[sourceOffset] ?? 0) * unpremultiply);
    output[target + 1] = byte((sums[sourceOffset + 1] ?? 0) * unpremultiply);
    output[target + 2] = byte((sums[sourceOffset + 2] ?? 0) * unpremultiply);
    output[target + 3] = byte(alpha / area);
  }
};
var boxShrinkBlocks = async function* (input2, sourceWidth, sourceHeight, format, factorX, factorY) {
  const outputWidth = Math.ceil(sourceWidth / factorX);
  const outputHeight = Math.ceil(sourceHeight / factorY);
  const channelCount = channels3(format);
  const outputStride = outputWidth * channelCount;
  const blockCapacity = Math.min(outputBlockRows, outputHeight);
  const sourceRows = rows(input2, sourceWidth, sourceHeight, format)[Symbol.asyncIterator]();
  const sums = new Float64Array(outputStride);
  let block = new Uint8Array(outputStride * blockCapacity);
  let sourceY = 0;
  let blockHeight = 0;
  let blockY = 0;
  try {
    while (sourceY < sourceHeight) {
      const rowsInGroup = Math.min(factorY, sourceHeight - sourceY);
      sums.fill(0);
      for (let row = 0; row < rowsInGroup; row += 1) {
        const next = await sourceRows.next();
        if (next.done)
          throw truncatedInput(`Resize input ended before row ${sourceY + row}`);
        accumulateBoxRow(next.value, format, sourceWidth, factorX, sums);
      }
      writeBoxRow(sums, format, sourceWidth, factorX, rowsInGroup, block, blockHeight * outputStride);
      sourceY += rowsInGroup;
      blockHeight += 1;
      if (blockHeight === blockCapacity) {
        yield {
          x: 0,
          y: blockY,
          width: outputWidth,
          height: blockHeight,
          stride: outputStride,
          format,
          data: block
        };
        blockY += blockHeight;
        blockHeight = 0;
        const remaining = outputHeight - blockY;
        if (remaining > 0)
          block = new Uint8Array(outputStride * Math.min(blockCapacity, remaining));
      }
    }
    while (!(await sourceRows.next()).done) {
    }
    if (blockHeight > 0) {
      yield {
        x: 0,
        y: blockY,
        width: outputWidth,
        height: blockHeight,
        stride: outputStride,
        format,
        data: block.subarray(0, outputStride * blockHeight)
      };
    }
  } finally {
    await sourceRows.return?.(void 0);
  }
};
var horizontalGray8 = (source, outputWidth, axis, output) => {
  for (let x = 0; x < outputWidth; x += 1) {
    const first = axis.offsets[x] ?? 0;
    const last = axis.offsets[x + 1] ?? first;
    let gray = 0;
    for (let sampleIndex = first; sampleIndex < last; sampleIndex += 1) {
      const sourceX = axis.indices[sampleIndex] ?? 0;
      gray += (source[sourceX] ?? 0) * (axis.weights[sampleIndex] ?? 0);
    }
    output[x] = gray;
  }
};
var horizontalRgb8 = (source, outputWidth, axis, output) => {
  for (let x = 0; x < outputWidth; x += 1) {
    const first = axis.offsets[x] ?? 0;
    const last = axis.offsets[x + 1] ?? first;
    let red = 0;
    let green = 0;
    let blue = 0;
    for (let sampleIndex = first; sampleIndex < last; sampleIndex += 1) {
      const sourceOffset = (axis.indices[sampleIndex] ?? 0) * 3;
      const weight = axis.weights[sampleIndex] ?? 0;
      red += (source[sourceOffset] ?? 0) * weight;
      green += (source[sourceOffset + 1] ?? 0) * weight;
      blue += (source[sourceOffset + 2] ?? 0) * weight;
    }
    const outputOffset = x * 3;
    output[outputOffset] = red;
    output[outputOffset + 1] = green;
    output[outputOffset + 2] = blue;
  }
};
var horizontalRgbaOpaque = (source, outputWidth, axis, output) => {
  for (let x = 0; x < outputWidth; x += 1) {
    const first = axis.offsets[x] ?? 0;
    const last = axis.offsets[x + 1] ?? first;
    let red = 0;
    let green = 0;
    let blue = 0;
    for (let sampleIndex = first; sampleIndex < last; sampleIndex += 1) {
      const sourceOffset = (axis.indices[sampleIndex] ?? 0) * 4;
      const weight = axis.weights[sampleIndex] ?? 0;
      red += (source[sourceOffset] ?? 0) * weight;
      green += (source[sourceOffset + 1] ?? 0) * weight;
      blue += (source[sourceOffset + 2] ?? 0) * weight;
    }
    const outputOffset = x * 4;
    output[outputOffset] = red;
    output[outputOffset + 1] = green;
    output[outputOffset + 2] = blue;
    output[outputOffset + 3] = 255;
  }
};
var horizontalRgba8 = (source, outputWidth, axis, output) => {
  let opaque = true;
  for (let offset = 3; offset < source.length; offset += 4) {
    if (source[offset] !== 255) {
      opaque = false;
      break;
    }
  }
  if (opaque) {
    horizontalRgbaOpaque(source, outputWidth, axis, output);
    return;
  }
  for (let x = 0; x < outputWidth; x += 1) {
    const first = axis.offsets[x] ?? 0;
    const last = axis.offsets[x + 1] ?? first;
    let red = 0;
    let green = 0;
    let blue = 0;
    let alpha = 0;
    for (let sampleIndex = first; sampleIndex < last; sampleIndex += 1) {
      const sourceOffset = (axis.indices[sampleIndex] ?? 0) * 4;
      const weight = axis.weights[sampleIndex] ?? 0;
      const sourceAlpha = source[sourceOffset + 3] ?? 0;
      const alphaScale = sourceAlpha / 255;
      red += (source[sourceOffset] ?? 0) * alphaScale * weight;
      green += (source[sourceOffset + 1] ?? 0) * alphaScale * weight;
      blue += (source[sourceOffset + 2] ?? 0) * alphaScale * weight;
      alpha += sourceAlpha * weight;
    }
    const outputOffset = x * 4;
    output[outputOffset] = red;
    output[outputOffset + 1] = green;
    output[outputOffset + 2] = blue;
    output[outputOffset + 3] = alpha;
  }
};
var horizontalKernel = (format) => {
  if (format === "gray8")
    return horizontalGray8;
  if (format === "rgb8")
    return horizontalRgb8;
  return horizontalRgba8;
};
var verticalRingCapacity = (axis, outputHeight) => {
  let capacity = 1;
  for (let outputY = 0; outputY < outputHeight; outputY += 1) {
    const first = axis.offsets[outputY] ?? 0;
    const last = axis.offsets[outputY + 1] ?? first;
    const minimum = axis.indices[first];
    const maximum = axis.indices[last - 1];
    if (minimum !== void 0 && maximum !== void 0) {
      capacity = Math.max(capacity, maximum - minimum + 1);
    }
  }
  return capacity;
};
var fillBackground = (output, offset, width, format, background) => {
  const outputChannels = channels3(format);
  for (let x = 0; x < width; x += 1) {
    const pixel = offset + x * outputChannels;
    output[pixel] = background[0];
    output[pixel + 1] = background[1];
    output[pixel + 2] = background[2];
    if (outputChannels === 4)
      output[pixel + 3] = background[3];
  }
};
var writeContent = (source, sourceFormat, output, outputOffset, width, outputFormat2) => {
  const sourceChannels = channels3(sourceFormat);
  const outputChannels = channels3(outputFormat2);
  for (let x = 0; x < width; x += 1) {
    const sourceOffset = x * sourceChannels;
    const target = outputOffset + x * outputChannels;
    if (sourceFormat === "gray8") {
      const gray = byte(source[sourceOffset] ?? 0);
      output[target] = gray;
      if (outputChannels > 1) {
        output[target + 1] = gray;
        output[target + 2] = gray;
        if (outputChannels === 4)
          output[target + 3] = 255;
      }
    } else if (sourceFormat === "rgb8") {
      output[target] = byte(source[sourceOffset] ?? 0);
      output[target + 1] = byte(source[sourceOffset + 1] ?? 0);
      output[target + 2] = byte(source[sourceOffset + 2] ?? 0);
      if (outputChannels === 4)
        output[target + 3] = 255;
    } else {
      const alphaValue = clamp(source[sourceOffset + 3] ?? 0, 0, 255);
      const alpha = Math.round(alphaValue);
      const unpremultiply = alphaValue > 0 ? 255 / alphaValue : 0;
      output[target] = byte((source[sourceOffset] ?? 0) * unpremultiply);
      output[target + 1] = byte((source[sourceOffset + 1] ?? 0) * unpremultiply);
      output[target + 2] = byte((source[sourceOffset + 2] ?? 0) * unpremultiply);
      output[target + 3] = alpha;
    }
  }
};
var resizedBlocks = async function* (input2, sourceWidth, sourceHeight, sourceFormat, plan, outputFormat2) {
  const horizontal = coefficients(sourceWidth, plan.scaledWidth, plan.cropX, plan.contentWidth, plan.kernel);
  const vertical = coefficients(sourceHeight, plan.scaledHeight, plan.cropY, plan.contentHeight, plan.kernel);
  const sourceRows = rows(input2, sourceWidth, sourceHeight, sourceFormat)[Symbol.asyncIterator]();
  const sourceChannels = channels3(sourceFormat);
  const requiredSourceRows = new Uint8Array(sourceHeight);
  for (const sourceRow of vertical.indices)
    requiredSourceRows[sourceRow] = 1;
  const ringCapacity = verticalRingCapacity(vertical, plan.contentHeight);
  const retainedSourceRows = new Int32Array(ringCapacity);
  retainedSourceRows.fill(-1);
  const retainedRows = new Array(ringCapacity);
  const resizeHorizontal = horizontalKernel(sourceFormat);
  const outputChannels = channels3(outputFormat2);
  const outputStride = plan.canvasWidth * outputChannels;
  const blockCapacity = Math.min(outputBlockRows, plan.canvasHeight);
  let block = new Uint8Array(outputStride * blockCapacity);
  const accumulated = new Float32Array(plan.contentWidth * sourceChannels);
  let loadedRows = 0;
  let blockHeight = 0;
  let blockY = 0;
  try {
    for (let canvasY = 0; canvasY < plan.canvasHeight; canvasY += 1) {
      const blockOffset = blockHeight * outputStride;
      if (plan.background) {
        fillBackground(block, blockOffset, plan.canvasWidth, outputFormat2, plan.background);
      }
      const contentY = canvasY - plan.padY;
      if (contentY >= 0 && contentY < plan.contentHeight) {
        const first = vertical.offsets[contentY] ?? 0;
        const last = vertical.offsets[contentY + 1] ?? first;
        const maximumSourceRow = vertical.indices[last - 1];
        if (maximumSourceRow === void 0)
          throw invalidInput("Resize vertical coefficients are empty");
        while (loadedRows <= maximumSourceRow) {
          const next = await sourceRows.next();
          if (next.done)
            throw truncatedInput(`Resize input ended before row ${loadedRows}`);
          if (requiredSourceRows[loadedRows] !== 0) {
            const slot = loadedRows % ringCapacity;
            const resizedRow = retainedRows[slot] ?? new Float32Array(plan.contentWidth * sourceChannels);
            resizeHorizontal(next.value, plan.contentWidth, horizontal, resizedRow);
            retainedRows[slot] = resizedRow;
            retainedSourceRows[slot] = loadedRows;
          }
          loadedRows += 1;
        }
        accumulated.fill(0);
        for (let sampleIndex = first; sampleIndex < last; sampleIndex += 1) {
          const sourceY = vertical.indices[sampleIndex];
          const weight = vertical.weights[sampleIndex];
          const slot = sourceY === void 0 ? -1 : sourceY % ringCapacity;
          const row = slot >= 0 && retainedSourceRows[slot] === sourceY ? retainedRows[slot] : void 0;
          if (!row || weight === void 0)
            throw invalidInput("Resize source row is unavailable");
          for (let index = 0; index < accumulated.length; index += 1) {
            accumulated[index] = (accumulated[index] ?? 0) + (row[index] ?? 0) * weight;
          }
        }
        writeContent(accumulated, sourceFormat, block, blockOffset + plan.padX * outputChannels, plan.contentWidth, outputFormat2);
      }
      blockHeight += 1;
      if (blockHeight === blockCapacity) {
        yield {
          x: 0,
          y: blockY,
          width: plan.canvasWidth,
          height: blockHeight,
          stride: outputStride,
          format: outputFormat2,
          data: block
        };
        blockY += blockHeight;
        blockHeight = 0;
        const remaining = plan.canvasHeight - blockY;
        if (remaining > 0)
          block = new Uint8Array(outputStride * Math.min(blockCapacity, remaining));
      }
    }
    while (!(await sourceRows.next()).done) {
    }
    if (blockHeight > 0) {
      yield {
        x: 0,
        y: blockY,
        width: plan.canvasWidth,
        height: blockHeight,
        stride: outputStride,
        format: outputFormat2,
        data: block.subarray(0, outputStride * blockHeight)
      };
    }
  } finally {
    await sourceRows.return?.(void 0);
  }
};
var createResizeTransform = (width, height, pixelFormat, options2) => {
  const plan = resizePlan(width, height, options2);
  const format = resultFormat(pixelFormat, plan.background);
  const factorX = boxShrinkFactor(width, plan.scaledWidth, plan.kernel);
  const factorY = boxShrinkFactor(height, plan.scaledHeight, plan.kernel);
  const resizedWidth = width / factorX;
  const resizedHeight = height / factorY;
  return {
    width: plan.canvasWidth,
    height: plan.canvasHeight,
    pixelFormat: format,
    apply(blocks) {
      const shrunk = factorX === 1 && factorY === 1 ? blocks : boxShrinkBlocks(blocks, width, height, pixelFormat, factorX, factorY);
      return resizedBlocks(shrunk, resizedWidth, resizedHeight, pixelFormat, plan, format);
    }
  };
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/rotate.js
var tileSize2 = 32;
var outputBlockRows2 = 32;
var channels4 = (format) => {
  if (format === "gray8")
    return 1;
  if (format === "rgb8")
    return 3;
  if (format === "rgba8")
    return 4;
  throw invalidInput(`Rotate does not support ${format} pixels`);
};
var temporaryStorageError2 = (operation, error) => {
  if (error instanceof ImageError)
    return error;
  const code = error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : void 0;
  return new ImageError(code === "ENOSPC" || code === "EDQUOT" || code === "EFBIG" ? "LIMIT_EXCEEDED" : "UNSUPPORTED_OPERATION", `Rotate temporary storage ${operation} failed${code ? ` (${code})` : ""}`, { cause: error });
};
var writeAll2 = async (store, data, position) => {
  try {
    await store.write(position, data);
  } catch (error) {
    throw temporaryStorageError2("write", error);
  }
};
var readAll2 = async (store, data, position) => {
  try {
    await store.read(position, data);
  } catch (error) {
    throw temporaryStorageError2("read", error);
  }
};
var spoolTiles2 = async (store, blocks, width, height, format, channelCount) => {
  const sourceStride = width * channelCount;
  const tileStride = tileSize2 * channelCount;
  const tileBytes = tileStride * tileSize2;
  const tilesAcross = Math.ceil(width / tileSize2);
  const tileRow = new Uint8Array(tilesAcross * tileBytes);
  let receivedRows = 0;
  let tileY = 0;
  for await (const block of blocks) {
    if (block.x !== 0 || block.y !== receivedRows || block.width !== width || block.height < 1 || block.y + block.height > height || block.format !== format || block.stride < sourceStride || block.data.byteLength < block.stride * (block.height - 1) + sourceStride) {
      throw invalidInput("Rotate requires ordered, full-width pixel blocks");
    }
    for (let row = 0; row < block.height; row += 1) {
      const tileRowY = receivedRows % tileSize2;
      for (let tileX = 0; tileX < tilesAcross; tileX += 1) {
        const sourceX = tileX * tileSize2;
        const pixels = Math.min(tileSize2, width - sourceX);
        tileRow.set(block.data.subarray(row * block.stride + sourceX * channelCount, row * block.stride + (sourceX + pixels) * channelCount), tileX * tileBytes + tileRowY * tileStride);
      }
      receivedRows += 1;
      if (receivedRows % tileSize2 === 0) {
        await writeAll2(store, tileRow, tileY * tileRow.byteLength);
        tileRow.fill(0);
        tileY += 1;
      }
    }
  }
  if (receivedRows !== height)
    throw truncatedInput(`Rotate received ${receivedRows} of ${height} rows`);
  if (receivedRows % tileSize2 !== 0)
    await writeAll2(store, tileRow, tileY * tileRow.byteLength);
  return { tilesAcross, tileBytes };
};
var backgroundRgba = (background) => {
  if (background === void 0 || background === "transparent")
    return [0, 0, 0, 0];
  return [
    Number.parseInt(background.slice(1, 3), 16),
    Number.parseInt(background.slice(3, 5), 16),
    Number.parseInt(background.slice(5, 7), 16),
    background.length === 9 ? Number.parseInt(background.slice(7, 9), 16) : 255
  ];
};
var byte2 = (value) => Math.max(0, Math.min(255, Math.round(value)));
var rotatedBlocks = async function* (blocks, sourceWidth, sourceHeight, sourceFormat, degrees, background, outputWidth, outputHeight, outputFormat2, runtime) {
  const sourceChannels = channels4(sourceFormat);
  const outputChannels = channels4(outputFormat2);
  const outputStride = outputWidth * outputChannels;
  const radians = normalizedRotation(degrees) * Math.PI / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const tilesAcross = Math.ceil(sourceWidth / tileSize2);
  const tileRows = Math.ceil(sourceHeight / tileSize2);
  const tileBytes = tileSize2 * tileSize2 * sourceChannels;
  let store;
  let operationError;
  let cleanupError;
  try {
    try {
      store = await runtime.createTemporaryStore({
        expectedBytes: tilesAcross * tileRows * tileBytes,
        prefix: "purejsimage-rotate-"
      });
    } catch (error) {
      throw temporaryStorageError2("setup", error);
    }
    const spooled = await spoolTiles2(store, blocks, sourceWidth, sourceHeight, sourceFormat, sourceChannels);
    for (let outputY = 0; outputY < outputHeight; outputY += outputBlockRows2) {
      const blockHeight = Math.min(outputBlockRows2, outputHeight - outputY);
      const data = new Uint8Array(outputStride * blockHeight);
      const cachedTiles = /* @__PURE__ */ new Map();
      for (let outputXStart = 0; outputXStart < outputWidth; outputXStart += tileSize2) {
        const outputXEnd = Math.min(outputWidth, outputXStart + tileSize2);
        const centeredLeft = outputXStart + 0.5 - outputWidth / 2;
        const centeredRight = outputXEnd - 0.5 - outputWidth / 2;
        const centeredTop = outputY + 0.5 - outputHeight / 2;
        const centeredBottom = outputY + blockHeight - 0.5 - outputHeight / 2;
        let minimumSourceX = sourceWidth;
        let maximumSourceX = -1;
        let minimumSourceY = sourceHeight;
        let maximumSourceY = -1;
        for (const centeredX of [centeredLeft, centeredRight]) {
          for (const centeredY of [centeredTop, centeredBottom]) {
            const sourceX = cosine * centeredX + sine * centeredY + sourceWidth / 2 - 0.5;
            const sourceY = -sine * centeredX + cosine * centeredY + sourceHeight / 2 - 0.5;
            minimumSourceX = Math.min(minimumSourceX, Math.floor(sourceX));
            maximumSourceX = Math.max(maximumSourceX, Math.floor(sourceX) + 1);
            minimumSourceY = Math.min(minimumSourceY, Math.floor(sourceY));
            maximumSourceY = Math.max(maximumSourceY, Math.floor(sourceY) + 1);
          }
        }
        const firstTileX = Math.floor(Math.max(0, minimumSourceX) / tileSize2);
        const lastTileX = Math.floor(Math.min(sourceWidth - 1, maximumSourceX) / tileSize2);
        const firstTileY = Math.floor(Math.max(0, minimumSourceY) / tileSize2);
        const lastTileY = Math.floor(Math.min(sourceHeight - 1, maximumSourceY) / tileSize2);
        cachedTiles.clear();
        if (firstTileX <= lastTileX && firstTileY <= lastTileY) {
          for (let tileY = firstTileY; tileY <= lastTileY; tileY += 1) {
            for (let tileX = firstTileX; tileX <= lastTileX; tileX += 1) {
              const tileIndex = tileY * tilesAcross + tileX;
              const tile = new Uint8Array(spooled.tileBytes);
              await readAll2(store, tile, tileIndex * spooled.tileBytes);
              cachedTiles.set(tileIndex, tile);
            }
          }
        }
        for (let row = 0; row < blockHeight; row += 1) {
          const y = outputY + row;
          for (let x = outputXStart; x < outputXEnd; x += 1) {
            const outputX = x + 0.5 - outputWidth / 2;
            const outputYCentered = y + 0.5 - outputHeight / 2;
            const sourceX = cosine * outputX + sine * outputYCentered + sourceWidth / 2 - 0.5;
            const sourceY = -sine * outputX + cosine * outputYCentered + sourceHeight / 2 - 0.5;
            const left = Math.floor(sourceX);
            const top = Math.floor(sourceY);
            const fractionX = sourceX - left;
            const fractionY = sourceY - top;
            let alpha = 0;
            let red = 0;
            let green = 0;
            let blue = 0;
            for (let yOffset = 0; yOffset < 2; yOffset += 1) {
              const sampleY = top + yOffset;
              const weightY = yOffset === 0 ? 1 - fractionY : fractionY;
              for (let xOffset = 0; xOffset < 2; xOffset += 1) {
                const sampleX = left + xOffset;
                const weight = weightY * (xOffset === 0 ? 1 - fractionX : fractionX);
                let sampleRed = background[0];
                let sampleGreen = background[1];
                let sampleBlue = background[2];
                let sampleAlpha = background[3];
                if (sampleX >= 0 && sampleY >= 0 && sampleX < sourceWidth && sampleY < sourceHeight) {
                  const tileIndex = Math.floor(sampleY / tileSize2) * tilesAcross + Math.floor(sampleX / tileSize2);
                  const tile = cachedTiles.get(tileIndex);
                  if (!tile)
                    throw truncatedInput("Temporary rotation tile is missing");
                  const offset = (sampleY % tileSize2 * tileSize2 + sampleX % tileSize2) * sourceChannels;
                  sampleRed = tile[offset] ?? 0;
                  sampleGreen = sourceFormat === "gray8" ? sampleRed : tile[offset + 1] ?? 0;
                  sampleBlue = sourceFormat === "gray8" ? sampleRed : tile[offset + 2] ?? 0;
                  sampleAlpha = sourceFormat === "rgba8" ? tile[offset + 3] ?? 0 : 255;
                }
                const weightedAlpha = sampleAlpha / 255 * weight;
                alpha += weightedAlpha;
                red += sampleRed * weightedAlpha;
                green += sampleGreen * weightedAlpha;
                blue += sampleBlue * weightedAlpha;
              }
            }
            const target = row * outputStride + x * outputChannels;
            const outputRed = alpha === 0 ? 0 : byte2(red / alpha);
            const outputGreen = alpha === 0 ? 0 : byte2(green / alpha);
            const outputBlue = alpha === 0 ? 0 : byte2(blue / alpha);
            if (outputFormat2 === "gray8") {
              data[target] = outputRed;
            } else {
              data[target] = outputRed;
              data[target + 1] = outputGreen;
              data[target + 2] = outputBlue;
              if (outputFormat2 === "rgba8")
                data[target + 3] = byte2(alpha * 255);
            }
          }
        }
      }
      yield {
        x: 0,
        y: outputY,
        width: outputWidth,
        height: blockHeight,
        stride: outputStride,
        format: outputFormat2,
        data
      };
    }
  } catch (error) {
    operationError = error;
  } finally {
    if (store) {
      try {
        await store.close();
      } catch (error) {
        cleanupError = temporaryStorageError2("close", error);
      }
    }
  }
  if (operationError !== void 0)
    throw operationError;
  if (cleanupError)
    throw cleanupError;
};
var createRotationTransform = (width, height, format, degrees, backgroundOption, runtime) => {
  channels4(format);
  const dimensions = rotationDimensions(width, height, degrees);
  const background = backgroundRgba(backgroundOption);
  const pixelFormat = format === "rgba8" || background[3] < 255 ? "rgba8" : format === "gray8" ? "rgb8" : format;
  return {
    ...dimensions,
    pixelFormat,
    apply: (blocks) => rotatedBlocks(blocks, width, height, format, degrees, background, dimensions.width, dimensions.height, pixelFormat, runtime)
  };
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/executor.js
var containingAlignedRegion = (region2, sourceWidth, sourceHeight, step) => {
  const x = (region2.x / step | 0) * step;
  const y = (region2.y / step | 0) * step;
  const width = Math.min(sourceWidth, Math.ceil((region2.x + region2.width) / step) * step) - x;
  const height = Math.min(sourceHeight, Math.ceil((region2.y + region2.height) / step) * step) - y;
  return width < step || height < step || width % step || height % step ? void 0 : { x, y, width, height };
};
var selectDecodeScaleDenominator = (sourceWidth, sourceHeight, decoderRegion, stages, scaledDecode) => {
  const firstStage = stages[0];
  if (!scaledDecode || firstStage?.type !== "resize")
    return 1;
  const target = calculateResizeDimensions(decoderRegion.width, decoderRegion.height, firstStage);
  for (const denominator of [8, 4, 2]) {
    const region2 = containingAlignedRegion(decoderRegion, sourceWidth, sourceHeight, denominator);
    if (!region2)
      continue;
    const scaledWidth = region2.width / denominator;
    const scaledHeight = region2.height / denominator;
    if (scaledWidth < target.width || scaledHeight < target.height)
      continue;
    const scaled = calculateResizeDimensions(scaledWidth, scaledHeight, firstStage);
    if (scaled.width === target.width && scaled.height === target.height)
      return denominator;
  }
  return 1;
};
var orientationValue = (value) => {
  if (value === 2 || value === 3 || value === 4 || value === 5 || value === 6 || value === 7 || value === 8) {
    return value;
  }
  return 1;
};
var planOutput = (width, height, inputFormat, operations, sourceOrientation) => {
  let decoderRegion = { x: 0, y: 0, width, height };
  let format = inputFormat;
  let options2 = {};
  let autoOrientSeen = false;
  let window;
  let canPushCrop = sourceOrientation === 1;
  const stages = [];
  for (const operation of operations) {
    if (operation.type === "keepExif" || operation.type === "keepIcc")
      continue;
    if (operation.type === "encode") {
      format = operation.format;
      options2 = operation.options;
      continue;
    }
    if (operation.type === "window") {
      if (window)
        throw unsupportedOperation("Multiple window stages are not supported");
      if (stages.length > 0) {
        throw unsupportedOperation("Window must precede resize, rotation, flip, flop, and LUT stages");
      }
      window = operation;
    } else if (operation.type === "autoOrient") {
      if (autoOrientSeen)
        throw unsupportedOperation("Multiple auto-orient stages are not supported");
      autoOrientSeen = true;
      if (sourceOrientation !== 1) {
        canPushCrop = false;
        stages.push(operation);
      }
    } else if (operation.type === "crop") {
      if (canPushCrop && stages.length === 0) {
        if (operation.x + operation.width > decoderRegion.width || operation.y + operation.height > decoderRegion.height) {
          throw invalidInput(`Crop ${operation.x},${operation.y} ${operation.width}x${operation.height} exceeds ${decoderRegion.width}x${decoderRegion.height}`);
        }
        decoderRegion = {
          x: decoderRegion.x + operation.x,
          y: decoderRegion.y + operation.y,
          width: operation.width,
          height: operation.height
        };
      } else {
        canPushCrop = false;
        stages.push(operation);
      }
    } else {
      canPushCrop = false;
      stages.push(operation);
    }
  }
  return { format, options: options2, decoderRegion, stages, ...window === void 0 ? {} : { window } };
};
var validateCrop = (width, height, operation) => {
  if (operation.x + operation.width > width || operation.y + operation.height > height) {
    throw invalidInput(`Crop ${operation.x},${operation.y} ${operation.width}x${operation.height} exceeds ${width}x${height}`);
  }
};
var executePipeline = async (context, operations, sink, options2 = {}) => {
  let encoder;
  try {
    throwIfAborted(options2.signal);
    if (!context.codec.createDecoder) {
      throw unsupportedOperation(`${context.codec.format} decoding is not implemented`);
    }
    const needsOrientation = operations.some((operation) => operation.type === "autoOrient");
    const keepExif = operations.some((operation) => operation.type === "keepExif");
    const keepIcc = operations.some((operation) => operation.type === "keepIcc");
    if ((keepExif || keepIcc) && !context.codec.preservedMetadata) {
      throw unsupportedOperation(`${context.codec.format} metadata preservation is not implemented`);
    }
    const sourcePreservedMetadata = (keepExif || keepIcc) && context.codec.preservedMetadata ? await context.codec.preservedMetadata(context.source, context.limits, {
      exif: keepExif,
      icc: keepIcc,
      ...options2.signal === void 0 ? {} : { signal: options2.signal },
      ...context.frame === void 0 ? {} : { frame: context.frame },
      ...context.resolutionLevel === void 0 ? {} : { resolutionLevel: context.resolutionLevel }
    }) : {};
    const reoriented = operations.some((operation) => operation.type === "autoOrient" || operation.type === "rotate" || operation.type === "flip" || operation.type === "flop");
    const exif = keepExif && sourcePreservedMetadata.exif ? reoriented ? normalizeExifOrientation(sourcePreservedMetadata.exif) : sourcePreservedMetadata.exif : void 0;
    const icc = keepIcc ? sourcePreservedMetadata.icc : void 0;
    const sourceOrientation = needsOrientation ? orientationValue((await context.codec.metadata(context.source, context.limits, {
      ...options2.signal === void 0 ? {} : { signal: options2.signal },
      ...context.frame === void 0 ? {} : { frame: context.frame },
      ...context.resolutionLevel === void 0 ? {} : { resolutionLevel: context.resolutionLevel }
    })).orientation) : 1;
    const decoder = await context.codec.createDecoder(context.source, context.limits, {
      preserveIcc: icc !== void 0,
      tolerantDecoding: context.tolerantDecoding,
      ...options2.signal === void 0 ? {} : { signal: options2.signal },
      ...context.frame === void 0 ? {} : { frame: context.frame },
      ...context.resolutionLevel === void 0 ? {} : { resolutionLevel: context.resolutionLevel }
    });
    const plannedOutput = planOutput(decoder.width, decoder.height, context.codec.format, operations, sourceOrientation);
    const requestedRegion = plannedOutput.decoderRegion;
    const isFullFrame = requestedRegion.x === 0 && requestedRegion.y === 0 && requestedRegion.width === decoder.width && requestedRegion.height === decoder.height;
    const output = decoder.capabilities.regionDecode || isFullFrame ? plannedOutput : {
      ...plannedOutput,
      decoderRegion: {
        x: 0,
        y: 0,
        width: decoder.width,
        height: decoder.height
      },
      stages: [
        {
          type: "crop",
          x: requestedRegion.x,
          y: requestedRegion.y,
          width: requestedRegion.width,
          height: requestedRegion.height
        },
        ...plannedOutput.stages
      ]
    };
    const outputCodec = context.registry.get(output.format);
    if (!outputCodec?.createEncoder) {
      throw unsupportedOperation(`${output.format} encoding is not implemented`);
    }
    const scaleDenominator2 = selectDecodeScaleDenominator(decoder.width, decoder.height, output.decoderRegion, output.stages, decoder.capabilities.scaledDecode);
    const decoderRegion = containingAlignedRegion(output.decoderRegion, decoder.width, decoder.height, scaleDenominator2) ?? output.decoderRegion;
    let width = decoderRegion.width / scaleDenominator2;
    let height = decoderRegion.height / scaleDenominator2;
    const sourcePixelFormat = decoder.pixelFormat;
    if (output.window && !sourcePixelFormat.startsWith("gray")) {
      throw unsupportedOperation(`Window input must be grayscale, received ${sourcePixelFormat}`);
    }
    let pixelFormat = sourcePixelFormat;
    let blocks = decoder.decode(scaleDenominator2 === 1 ? {
      ...decoderRegion,
      ...options2.signal === void 0 ? {} : { signal: options2.signal }
    } : {
      x: decoderRegion.x / scaleDenominator2,
      y: decoderRegion.y / scaleDenominator2,
      width,
      height,
      scaleDenominator: scaleDenominator2,
      ...options2.signal === void 0 ? {} : { signal: options2.signal }
    });
    const normalizeForTransforms = output.stages.some((operation) => operation.type !== "encode" && operation.type !== "window");
    const normalizeForEncoder = !outputCodec.encoderPixelFormats?.includes(sourcePixelFormat);
    if (normalizeForTransforms || normalizeForEncoder) {
      blocks = normalizePixelBlocks(blocks, sourcePixelFormat, {
        ...options2.signal === void 0 ? {} : { signal: options2.signal },
        ...output.window === void 0 ? {} : {
          displayRanges: [
            {
              black: output.window.options.center - output.window.options.width / 2,
              white: output.window.options.center + output.window.options.width / 2
            }
          ]
        }
      });
      pixelFormat = normalizedPixelFormat(sourcePixelFormat);
    }
    for (const operation of output.stages) {
      if (operation.type === "encode" || operation.type === "window")
        continue;
      if (operation.type === "lut") {
        blocks = applyLutPixelBlocks(blocks, pixelFormat, operation.options, options2);
        pixelFormat = operation.options.format;
      } else if (operation.type === "crop") {
        validateCrop(width, height, operation);
        blocks = cropPixelBlocks(blocks, width, height, pixelFormat, operation);
        width = operation.width;
        height = operation.height;
      } else if (operation.type === "resize") {
        const resize = createResizeTransform(width, height, pixelFormat, operation);
        width = resize.width;
        height = resize.height;
        pixelFormat = resize.pixelFormat;
        blocks = resize.apply(blocks);
      } else if (operation.type === "autoOrient") {
        const orientation = createOrientationTransform(width, height, pixelFormat, sourceOrientation, context.runtime);
        width = orientation.width;
        height = orientation.height;
        blocks = orientation.apply(blocks);
      } else if (operation.type === "flip" || operation.type === "flop") {
        const orientation = createOrientationTransform(width, height, pixelFormat, operation.type === "flip" ? 4 : 2, context.runtime);
        blocks = orientation.apply(blocks);
      } else if (operation.type === "rotate") {
        const degrees = normalizedRotation(operation.degrees);
        if (degrees === 0)
          continue;
        if (degrees === 90 || degrees === 180 || degrees === 270) {
          const orientation = createOrientationTransform(width, height, pixelFormat, degrees === 90 ? 6 : degrees === 180 ? 3 : 8, context.runtime);
          width = orientation.width;
          height = orientation.height;
          blocks = orientation.apply(blocks);
        } else {
          const rotation = createRotationTransform(width, height, pixelFormat, degrees, operation.options.background, context.runtime);
          width = rotation.width;
          height = rotation.height;
          pixelFormat = rotation.pixelFormat;
          blocks = rotation.apply(blocks);
        }
      }
      throwIfAborted(options2.signal);
      validateImageDimensions(width, height, 1, context.limits);
    }
    validateImageDimensions(width, height, 1, context.limits);
    encoder = await outputCodec.createEncoder(sink, {
      width,
      height,
      pixelFormat,
      options: output.options,
      runtime: context.runtime,
      limits: context.limits,
      ...options2.signal === void 0 ? {} : { signal: options2.signal },
      ...!exif && !icc ? {} : {
        metadata: {
          ...exif ? { exif } : {},
          ...icc ? { icc } : {}
        }
      }
    });
    for await (const block of blocks) {
      try {
        throwIfAborted(options2.signal);
        await encoder.write(block);
        throwIfAborted(options2.signal);
      } finally {
        block.release?.();
      }
    }
    await encoder.finish();
    throwIfAborted(options2.signal);
    await sink.close();
  } catch (error) {
    try {
      await encoder?.abort?.(error);
    } finally {
      await sink.abort(error);
    }
    throw error;
  }
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/source-identity-contract.js
var imageSourceIdentity = Symbol("purejsimage.imageSourceIdentity");
var sessionCounter = 0;
var createSourceSessionIdentity = (size) => Object.freeze({
  kind: "session",
  strength: "session",
  stability: "instance",
  id: `${++sessionCounter}`,
  size
});
var fallbackIdentities = /* @__PURE__ */ new WeakMap();
var inheritImageSourceIdentity = async (source) => {
  const identify = source[imageSourceIdentity];
  if (identify !== void 0)
    return identify.call(source);
  let identity = fallbackIdentities.get(source);
  if (identity === void 0) {
    identity = createSourceSessionIdentity(source.size);
    fallbackIdentities.set(source, identity);
  }
  return identity;
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/source.js
var sourceSessionStart = Symbol("purejsimage.sourceSessionStart");
var sourceSessionEnd = Symbol("purejsimage.sourceSessionEnd");
var stableSourceBuffers = Symbol("purejsimage.stableSourceBuffers");
var isSessionManagedSource = (source) => sourceSessionStart in source && typeof source[sourceSessionStart] === "function" && sourceSessionEnd in source && typeof source[sourceSessionEnd] === "function";
var hasStableSourceBuffers = (source) => stableSourceBuffers in source && source[stableSourceBuffers] === true;
var withSourceSession = async (source, operation) => {
  if (!isSessionManagedSource(source))
    return operation();
  source[sourceSessionStart]();
  const outcome = await Promise.resolve().then(operation).then((value) => ({ kind: "success", value }), (error) => ({ kind: "failure", error }));
  try {
    await source[sourceSessionEnd]();
  } catch (releaseError) {
    if (outcome.kind === "success")
      throw releaseError;
  }
  if (outcome.kind === "failure")
    throw outcome.error;
  return outcome.value;
};
var defaultBufferBytes = 262144;
var defaultBufferSlots = 4;
var readLength = (size, offset, length) => {
  if (!Number.isSafeInteger(offset) || offset < 0)
    throw invalidInput("Read offset must be non-negative");
  if (!Number.isSafeInteger(length) || length < 0)
    throw invalidInput("Read length must be non-negative");
  return offset >= size ? 0 : Math.min(length, size - offset);
};
var MemorySource = class {
  size;
  #data;
  #identity;
  constructor(data, options2 = {}) {
    this.#data = data instanceof Uint8Array ? data : new Uint8Array(data);
    this.size = this.#data.byteLength;
    if (options2.identity !== void 0 && options2.identity.size !== this.size) {
      throw invalidInput("Invalid source identity size");
    }
    this.#identity = options2.identity === void 0 ? createSourceSessionIdentity(this.size) : Object.freeze({ ...options2.identity });
  }
  [imageSourceIdentity]() {
    return this.#identity;
  }
  async read(offset, length, options2 = {}) {
    throwIfAborted(options2.signal);
    const available = readLength(this.size, offset, length);
    return this.#data.subarray(offset, offset + available);
  }
};
var BlobSource = class {
  size;
  [stableSourceBuffers] = true;
  #blob;
  #identity;
  constructor(blob) {
    this.#blob = blob;
    this.size = blob.size;
    const fileLike = blob;
    this.#identity = typeof fileLike === "object" && fileLike !== null && "name" in fileLike && typeof fileLike.name === "string" && "lastModified" in fileLike && typeof fileLike.lastModified === "number" ? Object.freeze({
      kind: "local-file",
      strength: "weak",
      stability: "metadata",
      nameOrPath: fileLike.name,
      size: this.size,
      lastModified: fileLike.lastModified
    }) : createSourceSessionIdentity(this.size);
  }
  [imageSourceIdentity]() {
    return this.#identity;
  }
  async read(offset, length, options2 = {}) {
    throwIfAborted(options2.signal);
    const available = readLength(this.size, offset, length);
    const data = new Uint8Array(await this.#blob.slice(offset, offset + available).arrayBuffer());
    throwIfAborted(options2.signal);
    return data;
  }
};
var ValidatedSource = class {
  size;
  #source;
  constructor(source) {
    this.#source = source;
    this.size = source.size;
  }
  [imageSourceIdentity]() {
    return inheritImageSourceIdentity(this.#source);
  }
  [sourceSessionStart]() {
    if (isSessionManagedSource(this.#source))
      this.#source[sourceSessionStart]();
  }
  async [sourceSessionEnd]() {
    if (isSessionManagedSource(this.#source))
      await this.#source[sourceSessionEnd]();
  }
  async read(offset, length, options2 = {}) {
    throwIfAborted(options2.signal);
    const expected = readLength(this.size, offset, length);
    if (expected === 0)
      return new Uint8Array();
    let data;
    try {
      data = await this.#source.read(offset, length, options2);
    } catch (cause) {
      throwIfAborted(options2.signal);
      if (cause instanceof ImageError)
        throw cause;
      throw new ImageError("INVALID_INPUT", `ImageSource read failed at offset ${offset} for ${length} bytes`, { cause });
    }
    throwIfAborted(options2.signal);
    if (!(data instanceof Uint8Array)) {
      throw invalidInput(`ImageSource read at offset ${offset} did not return a Uint8Array`);
    }
    if (data.byteLength < expected) {
      throw truncatedInput(`ImageSource returned ${data.byteLength} of ${expected} bytes at offset ${offset}`);
    }
    if (data.byteLength > expected) {
      throw invalidInput(`ImageSource returned ${data.byteLength} bytes for a ${expected}-byte read at offset ${offset}`);
    }
    return data;
  }
};
var SignalBoundSource = class {
  size;
  source;
  #signal;
  constructor(source, signal) {
    this.source = source;
    this.size = source.size;
    this.#signal = signal;
  }
  [imageSourceIdentity]() {
    return inheritImageSourceIdentity(this.source);
  }
  [sourceSessionStart]() {
    if (isSessionManagedSource(this.source))
      this.source[sourceSessionStart]();
  }
  async [sourceSessionEnd]() {
    if (isSessionManagedSource(this.source))
      await this.source[sourceSessionEnd]();
  }
  read(offset, length, options2 = {}) {
    const signal = combineAbortSignals(this.#signal, options2.signal);
    throwIfAborted(signal);
    return this.source.read(offset, length, { signal });
  }
};
var StableSignalBoundSource = class extends SignalBoundSource {
  [stableSourceBuffers] = true;
  #stableSource;
  #signal;
  constructor(source, signal) {
    super(source, signal);
    this.#stableSource = source;
    this.#signal = signal;
  }
  read(offset, length, options2 = {}) {
    const signal = combineAbortSignals(this.#signal, options2.signal);
    throwIfAborted(signal);
    return this.#stableSource.read(offset, length, { signal });
  }
};
var bindImageSourceSignal = (source, signal) => {
  if (signal === void 0)
    return source;
  return hasStableSourceBuffers(source) ? new StableSignalBoundSource(source, signal) : new SignalBoundSource(source, signal);
};
var BufferedSource = class {
  size;
  #source;
  #bufferBytes;
  #buffers = [];
  #accessCounter = 0;
  constructor(source, bufferBytes2 = defaultBufferBytes) {
    if (!Number.isSafeInteger(bufferBytes2) || bufferBytes2 < 1) {
      throw invalidInput("Source buffer size must be a positive safe integer");
    }
    this.#source = source;
    this.#bufferBytes = bufferBytes2;
    this.size = source.size;
  }
  [imageSourceIdentity]() {
    return inheritImageSourceIdentity(this.#source);
  }
  [sourceSessionStart]() {
    if (isSessionManagedSource(this.#source))
      this.#source[sourceSessionStart]();
  }
  async [sourceSessionEnd]() {
    if (isSessionManagedSource(this.#source))
      await this.#source[sourceSessionEnd]();
  }
  #coveringBuffer(position) {
    let covering;
    for (const buffer of this.#buffers) {
      if (position >= buffer.start && position < buffer.start + buffer.data.byteLength && (!covering || buffer.start + buffer.data.byteLength > covering.start + covering.data.byteLength)) {
        covering = buffer;
      }
    }
    return covering;
  }
  #readCached(offset, length) {
    const end = offset + length;
    let position = offset;
    while (position < end) {
      const buffer = this.#coveringBuffer(position);
      if (!buffer)
        return void 0;
      position = Math.min(end, buffer.start + buffer.data.byteLength);
    }
    const output = new Uint8Array(length);
    position = offset;
    while (position < end) {
      const buffer = this.#coveringBuffer(position);
      if (!buffer)
        return void 0;
      const amount = Math.min(end, buffer.start + buffer.data.byteLength) - position;
      output.set(buffer.data.subarray(position - buffer.start, position - buffer.start + amount), position - offset);
      buffer.lastUsed = ++this.#accessCounter;
      position += amount;
    }
    return output;
  }
  #storeBuffer(buffer) {
    if (this.#buffers.length < defaultBufferSlots) {
      this.#buffers.push(buffer);
      return;
    }
    let oldest = 0;
    for (let index = 1; index < this.#buffers.length; index += 1) {
      if ((this.#buffers[index]?.lastUsed ?? 0) < (this.#buffers[oldest]?.lastUsed ?? 0)) {
        oldest = index;
      }
    }
    this.#buffers[oldest] = buffer;
  }
  async read(offset, length, options2 = {}) {
    throwIfAborted(options2.signal);
    const available = readLength(this.size, offset, length);
    if (available === 0)
      return new Uint8Array();
    for (const buffer of this.#buffers) {
      const bufferOffset = offset - buffer.start;
      if (bufferOffset >= 0 && bufferOffset + available <= buffer.data.byteLength) {
        buffer.lastUsed = ++this.#accessCounter;
        return buffer.data.subarray(bufferOffset, bufferOffset + available);
      }
    }
    const cached = this.#readCached(offset, available);
    if (cached)
      return cached;
    if (available >= this.#bufferBytes)
      return this.#source.read(offset, available, options2);
    const firstRegion = Math.floor(offset / this.#bufferBytes) * this.#bufferBytes;
    const lastRegion = Math.floor((offset + available - 1) / this.#bufferBytes) * this.#bufferBytes;
    for (let regionStart = firstRegion; regionStart <= lastRegion; regionStart += this.#bufferBytes) {
      throwIfAborted(options2.signal);
      if (!this.#buffers.some((buffer) => buffer.start === regionStart)) {
        const amount = Math.min(this.size - regionStart, this.#bufferBytes);
        const data = hasStableSourceBuffers(this.#source) ? await this.#source.read(regionStart, amount, options2) : Uint8Array.from(await this.#source.read(regionStart, amount, options2));
        this.#storeBuffer({ data, lastUsed: ++this.#accessCounter, start: regionStart });
      }
    }
    throwIfAborted(options2.signal);
    return this.#readCached(offset, available) ?? this.#source.read(offset, available, options2);
  }
};
var createImageSource = async (input2, limits2, options2 = {}) => {
  throwIfAborted(options2.signal);
  let source;
  if (input2 instanceof Blob)
    source = new BlobSource(input2);
  else if (input2 instanceof Uint8Array || input2 instanceof ArrayBuffer)
    source = new MemorySource(input2);
  else if (typeof input2 === "object" && input2 !== null && "size" in input2 && typeof input2.size === "number" && "read" in input2 && typeof input2.read === "function")
    source = new ValidatedSource(input2);
  else
    throw invalidInput("Unsupported image input");
  validateInputSize(source.size, limits2);
  throwIfAborted(options2.signal);
  return source instanceof MemorySource || source instanceof BufferedSource ? source : new BufferedSource(source);
};
var readExactly = async (source, offset, length, options2 = {}) => {
  const data = await source.read(offset, length, options2);
  if (data.byteLength !== length) {
    throw truncatedInput(`Expected ${length} bytes at offset ${offset}, received ${data.byteLength}`);
  }
  return data;
};
var SourceReader = class {
  #source;
  #blockSize;
  #buffer = new Uint8Array();
  #bufferStart = 0;
  position = 0;
  constructor(source, offset = 0, blockSize = 65536) {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > source.size) {
      throw invalidInput(`Invalid reader offset: ${offset}`);
    }
    this.#source = source;
    this.#blockSize = blockSize;
    this.position = offset;
  }
  async readByte() {
    const bytes = await this.read(1);
    const value = bytes[0];
    if (value === void 0)
      throw truncatedInput(`Expected a byte at offset ${this.position - 1}`);
    return value;
  }
  async read(length) {
    if (!Number.isSafeInteger(length) || length < 0)
      throw invalidInput("Read length must be non-negative");
    if (length === 0)
      return new Uint8Array();
    const bufferOffset = this.position - this.#bufferStart;
    if (bufferOffset >= 0 && bufferOffset + length <= this.#buffer.byteLength) {
      const data2 = this.#buffer.subarray(bufferOffset, bufferOffset + length);
      this.position += length;
      return data2;
    }
    const remaining = this.#source.size - this.position;
    const amount = Math.min(remaining, Math.max(length, this.#blockSize));
    this.#bufferStart = this.position;
    this.#buffer = await this.#source.read(this.position, amount);
    if (this.#buffer.byteLength < length) {
      throw truncatedInput(`Expected ${length} bytes at offset ${this.position}`);
    }
    const data = this.#buffer.subarray(0, length);
    this.position += length;
    return data;
  }
  skip(length) {
    if (!Number.isSafeInteger(length) || length < 0)
      throw invalidInput("Skip length must be non-negative");
    const next = this.position + length;
    if (next > this.#source.size)
      throw truncatedInput(`Skip exceeds input size at offset ${this.position}`);
    this.position = next;
  }
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/image-core.js
var _a;
var Image = class {
  #context;
  #operations;
  constructor(context, operations = []) {
    this.#context = context;
    this.#operations = operations;
  }
  static async open(input2, registry, platform, options2 = {}) {
    if (options2.frame !== void 0 && (!Number.isSafeInteger(options2.frame) || options2.frame < 0)) {
      throw invalidInput("frame must be a non-negative safe integer");
    }
    if (options2.resolutionLevel !== void 0 && (!Number.isSafeInteger(options2.resolutionLevel) || options2.resolutionLevel < 0)) {
      throw invalidInput("resolutionLevel must be a non-negative safe integer");
    }
    if (options2.tolerantDecoding !== void 0 && typeof options2.tolerantDecoding !== "boolean") {
      throw invalidInput("tolerantDecoding must be a boolean");
    }
    const limits2 = resolveLimits(options2.limits);
    throwIfAborted(options2.signal);
    const source = await platform.createImageSource(input2, limits2, options2);
    const codec = await withSourceSession(source, () => registry.detect(source, options2));
    if (options2.frame !== void 0 && options2.frame !== 0 && codec.selection?.frames !== true) {
      throw unsupportedOperation("Only frame 0 can be selected; later frame selection is unsupported");
    }
    if (options2.resolutionLevel !== void 0 && options2.resolutionLevel !== 0 && codec.selection?.resolutionLevels !== true) {
      throw unsupportedOperation(`${codec.format} does not support reduced-resolution selection`);
    }
    return new _a({
      source,
      codec,
      frame: options2.frame,
      resolutionLevel: options2.resolutionLevel,
      tolerantDecoding: options2.tolerantDecoding ?? true,
      registry,
      limits: limits2,
      platform,
      runtime: platform.runtime,
      metadataPromise: void 0
    });
  }
  async metadata(options2 = {}) {
    const load = () => {
      const source = bindImageSourceSignal(this.#context.source, options2.signal);
      return withSourceSession(source, () => this.#context.codec.metadata(source, this.#context.limits, {
        ...options2.signal === void 0 ? {} : { signal: options2.signal },
        ...this.#context.frame === void 0 ? {} : { frame: this.#context.frame },
        ...this.#context.resolutionLevel === void 0 ? {} : { resolutionLevel: this.#context.resolutionLevel }
      }));
    };
    let metadataPromise;
    if (options2.signal === void 0) {
      metadataPromise = this.#context.metadataPromise ?? load();
      this.#context.metadataPromise = metadataPromise;
    } else {
      metadataPromise = load();
    }
    const sourceMetadata = await metadataPromise;
    throwIfAborted(options2.signal);
    return planMetadata(sourceMetadata, this.#operations, this.#context.limits);
  }
  autoOrient() {
    return this.#append(Object.freeze({ type: "autoOrient" }));
  }
  keepExif() {
    return this.#append(Object.freeze({ type: "keepExif" }));
  }
  keepIcc() {
    return this.#append(Object.freeze({ type: "keepIcc" }));
  }
  crop(options2) {
    return this.#append(createCropOperation(options2));
  }
  resize(options2) {
    return this.#append(createResizeOperation(options2));
  }
  window(options2) {
    return this.#append(createWindowOperation(options2));
  }
  lut(options2) {
    return this.#append(createLutOperation(options2));
  }
  rotate(degrees, options2 = {}) {
    return this.#append(createRotateOperation(degrees, options2));
  }
  flip() {
    return this.#append(Object.freeze({ type: "flip" }));
  }
  flop() {
    return this.#append(Object.freeze({ type: "flop" }));
  }
  encode(format, options2 = {}) {
    if (format === "avif") {
      return this.#append(createAvifEncodeOperation("background" in options2 ? { background: options2.background } : {}));
    }
    if (format === "hdr") {
      return this.#append(createHdrEncodeOperation({
        ..."exposure" in options2 && options2.exposure !== void 0 ? { exposure: options2.exposure } : {},
        ..."gamma" in options2 && options2.gamma !== void 0 ? { gamma: options2.gamma } : {}
      }));
    }
    if (format === "jpeg") {
      return this.#append(createJpegEncodeOperation({
        ..."quality" in options2 && options2.quality !== void 0 ? { quality: options2.quality } : {},
        ..."progressive" in options2 && options2.progressive !== void 0 ? { progressive: options2.progressive } : {},
        ..."background" in options2 && options2.background !== void 0 ? { background: options2.background } : {},
        ..."chromaSubsampling" in options2 && options2.chromaSubsampling !== void 0 ? { chromaSubsampling: options2.chromaSubsampling } : {},
        ..."restartInterval" in options2 && options2.restartInterval !== void 0 ? { restartInterval: options2.restartInterval } : {}
      }));
    }
    if (format === "png") {
      return this.#append(createPngEncodeOperation({
        ..."compressionLevel" in options2 && options2.compressionLevel !== void 0 ? { compressionLevel: options2.compressionLevel } : {}
      }));
    }
    if (format === "bmp") {
      return this.#append(createBmpEncodeOperation({
        ..."alpha" in options2 && options2.alpha !== void 0 ? { alpha: options2.alpha } : {}
      }));
    }
    if (format === "netpbm") {
      return this.#append(createNetpbmEncodeOperation({
        ..."format" in options2 && (options2.format === "pbm" || options2.format === "pgm" || options2.format === "ppm" || options2.format === "pam" || options2.format === "pfm") ? { format: options2.format } : {},
        ..."ascii" in options2 && options2.ascii !== void 0 ? { ascii: options2.ascii } : {},
        ..."bitDepth" in options2 && options2.bitDepth !== void 0 ? { bitDepth: options2.bitDepth } : {},
        ..."endian" in options2 && options2.endian !== void 0 ? { endian: options2.endian } : {},
        ..."scale" in options2 && options2.scale !== void 0 ? { scale: options2.scale } : {}
      }));
    }
    if (format === "qoi") {
      return this.#append(createQoiEncodeOperation({
        ..."channels" in options2 && options2.channels !== void 0 ? { channels: options2.channels } : {},
        ..."colorspace" in options2 && options2.colorspace !== void 0 ? { colorspace: options2.colorspace } : {}
      }));
    }
    if (format === "tga") {
      return this.#append(createTgaEncodeOperation({
        ..."alpha" in options2 && options2.alpha !== void 0 ? { alpha: options2.alpha } : {},
        ..."rle" in options2 && options2.rle !== void 0 ? { rle: options2.rle } : {}
      }));
    }
    if (format === "tiff") {
      return this.#append(createTiffEncodeOperation({
        ..."compression" in options2 && options2.compression !== void 0 ? { compression: options2.compression } : {},
        ..."predictor" in options2 && options2.predictor !== void 0 ? { predictor: options2.predictor } : {},
        ..."layout" in options2 && options2.layout !== void 0 ? { layout: options2.layout } : {},
        ..."compressionLevel" in options2 && options2.compressionLevel !== void 0 ? { compressionLevel: options2.compressionLevel } : {},
        ..."rowsPerStrip" in options2 && options2.rowsPerStrip !== void 0 ? { rowsPerStrip: options2.rowsPerStrip } : {},
        ..."tileWidth" in options2 && options2.tileWidth !== void 0 ? { tileWidth: options2.tileWidth } : {},
        ..."tileHeight" in options2 && options2.tileHeight !== void 0 ? { tileHeight: options2.tileHeight } : {},
        ..."format" in options2 && (options2.format === "auto" || options2.format === "classic" || options2.format === "bigtiff") ? { format: options2.format } : {}
      }));
    }
    return this.#append(createWebpEncodeOperation({
      ..."lossless" in options2 && options2.lossless !== void 0 ? { lossless: options2.lossless } : {},
      ..."quality" in options2 && options2.quality !== void 0 ? { quality: options2.quality } : {}
    }));
  }
  avif(options2 = {}) {
    return this.#append(createAvifEncodeOperation(options2));
  }
  jpeg(options2 = {}) {
    return this.#append(createJpegEncodeOperation(options2));
  }
  png(options2 = {}) {
    return this.#append(createPngEncodeOperation(options2));
  }
  webp(options2 = {}) {
    return this.#append(createWebpEncodeOperation(options2));
  }
  bmp(options2 = {}) {
    return this.#append(createBmpEncodeOperation(options2));
  }
  hdr(options2 = {}) {
    return this.#append(createHdrEncodeOperation(options2));
  }
  qoi(options2 = {}) {
    return this.#append(createQoiEncodeOperation(options2));
  }
  netpbm(options2 = {}) {
    return this.#append(createNetpbmEncodeOperation(options2));
  }
  pbm(options2 = {}) {
    return this.#append(createNetpbmEncodeOperation({ ...options2, format: "pbm" }));
  }
  pgm(options2 = {}) {
    return this.#append(createNetpbmEncodeOperation({ ...options2, format: "pgm" }));
  }
  ppm(options2 = {}) {
    return this.#append(createNetpbmEncodeOperation({ ...options2, format: "ppm" }));
  }
  pam(options2 = {}) {
    return this.#append(createNetpbmEncodeOperation({ ...options2, format: "pam" }));
  }
  pfm(options2 = {}) {
    return this.#append(createNetpbmEncodeOperation({ ...options2, format: "pfm" }));
  }
  tga(options2 = {}) {
    return this.#append(createTgaEncodeOperation(options2));
  }
  tiff(options2 = {}) {
    return this.#append(createTiffEncodeOperation(options2));
  }
  async toBuffer(options2 = {}) {
    const output = this.#context.platform.createCollectedOutput();
    await this.toSink(output.sink, options2);
    throwIfAborted(options2.signal);
    return output.result();
  }
  async toUint8Array(options2 = {}) {
    return this.toBuffer(options2);
  }
  async toBlob(options2 = {}) {
    const metadata = await this.metadata(options2);
    const mimeType = this.#context.registry.get(metadata.format)?.mimeTypes[0];
    const output = await this.toBuffer(options2);
    throwIfAborted(options2.signal);
    return new Blob([Uint8Array.from(output)], {
      type: mimeType ?? "application/octet-stream"
    });
  }
  async toSink(sink, options2 = {}) {
    const source = bindImageSourceSignal(this.#context.source, options2.signal);
    await withSourceSession(source, () => executePipeline({ ...this.#context, source }, this.#operations, sink, options2));
  }
  async toFile(path, options2 = {}) {
    const createFileSink = this.#context.platform.createFileSink;
    if (!createFileSink) {
      throw unsupportedOperation("File path output is not available in this runtime");
    }
    await this.toSink(createFileSink(path), options2);
  }
  #append(operation) {
    return new _a(this.#context, Object.freeze([...this.#operations, operation]));
  }
};
_a = Image;
var createImageLibraryForPlatform = (registration, platform) => {
  const registry = new CodecRegistry(resolveCodecRegistration(registration));
  return Object.freeze({
    formats: () => registry.formats(),
    open: (input2, options2) => Image.open(input2, registry, platform, options2)
  });
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/memory-temporary-store.js
var memoryTemporaryStoreLimit = 64 * 1024 * 1024;
var memoryChunkBytes = 1024 * 1024;
var MemoryTemporaryStore = class {
  #expectedBytes;
  #chunks = /* @__PURE__ */ new Map();
  #closed = false;
  constructor(expectedBytes) {
    this.#expectedBytes = expectedBytes;
  }
  async read(position, target) {
    if (this.#closed)
      throw new Error("Temporary store is closed");
    if (position < 0 || position + target.byteLength > this.#expectedBytes) {
      throw new Error("Temporary read exceeds its bounded store");
    }
    let copied = 0;
    while (copied < target.byteLength) {
      const absolute = position + copied;
      const chunkIndex = Math.floor(absolute / memoryChunkBytes);
      const chunkOffset = absolute % memoryChunkBytes;
      const amount = Math.min(target.byteLength - copied, memoryChunkBytes - chunkOffset);
      const chunk = this.#chunks.get(chunkIndex);
      if (!chunk)
        throw new Error("Temporary data is truncated");
      target.set(chunk.subarray(chunkOffset, chunkOffset + amount), copied);
      copied += amount;
    }
  }
  async write(position, data) {
    if (this.#closed)
      throw new Error("Temporary store is closed");
    if (position < 0 || position + data.byteLength > this.#expectedBytes) {
      throw new Error("Temporary write exceeds its bounded store");
    }
    let copied = 0;
    while (copied < data.byteLength) {
      const absolute = position + copied;
      const chunkIndex = Math.floor(absolute / memoryChunkBytes);
      const chunkOffset = absolute % memoryChunkBytes;
      const amount = Math.min(data.byteLength - copied, memoryChunkBytes - chunkOffset);
      let chunk = this.#chunks.get(chunkIndex);
      if (!chunk) {
        chunk = new Uint8Array(Math.min(memoryChunkBytes, this.#expectedBytes - chunkIndex * memoryChunkBytes));
        this.#chunks.set(chunkIndex, chunk);
      }
      chunk.set(data.subarray(copied, copied + amount), chunkOffset);
      copied += amount;
    }
  }
  async close() {
    this.#closed = true;
    this.#chunks.clear();
  }
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/browser-runtime.js
var indexedDbChunkBytes = 4 * 1024;
var indexedDbStoreName = "chunks";
var temporaryStoreSequence = 0;
var temporaryStoreName = (prefix) => {
  temporaryStoreSequence += 1;
  return `${prefix}${Date.now().toString(36)}-${temporaryStoreSequence.toString(36)}`;
};
var OpfsTemporaryStore = class {
  #directory;
  #name;
  #handle;
  #writer;
  #file;
  #closed = false;
  constructor(directory, name, handle) {
    this.#directory = directory;
    this.#name = name;
    this.#handle = handle;
  }
  async #seal() {
    if (this.#writer) {
      await this.#writer.close();
      this.#writer = void 0;
    }
    this.#file ??= await this.#handle.getFile();
    return this.#file;
  }
  async read(position, target) {
    if (this.#closed)
      throw new Error("Temporary store is closed");
    const file = await this.#seal();
    const data = new Uint8Array(await file.slice(position, position + target.byteLength).arrayBuffer());
    if (data.byteLength !== target.byteLength)
      throw new Error("Temporary data is truncated");
    target.set(data);
  }
  async write(position, data) {
    if (this.#closed)
      throw new Error("Temporary store is closed");
    if (this.#file)
      throw new Error("Cannot write temporary data after reading it");
    this.#writer ??= await this.#handle.createWritable({ keepExistingData: true });
    await this.#writer.seek(position);
    await this.#writer.write(Uint8Array.from(data));
  }
  async close() {
    if (this.#closed)
      return;
    this.#closed = true;
    let closeError;
    try {
      await this.#writer?.close();
    } catch (error) {
      closeError = error;
    }
    this.#writer = void 0;
    this.#file = void 0;
    try {
      await this.#directory.removeEntry(this.#name);
    } catch (error) {
      closeError ??= error;
    }
    if (closeError !== void 0)
      throw closeError;
  }
};
var requestResult = (request) => new Promise((resolve, reject) => {
  request.addEventListener("success", () => resolve(request.result), { once: true });
  request.addEventListener("error", () => reject(request.error), { once: true });
});
var transactionCompletion = (transaction) => new Promise((resolve, reject) => {
  transaction.addEventListener("complete", () => resolve(), { once: true });
  transaction.addEventListener("error", () => reject(transaction.error ?? new Error("IndexedDB transaction failed")), { once: true });
  transaction.addEventListener("abort", () => reject(transaction.error ?? new Error("IndexedDB transaction was aborted")), { once: true });
});
var IndexedDbTemporaryStore = class {
  #database;
  #databaseName;
  #expectedBytes;
  #closed = false;
  constructor(database, databaseName, expectedBytes) {
    this.#database = database;
    this.#databaseName = databaseName;
    this.#expectedBytes = expectedBytes;
  }
  async read(position, target) {
    if (this.#closed)
      throw new Error("Temporary store is closed");
    if (position < 0 || position + target.byteLength > this.#expectedBytes) {
      throw new Error("Temporary read exceeds its bounded store");
    }
    const transaction = this.#database.transaction(indexedDbStoreName, "readonly");
    const completion = transactionCompletion(transaction);
    const store = transaction.objectStore(indexedDbStoreName);
    let copied = 0;
    while (copied < target.byteLength) {
      const absolute = position + copied;
      const chunkIndex = Math.floor(absolute / indexedDbChunkBytes);
      const chunkOffset = absolute % indexedDbChunkBytes;
      const amount = Math.min(target.byteLength - copied, indexedDbChunkBytes - chunkOffset);
      const result = await requestResult(store.get(chunkIndex));
      if (!(result instanceof Uint8Array) || chunkOffset + amount > result.byteLength) {
        throw new Error("Temporary data is truncated");
      }
      target.set(result.subarray(chunkOffset, chunkOffset + amount), copied);
      copied += amount;
    }
    await completion;
  }
  async write(position, data) {
    if (this.#closed)
      throw new Error("Temporary store is closed");
    if (position < 0 || position + data.byteLength > this.#expectedBytes) {
      throw new Error("Temporary write exceeds its bounded store");
    }
    const transaction = this.#database.transaction(indexedDbStoreName, "readwrite");
    const completion = transactionCompletion(transaction);
    const store = transaction.objectStore(indexedDbStoreName);
    let copied = 0;
    while (copied < data.byteLength) {
      const absolute = position + copied;
      const chunkIndex = Math.floor(absolute / indexedDbChunkBytes);
      const chunkOffset = absolute % indexedDbChunkBytes;
      const amount = Math.min(data.byteLength - copied, indexedDbChunkBytes - chunkOffset);
      const chunkBytes = Math.min(indexedDbChunkBytes, this.#expectedBytes - chunkIndex * indexedDbChunkBytes);
      let chunk;
      if (chunkOffset === 0 && amount === chunkBytes) {
        chunk = data.slice(copied, copied + amount);
      } else {
        const result = await requestResult(store.get(chunkIndex));
        if (result !== void 0 && !(result instanceof Uint8Array)) {
          throw new Error("Temporary data has an invalid type");
        }
        chunk = result instanceof Uint8Array ? result : new Uint8Array(chunkBytes);
        chunk.set(data.subarray(copied, copied + amount), chunkOffset);
      }
      await requestResult(store.put(chunk, chunkIndex));
      copied += amount;
    }
    await completion;
  }
  async close() {
    if (this.#closed)
      return;
    this.#closed = true;
    this.#database.close();
    await new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase(this.#databaseName);
      request.addEventListener("success", () => resolve(), { once: true });
      request.addEventListener("error", () => reject(request.error), { once: true });
      request.addEventListener("blocked", () => reject(new Error("IndexedDB cleanup was blocked")), {
        once: true
      });
    });
  }
};
var createOpfsTemporaryStore = async (options2) => {
  if (typeof navigator === "undefined") {
    return void 0;
  }
  const storage = navigator.storage;
  if (!storage || typeof storage.getDirectory !== "function")
    return void 0;
  try {
    const directory = await storage.getDirectory();
    const name = temporaryStoreName(options2.prefix);
    const handle = await directory.getFileHandle(name, { create: true });
    return new OpfsTemporaryStore(directory, name, handle);
  } catch {
    return void 0;
  }
};
var createIndexedDbTemporaryStore = async (options2) => {
  if (typeof indexedDB === "undefined")
    return void 0;
  const name = temporaryStoreName(options2.prefix);
  try {
    const request = indexedDB.open(name, 1);
    request.addEventListener("upgradeneeded", () => {
      request.result.createObjectStore(indexedDbStoreName);
    }, { once: true });
    const database = await requestResult(request);
    return new IndexedDbTemporaryStore(database, name, options2.expectedBytes);
  } catch {
    try {
      indexedDB.deleteDatabase(name);
    } catch {
    }
    return void 0;
  }
};
var createTemporaryStore = async (options2) => {
  const opfs = await createOpfsTemporaryStore(options2);
  if (opfs)
    return opfs;
  if (options2.expectedBytes <= memoryTemporaryStoreLimit) {
    return new MemoryTemporaryStore(options2.expectedBytes);
  }
  const indexedDb = await createIndexedDbTemporaryStore(options2);
  if (indexedDb)
    return indexedDb;
  throw unsupportedOperation(`Browser temporary storage is unavailable and ${options2.expectedBytes} bytes exceeds the 64 MiB memory fallback`);
};
var BrowserDeflateEncoder = class {
  #writer;
  #reader;
  #completion;
  #finished = false;
  constructor(onData) {
    if (typeof CompressionStream !== "function") {
      throw unsupportedOperation("This browser does not provide CompressionStream");
    }
    const stream = new CompressionStream("deflate");
    this.#writer = stream.writable.getWriter();
    const reader = stream.readable.getReader();
    this.#reader = reader;
    this.#completion = (async () => {
      while (true) {
        const result = await reader.read();
        if (result.done)
          return;
        await onData(result.value);
      }
    })();
  }
  async write(data) {
    if (this.#finished)
      throw new Error("Deflate encoder is already finished");
    await this.#writer.write(Uint8Array.from(data));
  }
  async finish() {
    if (this.#finished)
      throw new Error("Deflate encoder is already finished");
    this.#finished = true;
    await this.#writer.close();
    await this.#completion;
    this.#reader.releaseLock();
  }
  async abort(reason) {
    this.#finished = true;
    try {
      await this.#writer.abort(reason);
    } catch {
    }
    try {
      await this.#completion;
    } catch {
    }
    this.#reader.releaseLock();
  }
};
var validateBrowserDeflateOptions = (options2) => {
  if (options2.level !== 6) {
    throw unsupportedOperation("Browser Deflate compression supports the default compressionLevel (6) only");
  }
};
var browserRuntime = Object.freeze({
  createTemporaryStore,
  createDeflateEncoder(options2, onData) {
    validateBrowserDeflateOptions(options2);
    return new BrowserDeflateEncoder(onData);
  },
  async deflate(data, options2) {
    validateBrowserDeflateOptions(options2);
    const chunks = [];
    let length = 0;
    const encoder = new BrowserDeflateEncoder(async (chunk) => {
      const owned = Uint8Array.from(chunk);
      chunks.push(owned);
      length += owned.byteLength;
    });
    await encoder.write(data);
    await encoder.finish();
    const output = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      output.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return output;
  }
});

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/sink.js
var Uint8ArraySink = class {
  #chunks = [];
  #closed = false;
  async write(chunk) {
    if (this.#closed)
      throw new Error("Cannot write to a closed sink");
    this.#chunks.push(chunk.slice());
  }
  async close() {
    this.#closed = true;
  }
  async abort(_reason) {
    this.#chunks.length = 0;
    this.#closed = true;
  }
  toUint8Array() {
    let length = 0;
    for (const chunk of this.#chunks)
      length += chunk.byteLength;
    const output = new Uint8Array(length);
    let offset = 0;
    for (const chunk of this.#chunks) {
      output.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return output;
  }
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/browser-platform.js
var browserPlatform = Object.freeze({
  runtime: browserRuntime,
  createImageSource(input2, limits2, options2) {
    return createImageSource(input2, limits2, options2);
  },
  createCollectedOutput() {
    const sink = new Uint8ArraySink();
    return { sink, result: () => sink.toUint8Array() };
  }
});

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/browser.js
var createImageLibrary = (registration) => createImageLibraryForPlatform(registration, browserPlatform);

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/helpers.js
var ascii = (data, offset, length) => {
  let value = "";
  for (let index = offset; index < offset + length; index += 1) {
    const byte6 = data[index];
    if (byte6 === void 0)
      throw invalidInput("String extends beyond available image data");
    value += String.fromCharCode(byte6);
  }
  return value;
};
var uint16BigEndian = (data, offset) => {
  const high = data[offset];
  const low = data[offset + 1];
  if (high === void 0 || low === void 0)
    throw invalidInput("16-bit value is truncated");
  return high * 256 + low;
};
var uint32BigEndian2 = (data, offset) => {
  const first = data[offset];
  const second = data[offset + 1];
  const third = data[offset + 2];
  const fourth = data[offset + 3];
  if (first === void 0 || second === void 0 || third === void 0 || fourth === void 0) {
    throw invalidInput("32-bit value is truncated");
  }
  return first * 16777216 + second * 65536 + third * 256 + fourth;
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/icc.js
var ICC_HEADER_BYTES = 128;
var MAX_ICC_PROFILE_BYTES = 16 * 1024 * 1024;
var SRGB_ENCODE_STEPS = 4095;
var byte3 = (data, offset) => data[offset] ?? 0;
var uint16 = (data, offset) => {
  if (offset < 0 || offset + 2 > data.byteLength)
    throw truncatedInput("ICC value is truncated");
  return byte3(data, offset) * 256 + byte3(data, offset + 1);
};
var uint32 = (data, offset) => {
  if (offset < 0 || offset + 4 > data.byteLength)
    throw truncatedInput("ICC value is truncated");
  return byte3(data, offset) * 16777216 + byte3(data, offset + 1) * 65536 + byte3(data, offset + 2) * 256 + byte3(data, offset + 3);
};
var fixed = (data, offset) => {
  const unsigned = uint32(data, offset);
  return (unsigned >= 2147483648 ? unsigned - 4294967296 : unsigned) / 65536;
};
var signature = (data, offset) => String.fromCharCode(byte3(data, offset), byte3(data, offset + 1), byte3(data, offset + 2), byte3(data, offset + 3));
var tags = (profile, profileBytes) => {
  const count = uint32(profile, ICC_HEADER_BYTES);
  if (count > 4096 || ICC_HEADER_BYTES + 4 + count * 12 > profileBytes) {
    throw invalidInput("ICC tag table is invalid");
  }
  const output = /* @__PURE__ */ new Map();
  for (let index = 0; index < count; index += 1) {
    const entry = ICC_HEADER_BYTES + 4 + index * 12;
    const name = signature(profile, entry);
    const offset = uint32(profile, entry + 4);
    const size = uint32(profile, entry + 8);
    if (size < 8 || offset < ICC_HEADER_BYTES || offset + size > profileBytes) {
      throw invalidInput(`ICC tag ${name} has an invalid extent`);
    }
    output.set(name, { offset, size });
  }
  return output;
};
var validatedProfile = (profile) => {
  if (profile.byteLength < ICC_HEADER_BYTES + 4)
    throw truncatedInput("ICC profile is truncated");
  const profileBytes = uint32(profile, 0);
  if (profileBytes < ICC_HEADER_BYTES + 4 || profileBytes > profile.byteLength || profile.byteLength > MAX_ICC_PROFILE_BYTES || profileBytes > MAX_ICC_PROFILE_BYTES || signature(profile, 36) !== "acsp") {
    throw invalidInput("ICC profile header is invalid");
  }
  return { profileBytes, allTags: tags(profile, profileBytes) };
};
var requiredTag = (allTags, name) => {
  const tag = allTags.get(name);
  if (!tag)
    throw invalidInput(`ICC profile is missing ${name}`);
  return tag;
};
var xyzTag = (profile, tag) => {
  if (tag.size < 20 || signature(profile, tag.offset) !== "XYZ ") {
    throw invalidInput("ICC colorant tag is not XYZ data");
  }
  return [
    fixed(profile, tag.offset + 8),
    fixed(profile, tag.offset + 12),
    fixed(profile, tag.offset + 16)
  ];
};
var curveValue = (profile, tag, input2) => {
  const type = signature(profile, tag.offset);
  if (type === "curv") {
    const count = uint32(profile, tag.offset + 8);
    if (count === 0)
      return input2;
    if (count === 1) {
      if (tag.size < 14)
        throw truncatedInput("ICC gamma curve is truncated");
      return input2 ** (uint16(profile, tag.offset + 12) / 256);
    }
    if (count > 65536 || 12 + count * 2 > tag.size) {
      throw invalidInput("ICC sampled curve is invalid");
    }
    const position = input2 * (count - 1);
    const low = Math.floor(position);
    const high = Math.min(count - 1, low + 1);
    const fraction = position - low;
    const first = uint16(profile, tag.offset + 12 + low * 2);
    const second = uint16(profile, tag.offset + 12 + high * 2);
    return (first + (second - first) * fraction) / 65535;
  }
  if (type !== "para" || tag.size < 16) {
    throw invalidInput(`ICC tone curve type ${type} is unsupported`);
  }
  const functionType = uint16(profile, tag.offset + 8);
  const parameterCount = [1, 3, 4, 5, 7][functionType];
  if (parameterCount === void 0 || 12 + parameterCount * 4 > tag.size) {
    throw invalidInput(`ICC parametric curve ${functionType} is unsupported`);
  }
  const parameter = (index) => fixed(profile, tag.offset + 12 + index * 4);
  const g = parameter(0);
  if (functionType === 0)
    return input2 ** g;
  const a = parameter(1);
  const b = parameter(2);
  const threshold = functionType < 3 ? -b / a : parameter(4);
  if (input2 >= threshold) {
    const powered = (a * input2 + b) ** g;
    if (functionType === 2)
      return powered + parameter(3);
    if (functionType === 4)
      return powered + parameter(5);
    return powered;
  }
  if (functionType < 2)
    return 0;
  if (functionType === 2)
    return parameter(3);
  const c = parameter(3);
  return c * input2 + (functionType === 4 ? parameter(6) : 0);
};
var curveLut = (profile, tag) => Float32Array.from({ length: 256 }, (_, value) => curveValue(profile, tag, value / 255));
var curveAt = (profile, offset, end) => {
  if (offset < 0 || offset + 12 > end)
    throw truncatedInput("ICC curve set is truncated");
  const type = signature(profile, offset);
  let size;
  if (type === "curv") {
    const count = uint32(profile, offset + 8);
    if (count > 65536)
      throw invalidInput("ICC sampled curve is invalid");
    size = 12 + count * 2;
  } else if (type === "para") {
    const functionType = uint16(profile, offset + 8);
    const parameterCount = [1, 3, 4, 5, 7][functionType];
    if (parameterCount === void 0) {
      throw invalidInput(`ICC parametric curve ${functionType} is unsupported`);
    }
    size = 12 + parameterCount * 4;
  } else {
    throw invalidInput(`ICC tone curve type ${type} is unsupported`);
  }
  if (offset + size > end)
    throw truncatedInput("ICC curve set is truncated");
  return { tag: { offset, size }, next: offset + (size + 3 & ~3) };
};
var curveSet = (profile, tag, relativeOffset, channels8, entries) => {
  if (relativeOffset === 0) {
    const identity = Float32Array.from({ length: entries }, (_, index) => index / (entries - 1));
    return Array.from({ length: channels8 }, () => identity);
  }
  if (relativeOffset < 32 || relativeOffset >= tag.size) {
    throw invalidInput("ICC mAB curve offset is invalid");
  }
  const end = tag.offset + tag.size;
  let offset = tag.offset + relativeOffset;
  const output = [];
  for (let channel3 = 0; channel3 < channels8; channel3 += 1) {
    const curve = curveAt(profile, offset, end);
    output.push(Float32Array.from({ length: entries }, (_, index) => curveValue(profile, curve.tag, index / (entries - 1))));
    offset = curve.next;
  }
  return output;
};
var cachedSrgbEncodeLut;
var srgbEncodeLut = () => {
  if (cachedSrgbEncodeLut)
    return cachedSrgbEncodeLut;
  cachedSrgbEncodeLut = Uint8Array.from({ length: SRGB_ENCODE_STEPS + 1 }, (_, index) => {
    const linear = index / SRGB_ENCODE_STEPS;
    const encoded = linear <= 31308e-7 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055;
    return Math.round(encoded * 255);
  });
  return cachedSrgbEncodeLut;
};
var multiply3x3 = (left, right) => {
  const output = new Float64Array(9);
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 3; column += 1) {
      output[row * 3 + column] = (left[row * 3] ?? 0) * (right[column] ?? 0) + (left[row * 3 + 1] ?? 0) * (right[3 + column] ?? 0) + (left[row * 3 + 2] ?? 0) * (right[6 + column] ?? 0);
    }
  }
  return output;
};
var multiplyMatrixVector = (matrix, vector) => [
  (matrix[0] ?? 0) * vector[0] + (matrix[1] ?? 0) * vector[1] + (matrix[2] ?? 0) * vector[2],
  (matrix[3] ?? 0) * vector[0] + (matrix[4] ?? 0) * vector[1] + (matrix[5] ?? 0) * vector[2],
  (matrix[6] ?? 0) * vector[0] + (matrix[7] ?? 0) * vector[1] + (matrix[8] ?? 0) * vector[2]
];
var inverse3x3 = (matrix) => {
  const a = matrix[0] ?? 0;
  const b = matrix[1] ?? 0;
  const c = matrix[2] ?? 0;
  const d = matrix[3] ?? 0;
  const e = matrix[4] ?? 0;
  const f = matrix[5] ?? 0;
  const g = matrix[6] ?? 0;
  const h = matrix[7] ?? 0;
  const i = matrix[8] ?? 0;
  const determinant = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
    throw invalidInput("RGB chromaticities do not form an invertible color space");
  }
  const scale = 1 / determinant;
  return Float64Array.of((e * i - f * h) * scale, (c * h - b * i) * scale, (b * f - c * e) * scale, (f * g - d * i) * scale, (a * i - c * g) * scale, (c * d - a * f) * scale, (d * h - e * g) * scale, (b * g - a * h) * scale, (a * e - b * d) * scale);
};
var xyzToSrgb = Float64Array.of(3.2404542, -1.5371385, -0.4985314, -0.969266, 1.8760108, 0.041556, 0.0556434, -0.2040259, 1.0572252);
var transformFromMatrixAndCurves = (matrix, redCurve, greenCurve, blueCurve) => {
  const contribution = (curve, scale) => Float32Array.from(curve, (value) => value * scale);
  return {
    kind: "rgb",
    method: "matrix",
    redToRed: contribution(redCurve, matrix[0] ?? 0),
    redToGreen: contribution(redCurve, matrix[3] ?? 0),
    redToBlue: contribution(redCurve, matrix[6] ?? 0),
    greenToRed: contribution(greenCurve, matrix[1] ?? 0),
    greenToGreen: contribution(greenCurve, matrix[4] ?? 0),
    greenToBlue: contribution(greenCurve, matrix[7] ?? 0),
    blueToRed: contribution(blueCurve, matrix[2] ?? 0),
    blueToGreen: contribution(blueCurve, matrix[5] ?? 0),
    blueToBlue: contribution(blueCurve, matrix[8] ?? 0),
    encode: srgbEncodeLut()
  };
};
var mabMatrix = (profile, tag, relativeOffset) => {
  if (relativeOffset === 0) {
    return Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0);
  }
  if (relativeOffset < 32 || relativeOffset + 48 > tag.size) {
    throw invalidInput("ICC mAB matrix offset is invalid");
  }
  const offset = tag.offset + relativeOffset;
  return Float64Array.from({ length: 12 }, (_, index) => fixed(profile, offset + index * 4));
};
var rgbLutTransform = (profile, tag, pcs) => {
  if (tag.size < 32 || signature(profile, tag.offset) !== "mAB ") {
    throw unsupportedOperation("RGB ICC A2B0 must use a supported mAB transform");
  }
  const inputChannels = byte3(profile, tag.offset + 8);
  const outputChannels = byte3(profile, tag.offset + 9);
  if (inputChannels !== 3 || outputChannels !== 3) {
    throw unsupportedOperation("RGB ICC mAB transforms must use three input and output channels");
  }
  const outputCurveOffset = uint32(profile, tag.offset + 12);
  const matrixOffset = uint32(profile, tag.offset + 16);
  const middleCurveOffset = uint32(profile, tag.offset + 20);
  const clutOffset = uint32(profile, tag.offset + 24);
  const inputCurveOffset = uint32(profile, tag.offset + 28);
  if (clutOffset < 32 || clutOffset + 20 > tag.size) {
    throw invalidInput("ICC mAB CLUT offset is invalid");
  }
  const clutHeader = tag.offset + clutOffset;
  const gridPoints = [
    byte3(profile, clutHeader),
    byte3(profile, clutHeader + 1),
    byte3(profile, clutHeader + 2)
  ];
  if (gridPoints.some((value) => value < 2 || value > 33)) {
    throw unsupportedOperation("RGB ICC mAB CLUT grid dimensions are unsupported");
  }
  const precision = byte3(profile, clutHeader + 16);
  if (precision !== 1 && precision !== 2) {
    throw invalidInput("ICC mAB CLUT precision must be one or two bytes");
  }
  const clutValues = (gridPoints[0] ?? 0) * (gridPoints[1] ?? 0) * (gridPoints[2] ?? 0) * 3;
  const clutBytes = clutValues * precision;
  if (clutOffset + 20 + clutBytes > tag.size)
    throw truncatedInput("ICC mAB CLUT is truncated");
  const clut = new Uint16Array(clutValues);
  const clutData = clutHeader + 20;
  for (let index = 0; index < clutValues; index += 1) {
    clut[index] = precision === 1 ? byte3(profile, clutData + index) * 257 : uint16(profile, clutData + index * 2);
  }
  return {
    kind: "rgb",
    method: "lut",
    inputCurves: curveSet(profile, tag, inputCurveOffset, 3, 256),
    gridPoints,
    clut,
    middleCurves: curveSet(profile, tag, middleCurveOffset, 3, SRGB_ENCODE_STEPS + 1),
    matrix: mabMatrix(profile, tag, matrixOffset),
    outputCurves: curveSet(profile, tag, outputCurveOffset, 3, SRGB_ENCODE_STEPS + 1),
    pcs,
    encode: srgbEncodeLut()
  };
};
var rgbTransform = (profile, allTags, pcs) => {
  const matrixAndCurves = allTags.has("rXYZ") && allTags.has("gXYZ") && allTags.has("bXYZ") && allTags.has("rTRC") && allTags.has("gTRC") && allTags.has("bTRC");
  if (!matrixAndCurves) {
    return rgbLutTransform(profile, requiredTag(allTags, "A2B0"), pcs);
  }
  const red = xyzTag(profile, requiredTag(allTags, "rXYZ"));
  const green = xyzTag(profile, requiredTag(allTags, "gXYZ"));
  const blue = xyzTag(profile, requiredTag(allTags, "bXYZ"));
  const colorants = Float64Array.of(red[0], green[0], blue[0], red[1], green[1], blue[1], red[2], green[2], blue[2]);
  const d50ToD65 = Float64Array.of(0.9555766, -0.0230393, 0.0631636, -0.0282895, 1.0099416, 0.0210077, 0.0122982, -0.020483, 1.3299098);
  const matrix = multiply3x3(xyzToSrgb, multiply3x3(d50ToD65, colorants));
  const redCurve = curveLut(profile, requiredTag(allTags, "rTRC"));
  const greenCurve = curveLut(profile, requiredTag(allTags, "gTRC"));
  const blueCurve = curveLut(profile, requiredTag(allTags, "bTRC"));
  return transformFromMatrixAndCurves(matrix, redCurve, greenCurve, blueCurve);
};
var chromaticityXyz = (x, y) => {
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y <= 0 || x + y > 1) {
    throw invalidInput("PNG cHRM contains an invalid chromaticity");
  }
  return [x / y, 1, (1 - x - y) / y];
};
var chromaticityMatrix = (chromaticities) => {
  const red = chromaticityXyz(chromaticities.redX, chromaticities.redY);
  const green = chromaticityXyz(chromaticities.greenX, chromaticities.greenY);
  const blue = chromaticityXyz(chromaticities.blueX, chromaticities.blueY);
  const white = chromaticityXyz(chromaticities.whiteX, chromaticities.whiteY);
  const primaries = Float64Array.of(red[0], green[0], blue[0], red[1], green[1], blue[1], red[2], green[2], blue[2]);
  const scales = multiplyMatrixVector(inverse3x3(primaries), white);
  if (scales.some((scale) => !Number.isFinite(scale) || scale <= 0)) {
    throw invalidInput("PNG cHRM primaries do not contain the declared white point");
  }
  const sourceToXyz = Float64Array.of(red[0] * scales[0], green[0] * scales[1], blue[0] * scales[2], red[1] * scales[0], green[1] * scales[1], blue[1] * scales[2], red[2] * scales[0], green[2] * scales[1], blue[2] * scales[2]);
  const bradford = Float64Array.of(0.8951, 0.2664, -0.1614, -0.7502, 1.7135, 0.0367, 0.0389, -0.0685, 1.0296);
  const inverseBradford = Float64Array.of(0.9869929, -0.1470543, 0.1599627, 0.4323053, 0.5183603, 0.0492912, -85287e-7, 0.0400428, 0.9684867);
  const sourceCone = multiplyMatrixVector(bradford, white);
  const destinationCone = multiplyMatrixVector(bradford, [0.95047, 1, 1.08883]);
  if (sourceCone.some((value) => !Number.isFinite(value) || Math.abs(value) < 1e-12)) {
    throw invalidInput("PNG cHRM white point cannot be chromatically adapted");
  }
  const adaptation = multiply3x3(inverseBradford, multiply3x3(Float64Array.of(destinationCone[0] / sourceCone[0], 0, 0, 0, destinationCone[1] / sourceCone[1], 0, 0, 0, destinationCone[2] / sourceCone[2]), bradford));
  return multiply3x3(xyzToSrgb, multiply3x3(adaptation, sourceToXyz));
};
var createPngColorTransform = (gamma, chromaticities) => {
  if (!Number.isFinite(gamma) || gamma <= 0)
    throw invalidInput("PNG gAMA value must be positive");
  const curve = Float32Array.from({ length: 256 }, (_, value) => (value / 255) ** (1 / gamma));
  const matrix = chromaticities ? chromaticityMatrix(chromaticities) : Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1);
  return transformFromMatrixAndCurves(matrix, curve, curve, curve);
};
var createPngGrayTransform = (gamma) => {
  if (!Number.isFinite(gamma) || gamma <= 0)
    throw invalidInput("PNG gAMA value must be positive");
  const encode = srgbEncodeLut();
  return Uint8Array.from({ length: 256 }, (_, value) => {
    const linear = (value / 255) ** (1 / gamma);
    return encode[Math.round(linear * SRGB_ENCODE_STEPS)] ?? 0;
  });
};
var nclxChromaticities = (primaries) => {
  if (primaries === 1) {
    return {
      whiteX: 0.3127,
      whiteY: 0.329,
      redX: 0.64,
      redY: 0.33,
      greenX: 0.3,
      greenY: 0.6,
      blueX: 0.15,
      blueY: 0.06
    };
  }
  if (primaries === 9) {
    return {
      whiteX: 0.3127,
      whiteY: 0.329,
      redX: 0.708,
      redY: 0.292,
      greenX: 0.17,
      greenY: 0.797,
      blueX: 0.131,
      blueY: 0.046
    };
  }
  if (primaries === 12) {
    return {
      whiteX: 0.3127,
      whiteY: 0.329,
      redX: 0.68,
      redY: 0.32,
      greenX: 0.265,
      greenY: 0.69,
      blueX: 0.15,
      blueY: 0.06
    };
  }
  throw unsupportedOperation(`NCLX color primaries ${primaries} are not supported`);
};
var nclxToLinear = (transferCharacteristics, encoded) => {
  if (transferCharacteristics === 8)
    return encoded;
  if (transferCharacteristics === 13) {
    return encoded <= 0.04045 ? encoded / 12.92 : ((encoded + 0.055) / 1.055) ** 2.4;
  }
  if (transferCharacteristics === 1 || transferCharacteristics === 6) {
    return encoded < 0.081 ? encoded / 4.5 : ((encoded + 0.099) / 1.099) ** (1 / 0.45);
  }
  if (transferCharacteristics === 14 || transferCharacteristics === 15) {
    return encoded < 0.08145 ? encoded / 4.5 : ((encoded + 0.0993) / 1.0993) ** (1 / 0.45);
  }
  if (transferCharacteristics === 16) {
    const m1 = 2610 / 16384;
    const m2 = 2523 / 32;
    const c1 = 3424 / 4096;
    const c2 = 2413 / 128;
    const c3 = 2392 / 128;
    const signal = Math.max(encoded, 0) ** (1 / m2);
    const numerator = Math.max(signal - c1, 0);
    const denominator = c2 - c3 * signal;
    return denominator <= 0 ? 1e4 / 203 : (numerator / denominator) ** (1 / m1) * 1e4 / 203;
  }
  if (transferCharacteristics === 18) {
    return encoded <= 0.5 ? encoded * encoded / 3 : (Math.exp((encoded - 0.55991073) / 0.17883277) + 0.28466892) / 12;
  }
  throw unsupportedOperation(`NCLX transfer characteristics ${transferCharacteristics} are not supported`);
};
var cachedNclxTransforms = /* @__PURE__ */ new Map();
var createNclxSrgbTransform = (primaries, transferCharacteristics) => {
  const key = `${primaries}:${transferCharacteristics}`;
  const cached = cachedNclxTransforms.get(key);
  if (cached)
    return cached;
  const curve = Float32Array.from({ length: 256 }, (_, value) => nclxToLinear(transferCharacteristics, value / 255));
  const transform = transformFromMatrixAndCurves(chromaticityMatrix(nclxChromaticities(primaries)), curve, curve, curve);
  cachedNclxTransforms.set(key, transform);
  return transform;
};
var createDisplayP3Transform = () => createNclxSrgbTransform(12, 13);
var sampledTable = (profile, offset, entries, input2) => {
  const position = input2 * (entries - 1);
  const low = Math.floor(position);
  const high = Math.min(entries - 1, low + 1);
  const fraction = position - low;
  const first = uint16(profile, offset + low * 2);
  const second = uint16(profile, offset + high * 2);
  return (first + (second - first) * fraction) / 65535;
};
var cmykInputAxis = (profile, tableOffset, entries, gridPoints) => {
  const low = new Uint8Array(256);
  const fraction = new Float32Array(256);
  for (let value = 0; value < 256; value += 1) {
    const position = sampledTable(profile, tableOffset, entries, value / 255) * (gridPoints - 1);
    low[value] = Math.min(gridPoints - 2, Math.floor(position));
    fraction[value] = position - (low[value] ?? 0);
  }
  return { low, fraction };
};
var cmykTransform = (profile, allTags, pcs) => {
  const tag = requiredTag(allTags, "A2B0");
  if (signature(profile, tag.offset) !== "mft2" || tag.size < 52) {
    throw invalidInput("CMYK ICC profile must provide a lut16 A2B0 transform");
  }
  const inputChannels = byte3(profile, tag.offset + 8);
  const outputChannels = byte3(profile, tag.offset + 9);
  const gridPoints = byte3(profile, tag.offset + 10);
  const inputEntries = uint16(profile, tag.offset + 48);
  const outputEntries = uint16(profile, tag.offset + 50);
  if (inputChannels !== 4 || outputChannels !== 3 || gridPoints < 2 || gridPoints > 33 || inputEntries < 2 || outputEntries < 2) {
    throw invalidInput("CMYK ICC lut16 dimensions are unsupported");
  }
  const inputBytes = inputChannels * inputEntries * 2;
  const clutValues = gridPoints ** inputChannels * outputChannels;
  const clutBytes = clutValues * 2;
  const outputBytes = outputChannels * outputEntries * 2;
  if (52 + inputBytes + clutBytes + outputBytes > tag.size) {
    throw truncatedInput("CMYK ICC lut16 data is truncated");
  }
  const inputOffset = tag.offset + 52;
  const clutOffset = inputOffset + inputBytes;
  const outputOffset = clutOffset + clutBytes;
  const clut = new Uint16Array(clutValues);
  for (let index = 0; index < clutValues; index += 1) {
    clut[index] = uint16(profile, clutOffset + index * 2);
  }
  const outputTables = new Uint16Array(outputChannels * outputEntries);
  for (let index = 0; index < outputTables.length; index += 1) {
    outputTables[index] = uint16(profile, outputOffset + index * 2);
  }
  return {
    kind: "cmyk",
    gridPoints,
    cyan: cmykInputAxis(profile, inputOffset, inputEntries, gridPoints),
    magenta: cmykInputAxis(profile, inputOffset + inputEntries * 2, inputEntries, gridPoints),
    yellow: cmykInputAxis(profile, inputOffset + inputEntries * 4, inputEntries, gridPoints),
    black: cmykInputAxis(profile, inputOffset + inputEntries * 6, inputEntries, gridPoints),
    clut,
    outputTables,
    outputEntries,
    pcs,
    encode: srgbEncodeLut()
  };
};
var parseJpegIccTransform = (profile) => {
  const { allTags } = validatedProfile(profile);
  const colorSpace2 = signature(profile, 16);
  const pcs = signature(profile, 20);
  if (pcs !== "Lab " && pcs !== "XYZ ")
    throw invalidInput(`ICC PCS ${pcs} is unsupported`);
  if (colorSpace2 === "RGB ")
    return rgbTransform(profile, allTags, pcs);
  if (colorSpace2 === "CMYK")
    return cmykTransform(profile, allTags, pcs);
  throw invalidInput(`ICC input color space ${colorSpace2} is unsupported`);
};
var parseRgbIccTransform = (profile) => {
  const transform = parseJpegIccTransform(profile);
  if (transform.kind !== "rgb") {
    throw invalidInput("Embedded ICC profile must use the RGB input color space");
  }
  return transform;
};
var encodeLinear = (value, table2) => {
  const index = Math.round(Math.max(0, Math.min(1, value)) * SRGB_ENCODE_STEPS);
  return table2[index] ?? 0;
};
var sampleCurveLut = (curve, input2) => {
  const position = Math.max(0, Math.min(1, input2)) * (curve.length - 1);
  const low = Math.floor(position);
  const high = Math.min(curve.length - 1, low + 1);
  const fraction = position - low;
  const first = curve[low] ?? 0;
  return first + ((curve[high] ?? first) - first) * fraction;
};
var applyRgbLutPixels = (data, channels8, stride, width, height, transform) => {
  const inputRed = transform.inputCurves[0];
  const inputGreen = transform.inputCurves[1];
  const inputBlue = transform.inputCurves[2];
  const middleRed = transform.middleCurves[0];
  const middleGreen = transform.middleCurves[1];
  const middleBlue = transform.middleCurves[2];
  const outputRed = transform.outputCurves[0];
  const outputGreen = transform.outputCurves[1];
  const outputBlue = transform.outputCurves[2];
  const redGrid = transform.gridPoints[0];
  const greenGrid = transform.gridPoints[1];
  const blueGrid = transform.gridPoints[2];
  if (!inputRed || !inputGreen || !inputBlue || !middleRed || !middleGreen || !middleBlue || !outputRed || !outputGreen || !outputBlue || !redGrid || !greenGrid || !blueGrid) {
    throw invalidInput("RGB ICC mAB transform storage is incomplete");
  }
  const matrix = transform.matrix;
  for (let row = 0; row < height; row += 1) {
    const end = row * stride + width * channels8;
    for (let offset = row * stride; offset < end; offset += channels8) {
      const redPosition = (inputRed[data[offset] ?? 0] ?? 0) * (redGrid - 1);
      const greenPosition = (inputGreen[data[offset + 1] ?? 0] ?? 0) * (greenGrid - 1);
      const bluePosition = (inputBlue[data[offset + 2] ?? 0] ?? 0) * (blueGrid - 1);
      const redLow = Math.min(redGrid - 2, Math.max(0, Math.floor(redPosition)));
      const greenLow = Math.min(greenGrid - 2, Math.max(0, Math.floor(greenPosition)));
      const blueLow = Math.min(blueGrid - 2, Math.max(0, Math.floor(bluePosition)));
      const redFraction = redPosition - redLow;
      const greenFraction = greenPosition - greenLow;
      const blueFraction = bluePosition - blueLow;
      let first = 0;
      let second = 0;
      let third = 0;
      for (let mask = 0; mask < 8; mask += 1) {
        const useRed = mask & 1;
        const useGreen = mask >>> 1 & 1;
        const useBlue = mask >>> 2 & 1;
        const weight = (useRed ? redFraction : 1 - redFraction) * (useGreen ? greenFraction : 1 - greenFraction) * (useBlue ? blueFraction : 1 - blueFraction);
        const index = (((redLow + useRed) * greenGrid + greenLow + useGreen) * blueGrid + blueLow + useBlue) * 3;
        first += (transform.clut[index] ?? 0) * weight;
        second += (transform.clut[index + 1] ?? 0) * weight;
        third += (transform.clut[index + 2] ?? 0) * weight;
      }
      const middleFirst = sampleCurveLut(middleRed, first / 65535);
      const middleSecond = sampleCurveLut(middleGreen, second / 65535);
      const middleThird = sampleCurveLut(middleBlue, third / 65535);
      first = sampleCurveLut(outputRed, (matrix[0] ?? 0) * middleFirst + (matrix[1] ?? 0) * middleSecond + (matrix[2] ?? 0) * middleThird + (matrix[9] ?? 0));
      second = sampleCurveLut(outputGreen, (matrix[3] ?? 0) * middleFirst + (matrix[4] ?? 0) * middleSecond + (matrix[5] ?? 0) * middleThird + (matrix[10] ?? 0));
      third = sampleCurveLut(outputBlue, (matrix[6] ?? 0) * middleFirst + (matrix[7] ?? 0) * middleSecond + (matrix[8] ?? 0) * middleThird + (matrix[11] ?? 0));
      let x;
      let y;
      let z;
      if (transform.pcs === "Lab ") {
        const legacyScale = 65535 / 65280;
        first = Math.min(1, first * legacyScale);
        second = Math.min(1, second * legacyScale);
        third = Math.min(1, third * legacyScale);
        const fy = (first * 100 + 16) / 116;
        const fx = fy + (second * 255 - 128) / 500;
        const fz = fy - (third * 255 - 128) / 200;
        const epsilon = 216 / 24389;
        const inverseScale = 27 / 24389;
        const fx3 = fx * fx * fx;
        const fy3 = fy * fy * fy;
        const fz3 = fz * fz * fz;
        x = 0.9642 * (fx3 > epsilon ? fx3 : (116 * fx - 16) * inverseScale);
        y = fy3 > epsilon ? fy3 : (116 * fy - 16) * inverseScale;
        z = 0.8249 * (fz3 > epsilon ? fz3 : (116 * fz - 16) * inverseScale);
      } else {
        const xyzScale = 65535 / 32768;
        x = first * xyzScale;
        y = second * xyzScale;
        z = third * xyzScale;
      }
      const d65X = 0.9555766 * x - 0.0230393 * y + 0.0631636 * z;
      const d65Y = -0.0282895 * x + 1.0099416 * y + 0.0210077 * z;
      const d65Z = 0.0122982 * x - 0.020483 * y + 1.3299098 * z;
      data[offset] = encodeLinear(3.2404542 * d65X - 1.5371385 * d65Y - 0.4985314 * d65Z, transform.encode);
      data[offset + 1] = encodeLinear(-0.969266 * d65X + 1.8760108 * d65Y + 0.041556 * d65Z, transform.encode);
      data[offset + 2] = encodeLinear(0.0556434 * d65X - 0.2040259 * d65Y + 1.0572252 * d65Z, transform.encode);
    }
  }
};
var applyRgbIcc = (data, transform) => {
  if (transform.method === "lut") {
    applyRgbLutPixels(data, 3, data.byteLength, data.byteLength / 3, 1, transform);
    return;
  }
  for (let offset = 0; offset < data.byteLength; offset += 3) {
    const red = data[offset] ?? 0;
    const green = data[offset + 1] ?? 0;
    const blue = data[offset + 2] ?? 0;
    data[offset] = encodeLinear((transform.redToRed[red] ?? 0) + (transform.greenToRed[green] ?? 0) + (transform.blueToRed[blue] ?? 0), transform.encode);
    data[offset + 1] = encodeLinear((transform.redToGreen[red] ?? 0) + (transform.greenToGreen[green] ?? 0) + (transform.blueToGreen[blue] ?? 0), transform.encode);
    data[offset + 2] = encodeLinear((transform.redToBlue[red] ?? 0) + (transform.greenToBlue[green] ?? 0) + (transform.blueToBlue[blue] ?? 0), transform.encode);
  }
};
var applyRgbIccBlock = (block, transform) => {
  const channels8 = block.format === "rgb8" ? 3 : block.format === "rgba8" ? 4 : 0;
  if (channels8 === 0) {
    throw unsupportedOperation(`RGB ICC conversion does not support ${block.format} pixels`);
  }
  if (transform.method === "lut") {
    applyRgbLutPixels(block.data, channels8, block.stride, block.width, block.height, transform);
    return;
  }
  for (let row = 0; row < block.height; row += 1) {
    const start = row * block.stride;
    const end = start + block.width * channels8;
    for (let offset = start; offset < end; offset += channels8) {
      const red = block.data[offset] ?? 0;
      const green = block.data[offset + 1] ?? 0;
      const blue = block.data[offset + 2] ?? 0;
      block.data[offset] = encodeLinear((transform.redToRed[red] ?? 0) + (transform.greenToRed[green] ?? 0) + (transform.blueToRed[blue] ?? 0), transform.encode);
      block.data[offset + 1] = encodeLinear((transform.redToGreen[red] ?? 0) + (transform.greenToGreen[green] ?? 0) + (transform.blueToGreen[blue] ?? 0), transform.encode);
      block.data[offset + 2] = encodeLinear((transform.redToBlue[red] ?? 0) + (transform.greenToBlue[green] ?? 0) + (transform.blueToBlue[blue] ?? 0), transform.encode);
    }
  }
};
var ColorManagedDecoder = class {
  width;
  height;
  pixelFormat;
  capabilities;
  #decoder;
  #transform;
  constructor(decoder, transform) {
    this.#decoder = decoder;
    this.#transform = transform;
    this.width = decoder.width;
    this.height = decoder.height;
    this.pixelFormat = decoder.pixelFormat;
    this.capabilities = decoder.capabilities;
  }
  async *decode(request) {
    for await (const block of this.#decoder.decode(request)) {
      applyRgbIccBlock(block, this.#transform);
      yield block;
    }
  }
};
var GrayColorManagedDecoder = class {
  width;
  height;
  pixelFormat;
  capabilities;
  #decoder;
  #transform;
  constructor(decoder, transform) {
    this.#decoder = decoder;
    this.#transform = transform;
    this.width = decoder.width;
    this.height = decoder.height;
    this.pixelFormat = decoder.pixelFormat;
    this.capabilities = decoder.capabilities;
  }
  async *decode(request) {
    for await (const block of this.#decoder.decode(request)) {
      if (block.format !== "gray8") {
        throw unsupportedOperation(`Grayscale color conversion does not support ${block.format}`);
      }
      for (let row = 0; row < block.height; row += 1) {
        const start = row * block.stride;
        const end = start + block.width;
        for (let offset = start; offset < end; offset += 1) {
          block.data[offset] = this.#transform[block.data[offset] ?? 0] ?? 0;
        }
      }
      yield block;
    }
  }
};
var outputCurve = (transform, channel3, value) => {
  const position = value / 65535 * (transform.outputEntries - 1);
  const low = Math.floor(position);
  const high = Math.min(transform.outputEntries - 1, low + 1);
  const fraction = position - low;
  const base = channel3 * transform.outputEntries;
  const first = transform.outputTables[base + low] ?? 0;
  const second = transform.outputTables[base + high] ?? 0;
  return (first + (second - first) * fraction) / 65535;
};
var writeCmykIcc = (transform, cyan, magenta, yellow, black, output, offset) => {
  const c0 = transform.cyan.low[cyan] ?? 0;
  const m0 = transform.magenta.low[magenta] ?? 0;
  const y0 = transform.yellow.low[yellow] ?? 0;
  const k0 = transform.black.low[black] ?? 0;
  const cf = transform.cyan.fraction[cyan] ?? 0;
  const mf = transform.magenta.fraction[magenta] ?? 0;
  const yf = transform.yellow.fraction[yellow] ?? 0;
  const kf = transform.black.fraction[black] ?? 0;
  const grid = transform.gridPoints;
  let first = 0;
  let second = 0;
  let third = 0;
  for (let mask = 0; mask < 16; mask += 1) {
    const useC = mask & 1;
    const useM = mask >>> 1 & 1;
    const useY = mask >>> 2 & 1;
    const useK = mask >>> 3 & 1;
    const weight = (useC ? cf : 1 - cf) * (useM ? mf : 1 - mf) * (useY ? yf : 1 - yf) * (useK ? kf : 1 - kf);
    const index = ((((c0 + useC) * grid + m0 + useM) * grid + y0 + useY) * grid + k0 + useK) * 3;
    first += (transform.clut[index] ?? 0) * weight;
    second += (transform.clut[index + 1] ?? 0) * weight;
    third += (transform.clut[index + 2] ?? 0) * weight;
  }
  first = outputCurve(transform, 0, first);
  second = outputCurve(transform, 1, second);
  third = outputCurve(transform, 2, third);
  let x;
  let y;
  let z;
  if (transform.pcs === "Lab ") {
    const legacyScale = 65535 / 65280;
    first = Math.min(1, first * legacyScale);
    second = Math.min(1, second * legacyScale);
    third = Math.min(1, third * legacyScale);
    const fy = (first * 100 + 16) / 116;
    const fx = fy + (second * 255 - 128) / 500;
    const fz = fy - (third * 255 - 128) / 200;
    const fx3 = fx * fx * fx;
    const fy3 = fy * fy * fy;
    const fz3 = fz * fz * fz;
    const epsilon = 216 / 24389;
    const inverseScale = 27 / 24389;
    x = 0.9642 * (fx3 > epsilon ? fx3 : (116 * fx - 16) * inverseScale);
    y = fy3 > epsilon ? fy3 : (116 * fy - 16) * inverseScale;
    z = 0.8249 * (fz3 > epsilon ? fz3 : (116 * fz - 16) * inverseScale);
  } else {
    x = first * (65535 / 32768);
    y = second * (65535 / 32768);
    z = third * (65535 / 32768);
  }
  const d65X = 0.9555766 * x - 0.0230393 * y + 0.0631636 * z;
  const d65Y = -0.0282895 * x + 1.0099416 * y + 0.0210077 * z;
  const d65Z = 0.0122982 * x - 0.020483 * y + 1.3299098 * z;
  output[offset] = encodeLinear(3.2404542 * d65X - 1.5371385 * d65Y - 0.4985314 * d65Z, transform.encode);
  output[offset + 1] = encodeLinear(-0.969266 * d65X + 1.8760108 * d65Y + 0.041556 * d65Z, transform.encode);
  output[offset + 2] = encodeLinear(0.0556434 * d65X - 0.2040259 * d65Y + 1.0572252 * d65Z, transform.encode);
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/jpeg-encode.js
var zigZag = Int32Array.of(0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63);
var luminanceQuantization = Uint8Array.of(16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99);
var chrominanceQuantization = Uint8Array.of(17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99);
var luminanceDcCounts = Uint8Array.of(0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0);
var luminanceDcValues = Uint8Array.of(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11);
var luminanceAcCounts = Uint8Array.of(0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 125);
var luminanceAcValues = Uint8Array.of(1, 2, 3, 0, 4, 17, 5, 18, 33, 49, 65, 6, 19, 81, 97, 7, 34, 113, 20, 50, 129, 145, 161, 8, 35, 66, 177, 193, 21, 82, 209, 240, 36, 51, 98, 114, 130, 9, 10, 22, 23, 24, 25, 26, 37, 38, 39, 40, 41, 42, 52, 53, 54, 55, 56, 57, 58, 67, 68, 69, 70, 71, 72, 73, 74, 83, 84, 85, 86, 87, 88, 89, 90, 99, 100, 101, 102, 103, 104, 105, 106, 115, 116, 117, 118, 119, 120, 121, 122, 131, 132, 133, 134, 135, 136, 137, 138, 146, 147, 148, 149, 150, 151, 152, 153, 154, 162, 163, 164, 165, 166, 167, 168, 169, 170, 178, 179, 180, 181, 182, 183, 184, 185, 186, 194, 195, 196, 197, 198, 199, 200, 201, 202, 210, 211, 212, 213, 214, 215, 216, 217, 218, 225, 226, 227, 228, 229, 230, 231, 232, 233, 234, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250);
var chrominanceDcCounts = Uint8Array.of(0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0);
var chrominanceDcValues = luminanceDcValues;
var chrominanceAcCounts = Uint8Array.of(0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 119);
var chrominanceAcValues = Uint8Array.of(0, 1, 2, 3, 17, 4, 5, 33, 49, 6, 18, 65, 81, 7, 97, 113, 19, 34, 50, 129, 8, 20, 66, 145, 161, 177, 193, 9, 35, 51, 82, 240, 21, 98, 114, 209, 10, 22, 36, 52, 225, 37, 241, 23, 24, 25, 26, 38, 39, 40, 41, 42, 53, 54, 55, 56, 57, 58, 67, 68, 69, 70, 71, 72, 73, 74, 83, 84, 85, 86, 87, 88, 89, 90, 99, 100, 101, 102, 103, 104, 105, 106, 115, 116, 117, 118, 119, 120, 121, 122, 130, 131, 132, 133, 134, 135, 136, 137, 138, 146, 147, 148, 149, 150, 151, 152, 153, 154, 162, 163, 164, 165, 166, 167, 168, 169, 170, 178, 179, 180, 181, 182, 183, 184, 185, 186, 194, 195, 196, 197, 198, 199, 200, 201, 202, 210, 211, 212, 213, 214, 215, 216, 217, 218, 226, 227, 228, 229, 230, 231, 232, 233, 234, 242, 243, 244, 245, 246, 247, 248, 249, 250);
var channels5 = (format) => {
  if (format === "gray8")
    return 1;
  if (format === "rgb8")
    return 3;
  if (format === "rgba8")
    return 4;
  throw invalidInput(`JPEG encoding does not support ${format} pixels`);
};
var isRecord = (value) => typeof value === "object" && value !== null;
var options = (value) => {
  if (!isRecord(value))
    throw invalidInput("JPEG encoder options must be an object");
  const quality = value.quality ?? 80;
  if (typeof quality !== "number" || !Number.isInteger(quality) || quality < 1 || quality > 100) {
    throw invalidInput("JPEG quality must be an integer from 1 to 100");
  }
  const progressive = value.progressive ?? false;
  if (typeof progressive !== "boolean")
    throw invalidInput("JPEG progressive must be a boolean");
  const chromaSubsampling = value.chromaSubsampling ?? "420";
  if (chromaSubsampling !== "420" && chromaSubsampling !== "422" && chromaSubsampling !== "444") {
    throw invalidInput("JPEG chromaSubsampling must be 420, 422, or 444");
  }
  const restartInterval = value.restartInterval ?? 0;
  if (typeof restartInterval !== "number" || !Number.isInteger(restartInterval) || restartInterval < 0 || restartInterval > 65535) {
    throw invalidInput("JPEG restartInterval must be an integer from 0 to 65535");
  }
  const background = value.background;
  if (background === void 0 || background === "transparent") {
    return {
      quality,
      progressive,
      background: [255, 255, 255],
      chromaSubsampling,
      restartInterval
    };
  }
  if (typeof background !== "string" || !/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(background)) {
    throw invalidInput("JPEG background must be transparent, #RRGGBB, or #RRGGBBAA");
  }
  return {
    quality,
    progressive,
    chromaSubsampling,
    restartInterval,
    background: [
      Number.parseInt(background.slice(1, 3), 16),
      Number.parseInt(background.slice(3, 5), 16),
      Number.parseInt(background.slice(5, 7), 16)
    ]
  };
};
var quantizationTable = (base, quality) => {
  const scale = quality < 50 ? Math.floor(5e3 / quality) : 200 - quality * 2;
  return Uint8Array.from(base, (value) => Math.max(1, Math.min(255, Math.floor((value * scale + 50) / 100))));
};
var huffmanCodes = (counts, symbols) => {
  const values = new Uint16Array(256);
  const lengths = new Uint8Array(256);
  let code = 0;
  let valueIndex = 0;
  for (let length = 1; length <= 16; length += 1) {
    const count = counts[length - 1] ?? 0;
    for (let index = 0; index < count; index += 1) {
      const symbol = symbols[valueIndex];
      if (symbol === void 0)
        throw new Error("Standard JPEG Huffman table is invalid");
      values[symbol] = code;
      lengths[symbol] = length;
      code += 1;
      valueIndex += 1;
    }
    code <<= 1;
  }
  return { values, lengths };
};
var optimizedHuffmanTable = (sourceFrequencies) => {
  const frequencies = new Float64Array(257);
  let usedSymbols = 0;
  for (let symbol = 0; symbol < 256; symbol += 1) {
    const frequency = sourceFrequencies[symbol] ?? 0;
    frequencies[symbol] = frequency;
    if (frequency > 0)
      usedSymbols += 1;
  }
  if (usedSymbols === 0) {
    frequencies[0] = 1;
    usedSymbols = 1;
  }
  frequencies[256] = 1;
  const codeSizes = new Uint16Array(257);
  const others = new Int16Array(257);
  others.fill(-1);
  while (true) {
    let first = -1;
    let firstFrequency = Number.POSITIVE_INFINITY;
    for (let symbol = 0; symbol <= 256; symbol += 1) {
      const frequency = frequencies[symbol] ?? 0;
      if (frequency > 0 && frequency <= firstFrequency) {
        first = symbol;
        firstFrequency = frequency;
      }
    }
    let second = -1;
    let secondFrequency = Number.POSITIVE_INFINITY;
    for (let symbol = 0; symbol <= 256; symbol += 1) {
      const frequency = frequencies[symbol] ?? 0;
      if (symbol !== first && frequency > 0 && frequency <= secondFrequency) {
        second = symbol;
        secondFrequency = frequency;
      }
    }
    if (second < 0)
      break;
    if (first < 0)
      throw new Error("JPEG Huffman frequency tree is empty");
    frequencies[first] = firstFrequency + secondFrequency;
    frequencies[second] = 0;
    codeSizes[first] = (codeSizes[first] ?? 0) + 1;
    let branch = first;
    while ((others[branch] ?? -1) >= 0) {
      branch = others[branch] ?? -1;
      codeSizes[branch] = (codeSizes[branch] ?? 0) + 1;
    }
    others[branch] = second;
    codeSizes[second] = (codeSizes[second] ?? 0) + 1;
    branch = second;
    while ((others[branch] ?? -1) >= 0) {
      branch = others[branch] ?? -1;
      codeSizes[branch] = (codeSizes[branch] ?? 0) + 1;
    }
  }
  const lengthCounts = new Uint16Array(257);
  for (const size of codeSizes) {
    if (size > 0)
      lengthCounts[size] = (lengthCounts[size] ?? 0) + 1;
  }
  for (let length = 256; length > 16; length -= 1) {
    while ((lengthCounts[length] ?? 0) > 0) {
      let shorter = length - 2;
      while (shorter > 0 && (lengthCounts[shorter] ?? 0) === 0)
        shorter -= 1;
      if (shorter === 0 || (lengthCounts[length] ?? 0) < 2) {
        throw new Error("JPEG Huffman code lengths cannot be limited to 16 bits");
      }
      lengthCounts[length] = (lengthCounts[length] ?? 0) - 2;
      lengthCounts[length - 1] = (lengthCounts[length - 1] ?? 0) + 1;
      lengthCounts[shorter + 1] = (lengthCounts[shorter + 1] ?? 0) + 2;
      lengthCounts[shorter] = (lengthCounts[shorter] ?? 0) - 1;
    }
  }
  let longest = 16;
  while (longest > 0 && (lengthCounts[longest] ?? 0) === 0)
    longest -= 1;
  if (longest === 0)
    throw new Error("JPEG Huffman table has no real symbols");
  lengthCounts[longest] = (lengthCounts[longest] ?? 0) - 1;
  const counts = new Uint8Array(16);
  let encodedSymbols = 0;
  for (let length = 1; length <= 16; length += 1) {
    const count = lengthCounts[length] ?? 0;
    if (count > 255)
      throw new Error("JPEG Huffman code-length count exceeds one byte");
    counts[length - 1] = count;
    encodedSymbols += count;
  }
  if (encodedSymbols !== usedSymbols)
    throw new Error("JPEG Huffman symbol count is inconsistent");
  const symbols = new Uint8Array(usedSymbols);
  let output = 0;
  for (let length = 1; length <= 256; length += 1) {
    for (let symbol = 0; symbol < 256; symbol += 1) {
      if ((codeSizes[symbol] ?? 0) !== length)
        continue;
      symbols[output] = symbol;
      output += 1;
    }
  }
  if (output !== usedSymbols)
    throw new Error("JPEG Huffman symbol ordering is inconsistent");
  return { counts, symbols, ...huffmanCodes(counts, symbols) };
};
var luminanceDcCodes = huffmanCodes(luminanceDcCounts, luminanceDcValues);
var luminanceAcCodes = huffmanCodes(luminanceAcCounts, luminanceAcValues);
var chrominanceDcCodes = huffmanCodes(chrominanceDcCounts, chrominanceDcValues);
var chrominanceAcCodes = huffmanCodes(chrominanceAcCounts, chrominanceAcValues);
var ByteWriter = class {
  #bytes = new Uint8Array(8192);
  #length = 0;
  #pending = 0;
  #pendingBits = 0;
  get length() {
    return this.#length;
  }
  byte(value) {
    if (this.#length === this.#bytes.byteLength) {
      const expanded = new Uint8Array(this.#bytes.byteLength * 2);
      expanded.set(this.#bytes);
      this.#bytes = expanded;
    }
    this.#bytes[this.#length] = value;
    this.#length += 1;
  }
  word(value) {
    this.byte(value >>> 8);
    this.byte(value);
  }
  bytes(values) {
    for (const value of values)
      this.byte(value);
  }
  bits(value, length) {
    this.#pending = this.#pending << length | value & (1 << length) - 1;
    this.#pendingBits += length;
    while (this.#pendingBits >= 8) {
      const remaining = this.#pendingBits - 8;
      const output = this.#pending >>> remaining & 255;
      this.byte(output);
      if (output === 255)
        this.byte(0);
      this.#pendingBits = remaining;
      this.#pending &= remaining === 0 ? 0 : (1 << remaining) - 1;
    }
  }
  code(table2, symbol) {
    const length = table2.lengths[symbol] ?? 0;
    if (length === 0)
      throw invalidInput(`JPEG coefficient has no Huffman code: ${symbol}`);
    this.bits(table2.values[symbol] ?? 0, length);
  }
  flushBits() {
    if (this.#pendingBits === 0)
      return;
    this.bits((1 << 8 - this.#pendingBits) - 1, 8 - this.#pendingBits);
  }
  take() {
    const output = this.#bytes.slice(0, this.#length);
    this.#length = 0;
    return output;
  }
};
var writeTable = (writer, tableClass, tableId, counts, values) => {
  writer.byte(tableClass << 4 | tableId);
  for (const count of counts)
    writer.byte(count);
  for (const value of values)
    writer.byte(value);
};
var writeHuffmanTables = (writer, definitions) => {
  let length = 2;
  for (const definition of definitions)
    length += 17 + definition.table.symbols.byteLength;
  writer.word(65476);
  writer.word(length);
  for (const definition of definitions) {
    writeTable(writer, definition.tableClass, definition.tableId, definition.table.counts, definition.table.symbols);
  }
};
var jpegHeader = (width, height, luminance, chrominance, luminanceSampling, metadata, grayscale, restartInterval, progressive) => {
  const writer = new ByteWriter();
  writer.word(65496);
  writer.word(65504);
  writer.word(16);
  for (const value of [74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0])
    writer.byte(value);
  if (metadata?.exif) {
    if (metadata.exif.byteLength > 65527)
      throw invalidInput("Preserved EXIF data exceeds one JPEG APP1 segment");
    writer.word(65505);
    writer.word(metadata.exif.byteLength + 8);
    writer.bytes(Uint8Array.of(69, 120, 105, 102, 0, 0));
    writer.bytes(metadata.exif);
  }
  if (metadata?.icc) {
    if (grayscale)
      throw invalidInput("Preserved ICC profile does not match JPEG grayscale output");
    if (iccColorSpace(metadata.icc) !== "rgb")
      throw invalidInput("Preserved ICC profile does not match JPEG RGB output pixels");
    const chunkBytes = 65519;
    const count = Math.ceil(metadata.icc.byteLength / chunkBytes);
    if (count > 255)
      throw invalidInput("Preserved ICC profile needs too many JPEG APP2 segments");
    const signature3 = Uint8Array.of(73, 67, 67, 95, 80, 82, 79, 70, 73, 76, 69, 0);
    for (let index = 0; index < count; index += 1) {
      const chunk = metadata.icc.subarray(index * chunkBytes, Math.min(metadata.icc.byteLength, (index + 1) * chunkBytes));
      writer.word(65506);
      writer.word(chunk.byteLength + 16);
      writer.bytes(signature3);
      writer.byte(index + 1);
      writer.byte(count);
      writer.bytes(chunk);
    }
  }
  writer.word(65499);
  writer.word(grayscale ? 67 : 132);
  writer.byte(0);
  for (let index = 0; index < 64; index += 1)
    writer.byte(luminance[zigZag[index] ?? 0] ?? 0);
  if (!grayscale) {
    writer.byte(1);
    for (let index = 0; index < 64; index += 1) {
      writer.byte(chrominance[zigZag[index] ?? 0] ?? 0);
    }
  }
  writer.word(progressive ? 65474 : 65472);
  writer.word(grayscale ? 11 : 17);
  writer.byte(8);
  writer.word(height);
  writer.word(width);
  writer.byte(grayscale ? 1 : 3);
  const components = grayscale ? [[1, 0]] : [
    [1, 0],
    [2, 1],
    [3, 1]
  ];
  for (const [id, table2] of components) {
    writer.byte(id);
    writer.byte(id === 1 ? luminanceSampling : 17);
    writer.byte(table2);
  }
  if (!progressive) {
    writer.word(65476);
    writer.word(grayscale ? 210 : 418);
    writeTable(writer, 0, 0, luminanceDcCounts, luminanceDcValues);
    writeTable(writer, 1, 0, luminanceAcCounts, luminanceAcValues);
    if (!grayscale) {
      writeTable(writer, 0, 1, chrominanceDcCounts, chrominanceDcValues);
      writeTable(writer, 1, 1, chrominanceAcCounts, chrominanceAcValues);
    }
  }
  if (restartInterval > 0) {
    writer.word(65501);
    writer.word(4);
    writer.word(restartInterval);
  }
  if (!progressive) {
    writer.word(65498);
    writer.word(grayscale ? 8 : 12);
    writer.byte(grayscale ? 1 : 3);
    writer.byte(1);
    writer.byte(0);
    if (!grayscale) {
      writer.byte(2);
      writer.byte(17);
      writer.byte(3);
      writer.byte(17);
    }
    writer.byte(0);
    writer.byte(63);
    writer.byte(0);
  }
  return writer.take();
};
var dctBasis = Float64Array.from({ length: 64 }, (_, index) => {
  const frequency = Math.floor(index / 8);
  const position = index % 8;
  const normalization = frequency === 0 ? Math.SQRT1_2 : 1;
  return 0.5 * normalization * Math.cos((2 * position + 1) * frequency * Math.PI / 16);
});
var quantize = (samples, table2, intermediate, output) => {
  for (let row = 0; row < 8; row += 1) {
    const sampleOffset = row * 8;
    const s0 = samples[sampleOffset] ?? 0;
    const s1 = samples[sampleOffset + 1] ?? 0;
    const s2 = samples[sampleOffset + 2] ?? 0;
    const s3 = samples[sampleOffset + 3] ?? 0;
    const s4 = samples[sampleOffset + 4] ?? 0;
    const s5 = samples[sampleOffset + 5] ?? 0;
    const s6 = samples[sampleOffset + 6] ?? 0;
    const s7 = samples[sampleOffset + 7] ?? 0;
    for (let frequency = 0; frequency < 8; frequency += 1) {
      const basisOffset = frequency * 8;
      intermediate[sampleOffset + frequency] = s0 * (dctBasis[basisOffset] ?? 0) + s1 * (dctBasis[basisOffset + 1] ?? 0) + s2 * (dctBasis[basisOffset + 2] ?? 0) + s3 * (dctBasis[basisOffset + 3] ?? 0) + s4 * (dctBasis[basisOffset + 4] ?? 0) + s5 * (dctBasis[basisOffset + 5] ?? 0) + s6 * (dctBasis[basisOffset + 6] ?? 0) + s7 * (dctBasis[basisOffset + 7] ?? 0);
    }
  }
  for (let horizontal = 0; horizontal < 8; horizontal += 1) {
    const i0 = intermediate[horizontal] ?? 0;
    const i1 = intermediate[8 + horizontal] ?? 0;
    const i2 = intermediate[16 + horizontal] ?? 0;
    const i3 = intermediate[24 + horizontal] ?? 0;
    const i4 = intermediate[32 + horizontal] ?? 0;
    const i5 = intermediate[40 + horizontal] ?? 0;
    const i6 = intermediate[48 + horizontal] ?? 0;
    const i7 = intermediate[56 + horizontal] ?? 0;
    for (let vertical = 0; vertical < 8; vertical += 1) {
      const basisOffset = vertical * 8;
      output[vertical * 8 + horizontal] = Math.round((i0 * (dctBasis[basisOffset] ?? 0) + i1 * (dctBasis[basisOffset + 1] ?? 0) + i2 * (dctBasis[basisOffset + 2] ?? 0) + i3 * (dctBasis[basisOffset + 3] ?? 0) + i4 * (dctBasis[basisOffset + 4] ?? 0) + i5 * (dctBasis[basisOffset + 5] ?? 0) + i6 * (dctBasis[basisOffset + 6] ?? 0) + i7 * (dctBasis[basisOffset + 7] ?? 0)) / (table2[vertical * 8 + horizontal] ?? 1));
    }
  }
};
var encodeBlock = (writer, coefficients2, previousDc, dcCodes, acCodes) => {
  const dc = coefficients2[0] ?? 0;
  const difference = dc - previousDc;
  const dcCategory = difference === 0 ? 0 : 32 - Math.clz32(Math.abs(difference));
  writer.code(dcCodes, dcCategory);
  if (dcCategory > 0) {
    writer.bits(difference < 0 ? difference + (1 << dcCategory) - 1 : difference, dcCategory);
  }
  let zeroes = 0;
  for (let index = 1; index < 64; index += 1) {
    const coefficient = coefficients2[zigZag[index] ?? 0] ?? 0;
    if (coefficient === 0) {
      zeroes += 1;
      continue;
    }
    while (zeroes >= 16) {
      writer.code(acCodes, 240);
      zeroes -= 16;
    }
    const category = 32 - Math.clz32(Math.abs(coefficient));
    writer.code(acCodes, zeroes << 4 | category);
    writer.bits(coefficient < 0 ? coefficient + (1 << category) - 1 : coefficient, category);
    zeroes = 0;
  }
  if (zeroes > 0)
    writer.code(acCodes, 0);
  return dc;
};
var luminanceScanComponent = Object.freeze({ id: 1, table: 0 });
var blueDifferenceScanComponent = Object.freeze({ id: 2, table: 1 });
var redDifferenceScanComponent = Object.freeze({ id: 3, table: 1 });
var grayscaleScanComponents = Object.freeze([luminanceScanComponent]);
var colorScanComponents = Object.freeze([
  luminanceScanComponent,
  blueDifferenceScanComponent,
  redDifferenceScanComponent
]);
var writeScanHeader = (writer, components, spectralStart, spectralEnd, successiveHigh, successiveLow) => {
  writer.word(65498);
  writer.word(6 + components.length * 2);
  writer.byte(components.length);
  for (const component of components) {
    writer.byte(component.id);
    writer.byte(component.table << 4 | component.table);
  }
  writer.byte(spectralStart);
  writer.byte(spectralEnd);
  writer.byte(successiveHigh << 4 | successiveLow);
};
var coefficientMagnitude = (value) => value === 0 ? 0 : 32 - Math.clz32(Math.abs(value));
var writeSignedBits = (writer, value, length) => {
  writer.bits(value < 0 ? value + (1 << length) - 1 : value, length);
};
var encodeProgressiveDcFirst = (writer, coefficient, previousDc, codes, successiveLow) => {
  const dc = coefficient >> successiveLow;
  const difference = dc - previousDc;
  const category = coefficientMagnitude(difference);
  writer.code(codes, category);
  if (category > 0)
    writeSignedBits(writer, difference, category);
  return dc;
};
var encodeProgressiveAcFirst = (writer, coefficients2, offset, codes, spectralStart, spectralEnd, successiveLow) => {
  const divisor = 2 ** successiveLow;
  let zeroes = 0;
  for (let spectral = spectralStart; spectral <= spectralEnd; spectral += 1) {
    const coefficient = Math.trunc((coefficients2[offset + (zigZag[spectral] ?? 0)] ?? 0) / divisor);
    if (coefficient === 0) {
      zeroes += 1;
      continue;
    }
    while (zeroes >= 16) {
      writer.code(codes, 240);
      zeroes -= 16;
    }
    const category = coefficientMagnitude(coefficient);
    writer.code(codes, zeroes << 4 | category);
    writeSignedBits(writer, coefficient, category);
    zeroes = 0;
  }
  if (zeroes > 0)
    writer.code(codes, 0);
};
var countProgressiveAcFirst = (frequencies, coefficients2, offset, spectralStart, spectralEnd, successiveLow) => {
  const divisor = 2 ** successiveLow;
  let zeroes = 0;
  for (let spectral = spectralStart; spectral <= spectralEnd; spectral += 1) {
    const coefficient = Math.trunc((coefficients2[offset + (zigZag[spectral] ?? 0)] ?? 0) / divisor);
    if (coefficient === 0) {
      zeroes += 1;
      continue;
    }
    while (zeroes >= 16) {
      frequencies[240] = (frequencies[240] ?? 0) + 1;
      zeroes -= 16;
    }
    const symbol = zeroes << 4 | coefficientMagnitude(coefficient);
    frequencies[symbol] = (frequencies[symbol] ?? 0) + 1;
    zeroes = 0;
  }
  if (zeroes > 0)
    frequencies[0] = (frequencies[0] ?? 0) + 1;
};
var isExistingRefinementCoefficient = (coefficient, bit) => Math.abs(coefficient) >= bit * 2;
var refinementBit = (coefficient, bit) => (Math.abs(coefficient) & bit) === 0 ? 0 : 1;
var encodeProgressiveAcRefinement = (writer, coefficients2, offset, codes, spectralStart, spectralEnd, successiveLow) => {
  const bit = 1 << successiveLow;
  let spectral = spectralStart;
  while (spectral <= spectralEnd) {
    let zeroes = 0;
    let newCoefficient = -1;
    for (let candidate = spectral; candidate <= spectralEnd; candidate += 1) {
      const coefficient2 = coefficients2[offset + (zigZag[candidate] ?? 0)] ?? 0;
      if (isExistingRefinementCoefficient(coefficient2, bit))
        continue;
      if (Math.abs(coefficient2) === bit) {
        newCoefficient = candidate;
        break;
      }
      zeroes += 1;
    }
    if (newCoefficient < 0) {
      writer.code(codes, 0);
      for (; spectral <= spectralEnd; spectral += 1) {
        const coefficient2 = coefficients2[offset + (zigZag[spectral] ?? 0)] ?? 0;
        if (isExistingRefinementCoefficient(coefficient2, bit)) {
          writer.bits(refinementBit(coefficient2, bit), 1);
        }
      }
      return;
    }
    if (zeroes >= 16) {
      writer.code(codes, 240);
      let remainingZeroes = 16;
      while (spectral <= spectralEnd && remainingZeroes > 0) {
        const coefficient2 = coefficients2[offset + (zigZag[spectral] ?? 0)] ?? 0;
        if (isExistingRefinementCoefficient(coefficient2, bit)) {
          writer.bits(refinementBit(coefficient2, bit), 1);
        } else {
          remainingZeroes -= 1;
        }
        spectral += 1;
      }
      continue;
    }
    const coefficient = coefficients2[offset + (zigZag[newCoefficient] ?? 0)] ?? 0;
    writer.code(codes, zeroes << 4 | 1);
    writer.bits(coefficient > 0 ? 1 : 0, 1);
    for (; spectral < newCoefficient; spectral += 1) {
      const preceding = coefficients2[offset + (zigZag[spectral] ?? 0)] ?? 0;
      if (isExistingRefinementCoefficient(preceding, bit)) {
        writer.bits(refinementBit(preceding, bit), 1);
      }
    }
    spectral += 1;
  }
};
var countProgressiveAcRefinement = (frequencies, coefficients2, offset, spectralStart, spectralEnd, successiveLow) => {
  const bit = 1 << successiveLow;
  let spectral = spectralStart;
  while (spectral <= spectralEnd) {
    let zeroes = 0;
    let newCoefficient = -1;
    for (let candidate = spectral; candidate <= spectralEnd; candidate += 1) {
      const coefficient = coefficients2[offset + (zigZag[candidate] ?? 0)] ?? 0;
      if (isExistingRefinementCoefficient(coefficient, bit))
        continue;
      if (Math.abs(coefficient) === bit) {
        newCoefficient = candidate;
        break;
      }
      zeroes += 1;
    }
    if (newCoefficient < 0) {
      frequencies[0] = (frequencies[0] ?? 0) + 1;
      return;
    }
    if (zeroes >= 16) {
      frequencies[240] = (frequencies[240] ?? 0) + 1;
      let remainingZeroes = 16;
      while (spectral <= spectralEnd && remainingZeroes > 0) {
        const coefficient = coefficients2[offset + (zigZag[spectral] ?? 0)] ?? 0;
        if (!isExistingRefinementCoefficient(coefficient, bit))
          remainingZeroes -= 1;
        spectral += 1;
      }
      continue;
    }
    const symbol = zeroes << 4 | 1;
    frequencies[symbol] = (frequencies[symbol] ?? 0) + 1;
    spectral = newCoefficient + 1;
  }
};
var progressiveAcTable = (plane, refinement, successiveLow) => {
  const frequencies = new Uint32Array(256);
  for (let blockY = 0; blockY < plane.blocksPerColumn; blockY += 1) {
    for (let blockX = 0; blockX < plane.blocksPerLine; blockX += 1) {
      const offset = (blockY * plane.storageBlocksPerLine + blockX) * 64;
      if (refinement) {
        countProgressiveAcRefinement(frequencies, plane.coefficients, offset, 1, 63, successiveLow);
      } else {
        countProgressiveAcFirst(frequencies, plane.coefficients, offset, 1, 63, successiveLow);
      }
    }
  }
  return optimizedHuffmanTable(frequencies);
};
var storeQuantizedBlock = (target, offset, coefficients2) => {
  for (let index = 0; index < 64; index += 1) {
    const coefficient = coefficients2[index] ?? 0;
    if (coefficient < -32768 || coefficient > 32767) {
      throw invalidInput("JPEG coefficient exceeds progressive 16-bit storage");
    }
    target[offset + index] = coefficient;
  }
};
var samplingGeometry = (chromaSubsampling) => {
  if (chromaSubsampling === "420") {
    return {
      chromaSubsampling,
      luminanceHorizontal: 2,
      luminanceVertical: 2,
      mcuWidth: 16,
      rowHeight: 16
    };
  }
  if (chromaSubsampling === "422") {
    return {
      chromaSubsampling,
      luminanceHorizontal: 2,
      luminanceVertical: 1,
      mcuWidth: 16,
      rowHeight: 8
    };
  }
  return {
    chromaSubsampling,
    luminanceHorizontal: 1,
    luminanceVertical: 1,
    mcuWidth: 8,
    rowHeight: 8
  };
};
var planeCoefficientCount = (blocksPerLine, blocksPerColumn) => BigInt(blocksPerLine) * BigInt(blocksPerColumn) * 64n;
var createProgressivePlane = (blocksPerLine, blocksPerColumn, storageBlocksPerLine = blocksPerLine, storageBlocksPerColumn = blocksPerColumn) => ({
  blocksPerLine,
  blocksPerColumn,
  storageBlocksPerLine,
  coefficients: new Int16Array(Number(planeCoefficientCount(storageBlocksPerLine, storageBlocksPerColumn)))
});
var createProgressivePlanes = (width, height, sampling, grayscale, maximumCoefficientBytes) => {
  const mcusPerLine = Math.ceil(width / sampling.mcuWidth);
  const mcusPerColumn = Math.ceil(height / sampling.rowHeight);
  const luminanceBlocksPerLine = mcusPerLine * sampling.luminanceHorizontal;
  const luminanceBlocksPerColumn = mcusPerColumn * sampling.luminanceVertical;
  const luminanceCoefficients = planeCoefficientCount(luminanceBlocksPerLine, luminanceBlocksPerColumn);
  const chrominanceCoefficients = grayscale ? 0n : planeCoefficientCount(mcusPerLine, mcusPerColumn) * 2n;
  const coefficientBytes = (luminanceCoefficients + chrominanceCoefficients) * 2n;
  if (coefficientBytes > BigInt(maximumCoefficientBytes)) {
    throw limitExceeded(`Progressive JPEG coefficient storage is ${coefficientBytes} bytes; maxDecodedBytes is ${maximumCoefficientBytes}`);
  }
  const imageBlocksPerLine = Math.ceil(width / 8);
  const imageBlocksPerColumn = Math.ceil(height / 8);
  const luminance = createProgressivePlane(imageBlocksPerLine, imageBlocksPerColumn, luminanceBlocksPerLine, luminanceBlocksPerColumn);
  if (grayscale)
    return { luminance };
  return {
    luminance,
    blueDifference: createProgressivePlane(Math.ceil(imageBlocksPerLine / sampling.luminanceHorizontal), Math.ceil(imageBlocksPerColumn / sampling.luminanceVertical), mcusPerLine, mcusPerColumn),
    redDifference: createProgressivePlane(Math.ceil(imageBlocksPerLine / sampling.luminanceHorizontal), Math.ceil(imageBlocksPerColumn / sampling.luminanceVertical), mcusPerLine, mcusPerColumn)
  };
};
var fillLuminance8 = (rows2, width, originX, originY, output) => {
  const lastX = width - 1;
  for (let y = 0; y < 8; y += 1) {
    let source = (originY + y) * width * 3 + Math.min(originX, lastX) * 3;
    const rowEnd = (originY + y) * width * 3 + lastX * 3;
    let target = y * 8;
    for (let x = 0; x < 8; x += 1) {
      const red = rows2[source] ?? 0;
      const green = rows2[source + 1] ?? 0;
      const blue = rows2[source + 2] ?? 0;
      output[target] = 0.299 * red + 0.587 * green + 0.114 * blue - 128;
      source = source < rowEnd ? source + 3 : rowEnd;
      target += 1;
    }
  }
};
var fillGray8 = (rows2, width, originX, output) => {
  const lastX = width - 1;
  for (let y = 0; y < 8; y += 1) {
    let source = y * width + Math.min(originX, lastX);
    const rowEnd = y * width + lastX;
    let target = y * 8;
    for (let x = 0; x < 8; x += 1) {
      output[target] = (rows2[source] ?? 0) - 128;
      source = source < rowEnd ? source + 1 : rowEnd;
      target += 1;
    }
  }
};
var fillChroma444 = (rows2, width, originX, blueDifference, redDifference) => {
  const lastX = width - 1;
  for (let y = 0; y < 8; y += 1) {
    let source = y * width * 3 + originX * 3;
    const rowEnd = y * width * 3 + lastX * 3;
    let target = y * 8;
    for (let x = 0; x < 8; x += 1) {
      const red = rows2[source] ?? 0;
      const green = rows2[source + 1] ?? 0;
      const blue = rows2[source + 2] ?? 0;
      blueDifference[target] = -0.168736 * red - 0.331264 * green + 0.5 * blue;
      redDifference[target] = 0.5 * red - 0.418688 * green - 0.081312 * blue;
      source = source < rowEnd ? source + 3 : rowEnd;
      target += 1;
    }
  }
};
var fillChroma422 = (rows2, width, originX, blueDifference, redDifference) => {
  const lastX = width - 1;
  for (let y = 0; y < 8; y += 1) {
    const rowStart = y * width * 3;
    let target = y * 8;
    for (let x = 0; x < 8; x += 1) {
      const firstX = Math.min(originX + x * 2, lastX);
      const secondX = Math.min(firstX + 1, lastX);
      const first = rowStart + firstX * 3;
      const second = rowStart + secondX * 3;
      const red = (rows2[first] ?? 0) + (rows2[second] ?? 0);
      const green = (rows2[first + 1] ?? 0) + (rows2[second + 1] ?? 0);
      const blue = (rows2[first + 2] ?? 0) + (rows2[second + 2] ?? 0);
      blueDifference[target] = -0.084368 * red - 0.165632 * green + 0.25 * blue;
      redDifference[target] = 0.25 * red - 0.209344 * green - 0.040656 * blue;
      target += 1;
    }
  }
};
var fillChroma420 = (rows2, width, originX, blueDifference, redDifference) => {
  const lastX = width - 1;
  for (let y = 0; y < 8; y += 1) {
    const firstRow = y * 2 * width * 3;
    const secondRow = firstRow + width * 3;
    let target = y * 8;
    for (let x = 0; x < 8; x += 1) {
      const firstX = Math.min(originX + x * 2, lastX);
      const secondX = Math.min(firstX + 1, lastX);
      const first = firstX * 3;
      const second = secondX * 3;
      const red = (rows2[firstRow + first] ?? 0) + (rows2[firstRow + second] ?? 0) + (rows2[secondRow + first] ?? 0) + (rows2[secondRow + second] ?? 0);
      const green = (rows2[firstRow + first + 1] ?? 0) + (rows2[firstRow + second + 1] ?? 0) + (rows2[secondRow + first + 1] ?? 0) + (rows2[secondRow + second + 1] ?? 0);
      const blue = (rows2[firstRow + first + 2] ?? 0) + (rows2[firstRow + second + 2] ?? 0) + (rows2[secondRow + first + 2] ?? 0) + (rows2[secondRow + second + 2] ?? 0);
      blueDifference[target] = -0.042184 * red - 0.082816 * green + 0.125 * blue;
      redDifference[target] = 0.125 * red - 0.104672 * green - 0.020328 * blue;
      target += 1;
    }
  }
};
var JpegEncoder = class {
  #sink;
  #width;
  #height;
  #format;
  #metadata;
  #sourceChannels;
  #grayscale;
  #progressive;
  #background;
  #sampling;
  #restartInterval;
  #luminanceTable;
  #chrominanceTable;
  #rows;
  #writer = new ByteWriter();
  #luminanceSamples = new Float64Array(64);
  #blueDifferenceSamples = new Float64Array(64);
  #redDifferenceSamples = new Float64Array(64);
  #intermediate = new Float64Array(64);
  #coefficients = new Int32Array(64);
  #progressivePlanes;
  #receivedRows = 0;
  #bufferedRows = 0;
  #mcuRow = 0;
  #previousY = 0;
  #previousCb = 0;
  #previousCr = 0;
  #mcu = 0;
  #restart = 0;
  #finished = false;
  constructor(sink, width, height, format, encoderOptions, metadata, maximumCoefficientBytes) {
    this.#sink = sink;
    this.#width = width;
    this.#height = height;
    this.#format = format;
    this.#metadata = metadata;
    this.#sourceChannels = channels5(format);
    this.#grayscale = format === "gray8";
    this.#progressive = encoderOptions.progressive;
    this.#background = encoderOptions.background;
    this.#sampling = samplingGeometry(this.#grayscale ? "444" : encoderOptions.chromaSubsampling);
    this.#restartInterval = encoderOptions.restartInterval;
    this.#luminanceTable = quantizationTable(luminanceQuantization, encoderOptions.quality);
    this.#chrominanceTable = quantizationTable(chrominanceQuantization, encoderOptions.quality);
    this.#rows = new Uint8Array(width * this.#sampling.rowHeight * (this.#grayscale ? 1 : 3));
    this.#progressivePlanes = this.#progressive ? createProgressivePlanes(width, height, this.#sampling, this.#grayscale, maximumCoefficientBytes) : void 0;
  }
  async start() {
    await this.#sink.write(jpegHeader(this.#width, this.#height, this.#luminanceTable, this.#chrominanceTable, this.#sampling.luminanceHorizontal << 4 | this.#sampling.luminanceVertical, this.#metadata, this.#grayscale, this.#restartInterval, this.#progressive));
  }
  async write(block) {
    if (this.#finished)
      throw new Error("Cannot write to a finished JPEG encoder");
    if (block.x !== 0 || block.y !== this.#receivedRows || block.width !== this.#width || block.height < 1 || block.y + block.height > this.#height || block.format !== this.#format) {
      throw invalidInput("JPEG encoder requires ordered, full-width pixel blocks");
    }
    const sourceRowBytes = this.#width * this.#sourceChannels;
    if (block.stride < sourceRowBytes || block.data.byteLength < block.stride * (block.height - 1) + sourceRowBytes) {
      throw invalidInput("JPEG encoder pixel block data is truncated");
    }
    for (let row = 0; row < block.height; row += 1) {
      this.#appendRow(block.data, row * block.stride);
      this.#receivedRows += 1;
      if (this.#bufferedRows === this.#sampling.rowHeight)
        await this.#encodeRows();
    }
  }
  #appendRow(source, sourceOffset) {
    const targetOffset = this.#bufferedRows * this.#width * (this.#grayscale ? 1 : 3);
    if (this.#format === "gray8") {
      for (let x = 0; x < this.#width; x += 1) {
        this.#rows[targetOffset + x] = source[sourceOffset + x] ?? 0;
      }
    } else if (this.#format === "rgb8") {
      for (let x = 0; x < this.#width; x += 1) {
        const input2 = sourceOffset + x * 3;
        const output = targetOffset + x * 3;
        this.#rows[output] = source[input2] ?? 0;
        this.#rows[output + 1] = source[input2 + 1] ?? 0;
        this.#rows[output + 2] = source[input2 + 2] ?? 0;
      }
    } else {
      for (let x = 0; x < this.#width; x += 1) {
        const input2 = sourceOffset + x * 4;
        const output = targetOffset + x * 3;
        const alpha = source[input2 + 3] ?? 0;
        const inverse = 255 - alpha;
        this.#rows[output] = Math.round(((source[input2] ?? 0) * alpha + this.#background[0] * inverse) / 255);
        this.#rows[output + 1] = Math.round(((source[input2 + 1] ?? 0) * alpha + this.#background[1] * inverse) / 255);
        this.#rows[output + 2] = Math.round(((source[input2 + 2] ?? 0) * alpha + this.#background[2] * inverse) / 255);
      }
    }
    this.#bufferedRows += 1;
  }
  #captureProgressiveRows(planes) {
    const mcus = Math.ceil(this.#width / this.#sampling.mcuWidth);
    const fillChroma = this.#sampling.chromaSubsampling === "420" ? fillChroma420 : this.#sampling.chromaSubsampling === "422" ? fillChroma422 : fillChroma444;
    for (let mcuX = 0; mcuX < mcus; mcuX += 1) {
      if (this.#grayscale) {
        fillGray8(this.#rows, this.#width, mcuX * 8, this.#luminanceSamples);
        quantize(this.#luminanceSamples, this.#luminanceTable, this.#intermediate, this.#coefficients);
        const offset = (this.#mcuRow * planes.luminance.storageBlocksPerLine + mcuX) * 64;
        storeQuantizedBlock(planes.luminance.coefficients, offset, this.#coefficients);
        continue;
      }
      for (let blockY = 0; blockY < this.#sampling.luminanceVertical; blockY += 1) {
        for (let blockX = 0; blockX < this.#sampling.luminanceHorizontal; blockX += 1) {
          fillLuminance8(this.#rows, this.#width, mcuX * this.#sampling.mcuWidth + blockX * 8, blockY * 8, this.#luminanceSamples);
          quantize(this.#luminanceSamples, this.#luminanceTable, this.#intermediate, this.#coefficients);
          const x = mcuX * this.#sampling.luminanceHorizontal + blockX;
          const y = this.#mcuRow * this.#sampling.luminanceVertical + blockY;
          storeQuantizedBlock(planes.luminance.coefficients, (y * planes.luminance.storageBlocksPerLine + x) * 64, this.#coefficients);
        }
      }
      const blueDifference = planes.blueDifference;
      const redDifference = planes.redDifference;
      if (!blueDifference || !redDifference) {
        throw invalidInput("Progressive JPEG chrominance coefficient storage is missing");
      }
      const originX = mcuX * this.#sampling.mcuWidth;
      fillChroma(this.#rows, this.#width, originX, this.#blueDifferenceSamples, this.#redDifferenceSamples);
      const chrominanceOffset = (this.#mcuRow * blueDifference.storageBlocksPerLine + mcuX) * 64;
      quantize(this.#blueDifferenceSamples, this.#chrominanceTable, this.#intermediate, this.#coefficients);
      storeQuantizedBlock(blueDifference.coefficients, chrominanceOffset, this.#coefficients);
      quantize(this.#redDifferenceSamples, this.#chrominanceTable, this.#intermediate, this.#coefficients);
      storeQuantizedBlock(redDifference.coefficients, chrominanceOffset, this.#coefficients);
    }
    this.#mcuRow += 1;
    this.#bufferedRows = 0;
  }
  async #encodeRows() {
    if (this.#progressivePlanes) {
      this.#captureProgressiveRows(this.#progressivePlanes);
      return;
    }
    const mcus = Math.ceil(this.#width / this.#sampling.mcuWidth);
    const fillChroma = this.#sampling.chromaSubsampling === "420" ? fillChroma420 : this.#sampling.chromaSubsampling === "422" ? fillChroma422 : fillChroma444;
    for (let mcuX = 0; mcuX < mcus; mcuX += 1) {
      if (this.#restartInterval > 0 && this.#mcu > 0 && this.#mcu % this.#restartInterval === 0) {
        this.#writer.flushBits();
        this.#writer.word(65488 + (this.#restart & 7));
        this.#restart += 1;
        this.#previousY = 0;
        this.#previousCb = 0;
        this.#previousCr = 0;
      }
      if (this.#grayscale) {
        fillGray8(this.#rows, this.#width, mcuX * 8, this.#luminanceSamples);
        quantize(this.#luminanceSamples, this.#luminanceTable, this.#intermediate, this.#coefficients);
        this.#previousY = encodeBlock(this.#writer, this.#coefficients, this.#previousY, luminanceDcCodes, luminanceAcCodes);
        this.#mcu += 1;
        continue;
      }
      for (let blockY = 0; blockY < this.#sampling.luminanceVertical; blockY += 1) {
        for (let blockX = 0; blockX < this.#sampling.luminanceHorizontal; blockX += 1) {
          fillLuminance8(this.#rows, this.#width, mcuX * this.#sampling.mcuWidth + blockX * 8, blockY * 8, this.#luminanceSamples);
          quantize(this.#luminanceSamples, this.#luminanceTable, this.#intermediate, this.#coefficients);
          this.#previousY = encodeBlock(this.#writer, this.#coefficients, this.#previousY, luminanceDcCodes, luminanceAcCodes);
        }
      }
      const originX = mcuX * this.#sampling.mcuWidth;
      fillChroma(this.#rows, this.#width, originX, this.#blueDifferenceSamples, this.#redDifferenceSamples);
      quantize(this.#blueDifferenceSamples, this.#chrominanceTable, this.#intermediate, this.#coefficients);
      this.#previousCb = encodeBlock(this.#writer, this.#coefficients, this.#previousCb, chrominanceDcCodes, chrominanceAcCodes);
      quantize(this.#redDifferenceSamples, this.#chrominanceTable, this.#intermediate, this.#coefficients);
      this.#previousCr = encodeBlock(this.#writer, this.#coefficients, this.#previousCr, chrominanceDcCodes, chrominanceAcCodes);
      this.#mcu += 1;
    }
    this.#bufferedRows = 0;
    const output = this.#writer.take();
    if (output.byteLength > 0)
      await this.#sink.write(output);
  }
  async #writePending(force = false) {
    if (!force && this.#writer.length < 65536)
      return;
    const output = this.#writer.take();
    if (output.byteLength > 0)
      await this.#sink.write(output);
  }
  #progressiveDcTables(planes) {
    const luminanceFrequencies = new Uint32Array(256);
    const chrominanceFrequencies = new Uint32Array(256);
    const mcusPerLine = Math.ceil(this.#width / this.#sampling.mcuWidth);
    const mcusPerColumn = Math.ceil(this.#height / this.#sampling.rowHeight);
    const blueDifference = planes.blueDifference;
    const redDifference = planes.redDifference;
    let previousY = 0;
    let previousCb = 0;
    let previousCr = 0;
    let mcu = 0;
    for (let mcuY = 0; mcuY < mcusPerColumn; mcuY += 1) {
      for (let mcuX = 0; mcuX < mcusPerLine; mcuX += 1) {
        if (this.#restartInterval > 0 && mcu > 0 && mcu % this.#restartInterval === 0) {
          previousY = 0;
          previousCb = 0;
          previousCr = 0;
        }
        for (let blockY = 0; blockY < this.#sampling.luminanceVertical; blockY += 1) {
          for (let blockX = 0; blockX < this.#sampling.luminanceHorizontal; blockX += 1) {
            const x = mcuX * this.#sampling.luminanceHorizontal + blockX;
            const y = mcuY * this.#sampling.luminanceVertical + blockY;
            const coefficient = planes.luminance.coefficients[(y * planes.luminance.storageBlocksPerLine + x) * 64] ?? 0;
            const dc = coefficient >> 1;
            const category = coefficientMagnitude(dc - previousY);
            luminanceFrequencies[category] = (luminanceFrequencies[category] ?? 0) + 1;
            previousY = dc;
          }
        }
        if (!this.#grayscale) {
          if (!blueDifference || !redDifference) {
            throw invalidInput("Progressive JPEG chrominance coefficient storage is missing");
          }
          const offset = (mcuY * blueDifference.storageBlocksPerLine + mcuX) * 64;
          const cb = (blueDifference.coefficients[offset] ?? 0) >> 1;
          const cr = (redDifference.coefficients[offset] ?? 0) >> 1;
          const cbCategory = coefficientMagnitude(cb - previousCb);
          const crCategory = coefficientMagnitude(cr - previousCr);
          chrominanceFrequencies[cbCategory] = (chrominanceFrequencies[cbCategory] ?? 0) + 1;
          chrominanceFrequencies[crCategory] = (chrominanceFrequencies[crCategory] ?? 0) + 1;
          previousCb = cb;
          previousCr = cr;
        }
        mcu += 1;
      }
    }
    const luminance = optimizedHuffmanTable(luminanceFrequencies);
    return this.#grayscale ? { luminance } : { luminance, chrominance: optimizedHuffmanTable(chrominanceFrequencies) };
  }
  async #writeProgressiveDcScan(planes, refinement) {
    let luminanceCodes = luminanceDcCodes;
    let chrominanceCodes = chrominanceDcCodes;
    if (!refinement) {
      const tables = this.#progressiveDcTables(planes);
      const definitions = [
        { tableClass: 0, tableId: 0, table: tables.luminance }
      ];
      if (tables.chrominance) {
        chrominanceCodes = tables.chrominance;
        definitions.push({ tableClass: 0, tableId: 1, table: tables.chrominance });
      }
      luminanceCodes = tables.luminance;
      writeHuffmanTables(this.#writer, definitions);
    }
    writeScanHeader(this.#writer, this.#grayscale ? grayscaleScanComponents : colorScanComponents, 0, 0, refinement ? 1 : 0, refinement ? 0 : 1);
    await this.#writePending(true);
    const mcusPerLine = Math.ceil(this.#width / this.#sampling.mcuWidth);
    const mcusPerColumn = Math.ceil(this.#height / this.#sampling.rowHeight);
    const blueDifference = planes.blueDifference;
    const redDifference = planes.redDifference;
    let previousY = 0;
    let previousCb = 0;
    let previousCr = 0;
    let mcu = 0;
    let restart = 0;
    for (let mcuY = 0; mcuY < mcusPerColumn; mcuY += 1) {
      for (let mcuX = 0; mcuX < mcusPerLine; mcuX += 1) {
        if (this.#restartInterval > 0 && mcu > 0 && mcu % this.#restartInterval === 0) {
          this.#writer.flushBits();
          this.#writer.word(65488 + (restart & 7));
          restart += 1;
          previousY = 0;
          previousCb = 0;
          previousCr = 0;
          await this.#writePending();
        }
        for (let blockY = 0; blockY < this.#sampling.luminanceVertical; blockY += 1) {
          for (let blockX = 0; blockX < this.#sampling.luminanceHorizontal; blockX += 1) {
            const x = mcuX * this.#sampling.luminanceHorizontal + blockX;
            const y = mcuY * this.#sampling.luminanceVertical + blockY;
            const coefficient = planes.luminance.coefficients[(y * planes.luminance.storageBlocksPerLine + x) * 64] ?? 0;
            if (refinement)
              this.#writer.bits(coefficient & 1, 1);
            else {
              previousY = encodeProgressiveDcFirst(this.#writer, coefficient, previousY, luminanceCodes, 1);
            }
          }
        }
        if (!this.#grayscale) {
          if (!blueDifference || !redDifference) {
            throw invalidInput("Progressive JPEG chrominance coefficient storage is missing");
          }
          const offset = (mcuY * blueDifference.storageBlocksPerLine + mcuX) * 64;
          const cb = blueDifference.coefficients[offset] ?? 0;
          const cr = redDifference.coefficients[offset] ?? 0;
          if (refinement) {
            this.#writer.bits(cb & 1, 1);
            this.#writer.bits(cr & 1, 1);
          } else {
            previousCb = encodeProgressiveDcFirst(this.#writer, cb, previousCb, chrominanceCodes, 1);
            previousCr = encodeProgressiveDcFirst(this.#writer, cr, previousCr, chrominanceCodes, 1);
          }
        }
        mcu += 1;
        await this.#writePending();
      }
    }
    this.#writer.flushBits();
    await this.#writePending(true);
  }
  async #writeProgressiveAcScan(plane, component, refinement) {
    const successiveLow = refinement ? 0 : component.id === 1 ? 1 : 0;
    const codes = progressiveAcTable(plane, refinement, successiveLow);
    writeHuffmanTables(this.#writer, [{ tableClass: 1, tableId: component.table, table: codes }]);
    writeScanHeader(this.#writer, [component], 1, 63, refinement ? 1 : 0, refinement ? 0 : component.id === 1 ? 1 : 0);
    await this.#writePending(true);
    let block = 0;
    let restart = 0;
    for (let blockY = 0; blockY < plane.blocksPerColumn; blockY += 1) {
      for (let blockX = 0; blockX < plane.blocksPerLine; blockX += 1) {
        if (this.#restartInterval > 0 && block > 0 && block % this.#restartInterval === 0) {
          this.#writer.flushBits();
          this.#writer.word(65488 + (restart & 7));
          restart += 1;
          await this.#writePending();
        }
        const offset = (blockY * plane.storageBlocksPerLine + blockX) * 64;
        if (refinement) {
          encodeProgressiveAcRefinement(this.#writer, plane.coefficients, offset, codes, 1, 63, successiveLow);
        } else {
          encodeProgressiveAcFirst(this.#writer, plane.coefficients, offset, codes, 1, 63, successiveLow);
        }
        block += 1;
        await this.#writePending();
      }
    }
    this.#writer.flushBits();
    await this.#writePending(true);
  }
  async #writeProgressiveScans(planes) {
    await this.#writeProgressiveDcScan(planes, false);
    await this.#writeProgressiveDcScan(planes, true);
    await this.#writeProgressiveAcScan(planes.luminance, luminanceScanComponent, false);
    if (!this.#grayscale) {
      if (!planes.blueDifference || !planes.redDifference) {
        throw invalidInput("Progressive JPEG chrominance coefficient storage is missing");
      }
      await this.#writeProgressiveAcScan(planes.blueDifference, blueDifferenceScanComponent, false);
      await this.#writeProgressiveAcScan(planes.redDifference, redDifferenceScanComponent, false);
    }
    await this.#writeProgressiveAcScan(planes.luminance, luminanceScanComponent, true);
  }
  async finish() {
    if (this.#finished)
      throw new Error("JPEG encoder is already finished");
    this.#finished = true;
    if (this.#receivedRows !== this.#height) {
      throw invalidInput(`JPEG encoder received ${this.#receivedRows} of ${this.#height} rows`);
    }
    if (this.#bufferedRows > 0) {
      const rowBytes = this.#width * (this.#grayscale ? 1 : 3);
      const lastOffset = (this.#bufferedRows - 1) * rowBytes;
      while (this.#bufferedRows < this.#sampling.rowHeight) {
        this.#rows.copyWithin(this.#bufferedRows * rowBytes, lastOffset, lastOffset + rowBytes);
        this.#bufferedRows += 1;
      }
      await this.#encodeRows();
    }
    const progressivePlanes = this.#progressivePlanes;
    if (progressivePlanes) {
      try {
        await this.#writeProgressiveScans(progressivePlanes);
      } finally {
        this.#progressivePlanes = void 0;
      }
      await this.#sink.write(Uint8Array.of(255, 217));
      return;
    }
    this.#writer.flushBits();
    const remaining = this.#writer.take();
    if (remaining.byteLength > 0)
      await this.#sink.write(remaining);
    await this.#sink.write(Uint8Array.of(255, 217));
  }
  async abort() {
    this.#finished = true;
    this.#progressivePlanes = void 0;
  }
};
var createBaselineJpegEncoder = async (sink, request) => {
  if (!Number.isSafeInteger(request.width) || !Number.isSafeInteger(request.height) || request.width < 1 || request.height < 1 || request.width > 65535 || request.height > 65535) {
    throw invalidInput(`Invalid JPEG output dimensions: ${request.width}x${request.height}`);
  }
  const encoderOptions = options(request.options);
  const encoder = new JpegEncoder(sink, request.width, request.height, request.pixelFormat, encoderOptions, request.metadata, request.limits?.maxDecodedBytes ?? defaultImageLimits.maxDecodedBytes);
  await encoder.start();
  return encoder;
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/jpeg-source.js
var bufferBytes = 65536;
var JpegUnexpectedRestart = class extends Error {
  marker;
  constructor(marker) {
    super(`Unexpected JPEG restart marker ${marker - 208}`);
    this.name = "JpegUnexpectedRestart";
    this.marker = marker;
  }
};
var JpegUnexpectedScanBoundary = class extends Error {
  marker;
  offset;
  constructor(marker, offset) {
    super(`Unexpected JPEG scan boundary ff${marker.toString(16)}`);
    this.name = "JpegUnexpectedScanBoundary";
    this.marker = marker;
    this.offset = offset;
  }
};
var JpegEntropyReader = class {
  #source;
  #buffer = new Uint8Array(bufferBytes);
  #tolerant;
  #recoverScanBoundary;
  #bufferStart;
  #offset = 0;
  #end = 0;
  #bits = 0;
  #ended = false;
  #bitCount = 0;
  constructor(source, offset, tolerant = false, recoverScanBoundary = false) {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > source.size) {
      throw invalidInput(`Invalid JPEG entropy offset: ${offset}`);
    }
    this.#source = source;
    this.#bufferStart = offset;
    this.#tolerant = tolerant;
    this.#recoverScanBoundary = recoverScanBoundary;
  }
  get available() {
    return this.#end - this.#offset;
  }
  get position() {
    return this.#bufferStart + this.#offset;
  }
  get ended() {
    return this.#ended;
  }
  async refill() {
    if (this.#offset > 0) {
      this.#buffer.copyWithin(0, this.#offset, this.#end);
      this.#bufferStart += this.#offset;
      this.#end -= this.#offset;
      this.#offset = 0;
    }
    if (this.#end === this.#buffer.byteLength)
      return;
    const position = this.#bufferStart + this.#end;
    const length = Math.min(this.#buffer.byteLength - this.#end, this.#source.size - position);
    if (length <= 0)
      return;
    const data = await this.#source.read(position, length);
    if (data.byteLength !== length) {
      throw truncatedInput(`Expected ${length} JPEG entropy bytes at offset ${position}, received ${data.byteLength}`);
    }
    this.#buffer.set(data, this.#end);
    this.#end += data.byteLength;
  }
  #tryFillBits() {
    if (this.#offset >= this.#end)
      return false;
    const value = this.#buffer[this.#offset] ?? 0;
    if (value === 255) {
      if (this.#offset + 1 >= this.#end)
        return false;
      if (this.#buffer[this.#offset + 1] !== 0)
        return false;
      this.#offset += 2;
    } else {
      this.#offset += 1;
    }
    if (this.#bitCount === 0)
      this.#bits = 0;
    this.#bits = (this.#bits << 8 | value) >>> 0;
    this.#bitCount += 8;
    return true;
  }
  #fillBits() {
    if (this.#tryFillBits())
      return;
    if (this.#offset >= this.#end)
      throw truncatedInput("JPEG entropy data is truncated");
    const value = this.#buffer[this.#offset] ?? 0;
    this.#offset += 1;
    if (value === 255) {
      if (this.#offset >= this.#end)
        throw truncatedInput("JPEG entropy byte stuffing is truncated");
      const stuffed = this.#buffer[this.#offset] ?? 0;
      this.#offset += 1;
      if (this.#tolerant && stuffed >= 208 && stuffed <= 215) {
        throw new JpegUnexpectedRestart(stuffed);
      }
      if (this.#recoverScanBoundary && (stuffed === 196 || stuffed === 218 || stuffed === 217)) {
        throw new JpegUnexpectedScanBoundary(stuffed, this.position - 2);
      }
      if (stuffed !== 0)
        throw invalidInput(`Unexpected JPEG marker ff${stuffed.toString(16)}`);
    }
    if (this.#bitCount === 0)
      this.#bits = 0;
    this.#bits = (this.#bits << 8 | value) >>> 0;
    this.#bitCount += 8;
  }
  readBit() {
    if (this.#bitCount === 0)
      this.#fillBits();
    this.#bitCount -= 1;
    return this.#bits >>> this.#bitCount & 1;
  }
  readBits(length) {
    let value = 0;
    let remaining = length;
    while (remaining > 0) {
      if (this.#bitCount === 0)
        this.#fillBits();
      const take = Math.min(remaining, this.#bitCount);
      const shift = this.#bitCount - take;
      value = value << take | this.#bits >>> shift & (1 << take) - 1;
      this.#bitCount -= take;
      if (this.#bitCount === 0)
        this.#bits = 0;
      remaining -= take;
    }
    return value;
  }
  peekBits(length) {
    if (length <= 0)
      return 0;
    while (this.#bitCount < length) {
      if (!this.#tryFillBits())
        return void 0;
    }
    return this.#bits >>> this.#bitCount - length & (1 << length) - 1;
  }
  skipBits(length) {
    let remaining = length;
    while (remaining > 0) {
      if (this.#bitCount === 0)
        this.#fillBits();
      const take = Math.min(remaining, this.#bitCount);
      this.#bitCount -= take;
      if (this.#bitCount === 0)
        this.#bits = 0;
      remaining -= take;
    }
  }
  skipRemainingAc(fastLengths, fastSymbols, startIndex) {
    let index = startIndex;
    let bits = this.#bits;
    let bitCount = this.#bitCount;
    let offset = this.#offset;
    const buffer = this.#buffer;
    const end = this.#end;
    while (index < 64) {
      while (bitCount < 8) {
        if (offset >= end) {
          this.#bits = bits;
          this.#bitCount = bitCount;
          this.#offset = offset;
          return index;
        }
        const value = buffer[offset] ?? 0;
        if (value === 255) {
          if (offset + 1 >= end) {
            this.#bits = bits;
            this.#bitCount = bitCount;
            this.#offset = offset;
            return index;
          }
          if (buffer[offset + 1] !== 0) {
            this.#bits = bits;
            this.#bitCount = bitCount;
            this.#offset = offset;
            return index;
          }
          offset += 2;
        } else {
          offset += 1;
        }
        if (bitCount === 0)
          bits = 0;
        bits = (bits << 8 | value) >>> 0;
        bitCount += 8;
      }
      const prefix = bits >>> bitCount - 8 & 255;
      const huffmanLength = fastLengths[prefix] ?? 0;
      if (huffmanLength === 0) {
        this.#bits = bits;
        this.#bitCount = bitCount;
        this.#offset = offset;
        return index;
      }
      const symbol = fastSymbols[prefix] ?? 0;
      const extra = symbol & 15;
      let remaining = huffmanLength + extra;
      while (remaining > 0) {
        if (bitCount === 0) {
          this.#bits = bits;
          this.#bitCount = bitCount;
          this.#offset = offset;
          this.#fillBits();
          bits = this.#bits;
          bitCount = this.#bitCount;
          offset = this.#offset;
        }
        const take = remaining < bitCount ? remaining : bitCount;
        bitCount -= take;
        if (bitCount === 0)
          bits = 0;
        remaining -= take;
      }
      if (extra === 0) {
        if (symbol >>> 4 !== 15) {
          this.#bits = bits;
          this.#bitCount = bitCount;
          this.#offset = offset;
          return -1;
        }
        index += 16;
        continue;
      }
      index += (symbol >>> 4) + 1;
      if (index > 64) {
        this.#bits = bits;
        this.#bitCount = bitCount;
        this.#offset = offset;
        throw invalidInput("JPEG AC coefficient exceeds its block");
      }
    }
    this.#bits = bits;
    this.#bitCount = bitCount;
    this.#offset = offset;
    return -1;
  }
  receiveAndExtend(length) {
    if (length === 0)
      return 0;
    const value = this.readBits(length);
    return value >= 1 << length - 1 ? value : value + (-1 << length) + 1;
  }
  restart(expected) {
    this.#bits = 0;
    this.#bitCount = 0;
    if (!this.#tolerant) {
      while (this.#offset < this.#end && this.#buffer[this.#offset] === 255)
        this.#offset += 1;
      if (this.#offset >= this.#end)
        throw truncatedInput("JPEG restart marker is truncated");
      const marker = this.#buffer[this.#offset] ?? 0;
      this.#offset += 1;
      if (marker !== 208 + (expected & 7)) {
        throw invalidInput(`Expected JPEG restart marker ${expected & 7}`);
      }
      return marker;
    }
    const recoveryEnd = Math.min(this.#end, this.#offset + bufferBytes);
    while (this.#offset < recoveryEnd) {
      if (this.#buffer[this.#offset] !== 255) {
        this.#offset += 1;
        continue;
      }
      this.#offset += 1;
      while (this.#offset < recoveryEnd && this.#buffer[this.#offset] === 255)
        this.#offset += 1;
      if (this.#offset >= recoveryEnd)
        break;
      const marker = this.#buffer[this.#offset] ?? 0;
      this.#offset += 1;
      if (marker === 0)
        continue;
      if (marker === 217) {
        this.#ended = true;
        return marker;
      }
      if (marker >= 208 && marker <= 215)
        return marker;
      throw invalidInput(`Expected JPEG restart marker ${expected & 7}`);
    }
    throw invalidInput("JPEG restart recovery exceeded 64 KiB");
  }
  scanEnd() {
    this.#bits = 0;
    this.#bitCount = 0;
    if (this.#offset >= this.#end || this.#buffer[this.#offset] !== 255) {
      throw invalidInput("JPEG scan contains trailing entropy data");
    }
    return this.position;
  }
  async finish() {
    this.#bits = 0;
    this.#bitCount = 0;
    if (this.#ended)
      return;
    while (true) {
      if (this.available < 4)
        await this.refill();
      if (this.#offset >= this.#end)
        throw truncatedInput("JPEG end marker is missing");
      if (this.#buffer[this.#offset] !== 255) {
        this.#offset += 1;
        continue;
      }
      this.#offset += 1;
      while (true) {
        if (this.#offset >= this.#end) {
          await this.refill();
          if (this.#offset >= this.#end)
            throw truncatedInput("JPEG end marker is truncated");
        }
        if (this.#buffer[this.#offset] !== 255)
          break;
        this.#offset += 1;
      }
      const marker = this.#buffer[this.#offset] ?? 0;
      this.#offset += 1;
      if (marker === 0)
        continue;
      if (marker === 217)
        return;
      throw invalidInput("Baseline JPEG contains additional unsupported scans");
    }
  }
};
var indexJpegEntropy = async (source, scanOffset, restartInterval, maximumRestarts = Number.MAX_SAFE_INTEGER, targetMcu = Number.MAX_SAFE_INTEGER, tolerant = false) => {
  let position = scanOffset;
  let restart = 0;
  let restartPoint;
  let markerPrefix = false;
  while (position < source.size) {
    const length = Math.min(bufferBytes, source.size - position);
    const data = await source.read(position, length);
    if (data.byteLength !== length) {
      throw truncatedInput(`Expected ${length} JPEG entropy bytes at offset ${position}, received ${data.byteLength}`);
    }
    for (let offset = 0; offset < data.byteLength; offset += 1) {
      const value = data[offset] ?? 0;
      if (!markerPrefix) {
        markerPrefix = value === 255;
        continue;
      }
      if (value === 255)
        continue;
      markerPrefix = false;
      if (value === 0)
        continue;
      const markerPosition = position + offset + 1;
      if (value >= 208 && value <= 215) {
        if (restartInterval === 0)
          throw invalidInput("JPEG restart marker has no restart interval");
        if (!tolerant && value !== 208 + (restart & 7)) {
          throw invalidInput(`Expected JPEG restart marker ${restart & 7}`);
        }
        restart += 1;
        if (restart > maximumRestarts) {
          throw limitExceeded(`JPEG restart index exceeds ${maximumRestarts} entries`);
        }
        const point = { marker: value, mcu: restart * restartInterval, offset: markerPosition };
        if (point.mcu <= targetMcu) {
          restartPoint = point;
        } else if (targetMcu !== Number.MAX_SAFE_INTEGER) {
          return {
            endOffset: markerPosition,
            restartCount: restart,
            ...restartPoint ? { restart: restartPoint } : {}
          };
        }
      } else if (value === 217) {
        return {
          endOffset: markerPosition,
          restartCount: restart,
          ...restartPoint ? { restart: restartPoint } : {}
        };
      } else {
        throw invalidInput(`Baseline JPEG contains unsupported marker ff${value.toString(16)}`);
      }
    }
    position += data.byteLength;
  }
  throw truncatedInput("JPEG end marker is missing");
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/jpeg-baseline.js
var zigZag2 = Int32Array.of(0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63);
var createIdctBasis = (size) => Float64Array.from({ length: size * size }, (_, index) => {
  const frequency = Math.floor(index / size);
  const position = index % size;
  const normalization = frequency === 0 ? Math.SQRT1_2 : 1;
  return 0.5 * normalization * Math.cos((2 * position + 1) * frequency * Math.PI / (2 * size));
});
var idctBasis = createIdctBasis(8);
var idctBasis4 = createIdctBasis(4);
var idctBasis2 = createIdctBasis(2);
var idct4b00 = idctBasis4[0] ?? 0;
var idct4b01 = idctBasis4[1] ?? 0;
var idct4b02 = idctBasis4[2] ?? 0;
var idct4b03 = idctBasis4[3] ?? 0;
var idct4b10 = idctBasis4[4] ?? 0;
var idct4b11 = idctBasis4[5] ?? 0;
var idct4b12 = idctBasis4[6] ?? 0;
var idct4b13 = idctBasis4[7] ?? 0;
var idct4b20 = idctBasis4[8] ?? 0;
var idct4b21 = idctBasis4[9] ?? 0;
var idct4b22 = idctBasis4[10] ?? 0;
var idct4b23 = idctBasis4[11] ?? 0;
var idct4b30 = idctBasis4[12] ?? 0;
var idct4b31 = idctBasis4[13] ?? 0;
var idct4b32 = idctBasis4[14] ?? 0;
var idct4b33 = idctBasis4[15] ?? 0;
var byte4 = (data, index) => data[index] ?? 0;
var isArithmeticFrameMarker = (marker) => marker === 201 || marker === 202 || marker === 203 || marker === 205 || marker === 206 || marker === 207;
var isAvi1Segment = (data, start, end) => end - start >= 4 && byte4(data, start) === 65 && byte4(data, start + 1) === 86 && byte4(data, start + 2) === 73 && byte4(data, start + 3) === 49;
var readUint16 = (data, offset) => {
  if (offset < 0 || offset + 2 > data.byteLength)
    throw truncatedInput("JPEG segment is truncated");
  return byte4(data, offset) * 256 + byte4(data, offset + 1);
};
var huffmanTable = (counts, symbols) => {
  const firstCodes = new Int32Array(16);
  const firstSymbols = new Int32Array(16);
  const fastLengths = new Uint8Array(256);
  const fastSymbols = new Uint8Array(256);
  let code = 0;
  let symbol = 0;
  for (let index = 0; index < 16; index += 1) {
    const count = byte4(counts, index);
    const length = index + 1;
    firstCodes[index] = code;
    firstSymbols[index] = symbol;
    if (code + count > 1 << index + 1)
      throw invalidInput("JPEG Huffman table is oversubscribed");
    if (length <= 8) {
      const suffixCount = 1 << 8 - length;
      for (let symbolOffset = 0; symbolOffset < count; symbolOffset += 1) {
        const prefix = (code + symbolOffset) * suffixCount;
        const value = byte4(symbols, symbol + symbolOffset);
        for (let suffix = 0; suffix < suffixCount; suffix += 1) {
          const entry = prefix + suffix;
          fastLengths[entry] = length;
          fastSymbols[entry] = value;
        }
      }
    }
    code = code + count << 1;
    symbol += count;
  }
  return { counts, symbols, firstCodes, firstSymbols, fastLengths, fastSymbols };
};
var installMjpegHuffmanTables = (dcTables, acTables) => {
  if (!dcTables.has(0))
    dcTables.set(0, huffmanTable(luminanceDcCounts, luminanceDcValues));
  if (!acTables.has(0))
    acTables.set(0, huffmanTable(luminanceAcCounts, luminanceAcValues));
  if (!dcTables.has(1))
    dcTables.set(1, huffmanTable(chrominanceDcCounts, chrominanceDcValues));
  if (!acTables.has(1))
    acTables.set(1, huffmanTable(chrominanceAcCounts, chrominanceAcValues));
};
var parseQuantizationTables = (data, start, end, tables) => {
  let offset = start;
  while (offset < end) {
    const specification = byte4(data, offset);
    offset += 1;
    const precision = specification >>> 4;
    const table2 = new Int32Array(64);
    if (precision !== 0 && precision !== 1)
      throw invalidInput("JPEG quantization table precision is invalid");
    const sampleBytes = precision + 1;
    if (offset + 64 * sampleBytes > end)
      throw truncatedInput("JPEG quantization table is truncated");
    for (let index = 0; index < 64; index += 1) {
      const target = byte4(zigZag2, index);
      table2[target] = precision === 0 ? byte4(data, offset) : readUint16(data, offset);
      offset += sampleBytes;
    }
    tables.set(specification & 15, table2);
  }
};
var parseHuffmanTables = (data, start, end, dcTables, acTables) => {
  let offset = start;
  while (offset < end) {
    const specification = byte4(data, offset);
    offset += 1;
    if (offset + 16 > end)
      throw truncatedInput("JPEG Huffman table counts are truncated");
    const counts = data.slice(offset, offset + 16);
    offset += 16;
    let symbolCount = 0;
    for (const count of counts)
      symbolCount += count;
    if (symbolCount < 1 || offset + symbolCount > end)
      throw truncatedInput("JPEG Huffman table symbols are truncated");
    const table2 = huffmanTable(counts, data.slice(offset, offset + symbolCount));
    offset += symbolCount;
    const tableClass = specification >>> 4;
    if (tableClass === 0)
      dcTables.set(specification & 15, table2);
    else if (tableClass === 1)
      acTables.set(specification & 15, table2);
    else
      throw invalidInput("JPEG Huffman table class is invalid");
  }
};
var parseFrame = (data, start, end) => {
  if (end - start < 6)
    throw truncatedInput("JPEG frame header is truncated");
  const precision = byte4(data, start);
  if (precision === 12)
    throw unsupportedOperation("12-bit JPEG samples are unsupported");
  if (precision !== 8)
    throw invalidInput("JPEG precision must be 8 or 12 bits");
  const height = readUint16(data, start + 1);
  const width = readUint16(data, start + 3);
  const componentCount = byte4(data, start + 5);
  if (componentCount !== 1 && componentCount !== 3 && componentCount !== 4 || start + 6 + componentCount * 3 !== end) {
    throw invalidInput("JPEG must contain one, three, or four components");
  }
  const components = [];
  let blocksPerMcu = 0;
  for (let index = 0; index < componentCount; index += 1) {
    const offset = start + 6 + index * 3;
    const sampling = byte4(data, offset + 1);
    const horizontalSampling = sampling >>> 4;
    const verticalSampling = sampling & 15;
    if (horizontalSampling < 1 || horizontalSampling > 4 || verticalSampling < 1 || verticalSampling > 4) {
      throw invalidInput("JPEG component sampling factor is invalid");
    }
    blocksPerMcu += horizontalSampling * verticalSampling;
    components.push({
      id: byte4(data, offset),
      horizontalSampling,
      verticalSampling,
      quantizationId: byte4(data, offset + 2)
    });
  }
  if (blocksPerMcu > 10)
    throw invalidInput("JPEG sampling factors exceed ten blocks per MCU");
  return { width, height, components };
};
var parseAdobeTransform = (data, start, end) => {
  if (end - start < 12 || byte4(data, start) !== 65 || byte4(data, start + 1) !== 100 || byte4(data, start + 2) !== 111 || byte4(data, start + 3) !== 98 || byte4(data, start + 4) !== 101 || byte4(data, start + 5) !== 0) {
    return void 0;
  }
  return byte4(data, start + 11);
};
var colorTransform = (frame, adobeTransform2, nativeComponents = false) => {
  if (frame.components.length === 1)
    return "gray";
  if (frame.components.length === 3) {
    if (adobeTransform2 === 0)
      return "rgb";
    if (adobeTransform2 === void 0) {
      const [red, green, blue] = frame.components;
      if (red?.id === 82 && green?.id === 71 && blue?.id === 66)
        return "rgb";
      return "ycbcr";
    }
    if (adobeTransform2 === 1)
      return "ycbcr";
    throw invalidInput(`Adobe transform ${adobeTransform2} is invalid for a three-component JPEG`);
  }
  if (nativeComponents)
    return "components";
  if (adobeTransform2 === 0)
    return "cmyk";
  if (adobeTransform2 === 2)
    return "ycck";
  if (adobeTransform2 === void 0) {
    throw invalidInput("Four-component JPEG requires an Adobe color-transform marker");
  }
  throw invalidInput(`Adobe transform ${adobeTransform2} is invalid for a four-component JPEG`);
};
var parseIccChunk = (data, start, end) => {
  const name = "ICC_PROFILE\0";
  if (end - start < 14)
    return void 0;
  for (let index = 0; index < name.length; index += 1) {
    if (byte4(data, start + index) !== name.charCodeAt(index))
      return void 0;
  }
  const sequence = byte4(data, start + 12);
  const count = byte4(data, start + 13);
  if (sequence < 1 || count < 1 || sequence > count) {
    throw invalidInput("JPEG ICC chunk numbering is invalid");
  }
  return { sequence, count, data: data.slice(start + 14, end) };
};
var assembleIccProfile = (chunks) => {
  if (chunks.length === 0)
    return void 0;
  const count = chunks[0]?.count ?? 0;
  if (count !== chunks.length || chunks.some((chunk) => chunk.count !== count)) {
    throw invalidInput("JPEG ICC profile chunks are incomplete");
  }
  const ordered = new Array(count);
  let bytes = 0;
  for (const chunk of chunks) {
    if (ordered[chunk.sequence - 1])
      throw invalidInput("JPEG ICC profile repeats a chunk");
    ordered[chunk.sequence - 1] = chunk.data;
    bytes += chunk.data.byteLength;
    if (bytes > 16 * 1024 * 1024)
      throw invalidInput("JPEG ICC profile exceeds 16 MiB");
  }
  const profile = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of ordered) {
    if (!chunk)
      throw invalidInput("JPEG ICC profile chunks are incomplete");
    profile.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return profile;
};
var createIccTransform = (chunks, jpegColorTransform) => {
  const profile = assembleIccProfile(chunks);
  if (!profile)
    return void 0;
  const transform = parseJpegIccTransform(profile);
  const fourComponent = jpegColorTransform === "cmyk" || jpegColorTransform === "ycck";
  if (fourComponent && transform.kind !== "cmyk" || !fourComponent && transform.kind !== "rgb") {
    throw invalidInput("JPEG components do not match the embedded ICC input color space");
  }
  return transform;
};
var nextSourceMarker = async (reader, tolerant = false) => {
  let prefix = await reader.readByte();
  if (prefix !== 255) {
    if (!tolerant)
      throw invalidInput("JPEG marker prefix is missing");
    let previous = prefix;
    while (true) {
      const current = await reader.readByte();
      if (previous === 255 && current === 217)
        return current;
      previous = current;
    }
  }
  while (prefix === 255)
    prefix = await reader.readByte();
  if (prefix === 0 || prefix >= 208 && prefix <= 216) {
    throw invalidInput("JPEG contains an unexpected standalone marker");
  }
  return prefix;
};
var sourceSegment = async (reader) => {
  const lengthBytes = await reader.read(2);
  const length = readUint16(lengthBytes, 0);
  if (length < 2)
    throw invalidInput("JPEG segment length is invalid");
  return reader.read(length - 2);
};
var parseBaselineJpegSource = async (source, applyIcc = true) => {
  const reader = new SourceReader(source);
  const signature3 = await reader.read(2);
  if (readUint16(signature3, 0) !== 65496)
    throw invalidInput("JPEG start marker is missing");
  const quantizationTables = /* @__PURE__ */ new Map();
  const dcTables = /* @__PURE__ */ new Map();
  const acTables = /* @__PURE__ */ new Map();
  let frame;
  let adobeTransform2;
  const iccChunks = [];
  let restartInterval = 0;
  let motionJpeg = false;
  while (reader.position < source.size) {
    const marker = await nextSourceMarker(reader);
    if (marker === 217)
      throw invalidInput("JPEG ended before image data");
    const payload = await sourceSegment(reader);
    const start = 0;
    const end = payload.byteLength;
    if (marker === 219)
      parseQuantizationTables(payload, start, end, quantizationTables);
    else if (marker === 196)
      parseHuffmanTables(payload, start, end, dcTables, acTables);
    else if (marker === 224)
      motionJpeg ||= isAvi1Segment(payload, start, end);
    else if (marker === 226) {
      const chunk = parseIccChunk(payload, start, end);
      if (chunk)
        iccChunks.push(chunk);
    } else if (marker === 238) {
      adobeTransform2 = parseAdobeTransform(payload, start, end) ?? adobeTransform2;
    } else if (isArithmeticFrameMarker(marker)) {
      throw unsupportedOperation("Arithmetic-coded JPEG images are unsupported");
    } else if (marker === 192 || marker === 193) {
      if (frame)
        throw invalidInput("JPEG contains multiple frames");
      frame = parseFrame(payload, start, end);
    } else if (marker === 194) {
      return void 0;
    } else if (marker === 221) {
      if (end !== 2)
        throw invalidInput("JPEG restart interval is invalid");
      restartInterval = readUint16(payload, 0);
    } else if (marker === 218) {
      if (!frame)
        throw invalidInput("JPEG scan appears before its frame");
      const selectors = byte4(payload, 0);
      if (selectors !== frame.components.length || 1 + selectors * 2 + 3 !== end) {
        return void 0;
      }
      for (let index = 0; index < selectors; index += 1) {
        const selectorOffset = 1 + index * 2;
        const component = frame.components.find((candidate) => candidate.id === byte4(payload, selectorOffset));
        if (!component)
          throw invalidInput("JPEG scan references an unknown component");
        const tables = byte4(payload, selectorOffset + 1);
        component.dcTableId = tables >>> 4;
        component.acTableId = tables & 15;
      }
      const spectralOffset = 1 + selectors * 2;
      if (byte4(payload, spectralOffset) !== 0 || byte4(payload, spectralOffset + 1) !== 63 || byte4(payload, spectralOffset + 2) !== 0) {
        return void 0;
      }
      if (motionJpeg)
        installMjpegHuffmanTables(dcTables, acTables);
      let maximumHorizontalSampling = 1;
      let maximumVerticalSampling = 1;
      const components = [];
      const singleComponent = frame.components.length === 1;
      for (const component of frame.components) {
        const quantization = quantizationTables.get(component.quantizationId);
        const dcTable = component.dcTableId === void 0 ? void 0 : dcTables.get(component.dcTableId);
        const acTable = component.acTableId === void 0 ? void 0 : acTables.get(component.acTableId);
        if (!quantization)
          throw invalidInput("JPEG scan references a missing quantization table");
        if (!dcTable || !acTable) {
          if (motionJpeg) {
            throw unsupportedOperation("AVI1/MJPEG frames that omit nonstandard Huffman tables are unsupported");
          }
          throw invalidInput("JPEG scan references a missing Huffman table");
        }
        const horizontalSampling = singleComponent ? 1 : component.horizontalSampling;
        const verticalSampling = singleComponent ? 1 : component.verticalSampling;
        maximumHorizontalSampling = Math.max(maximumHorizontalSampling, horizontalSampling);
        maximumVerticalSampling = Math.max(maximumVerticalSampling, verticalSampling);
        components.push({
          ...component,
          horizontalSampling,
          verticalSampling,
          quantization,
          dcTable,
          acTable
        });
      }
      const jpegColorTransform = colorTransform(frame, adobeTransform2);
      const iccTransform = applyIcc ? createIccTransform(iccChunks, jpegColorTransform) : void 0;
      return {
        source,
        width: frame.width,
        height: frame.height,
        components,
        colorTransform: jpegColorTransform,
        ...iccTransform ? { iccTransform } : {},
        maximumHorizontalSampling,
        maximumVerticalSampling,
        mcusPerLine: Math.ceil(frame.width / (8 * maximumHorizontalSampling)),
        mcusPerColumn: Math.ceil(frame.height / (8 * maximumVerticalSampling)),
        restartInterval,
        scanOffset: reader.position
      };
    }
  }
  throw truncatedInput("JPEG is missing image data");
};
var EntropyReader = class {
  #data;
  #tolerant;
  #offset;
  #bits = 0;
  #ended = false;
  #bitCount = 0;
  constructor(data, offset, tolerant = false) {
    this.#data = data;
    this.#offset = offset;
    this.#tolerant = tolerant;
  }
  get ended() {
    return this.#ended;
  }
  #tryFillBits() {
    if (this.#offset >= this.#data.byteLength)
      return false;
    const value = byte4(this.#data, this.#offset);
    if (value === 255) {
      if (this.#offset + 1 >= this.#data.byteLength)
        return false;
      if (byte4(this.#data, this.#offset + 1) !== 0)
        return false;
      this.#offset += 2;
    } else {
      this.#offset += 1;
    }
    if (this.#bitCount === 0)
      this.#bits = 0;
    this.#bits = (this.#bits << 8 | value) >>> 0;
    this.#bitCount += 8;
    return true;
  }
  #fillBits() {
    if (this.#tryFillBits())
      return;
    if (this.#offset >= this.#data.byteLength)
      throw truncatedInput("JPEG entropy data is truncated");
    const value = byte4(this.#data, this.#offset);
    this.#offset += 1;
    if (value === 255) {
      if (this.#offset >= this.#data.byteLength) {
        throw truncatedInput("JPEG entropy byte stuffing is truncated");
      }
      const stuffed = byte4(this.#data, this.#offset);
      this.#offset += 1;
      if (this.#tolerant && stuffed >= 208 && stuffed <= 215) {
        throw new JpegUnexpectedRestart(stuffed);
      }
      if (stuffed !== 0)
        throw invalidInput(`Unexpected JPEG marker ff${stuffed.toString(16)}`);
    }
    if (this.#bitCount === 0)
      this.#bits = 0;
    this.#bits = (this.#bits << 8 | value) >>> 0;
    this.#bitCount += 8;
  }
  readBit() {
    if (this.#bitCount === 0)
      this.#fillBits();
    this.#bitCount -= 1;
    return this.#bits >>> this.#bitCount & 1;
  }
  readBits(length) {
    let value = 0;
    let remaining = length;
    while (remaining > 0) {
      if (this.#bitCount === 0)
        this.#fillBits();
      const take = Math.min(remaining, this.#bitCount);
      const shift = this.#bitCount - take;
      value = value << take | this.#bits >>> shift & (1 << take) - 1;
      this.#bitCount -= take;
      if (this.#bitCount === 0)
        this.#bits = 0;
      remaining -= take;
    }
    return value;
  }
  peekBits(length) {
    if (length <= 0)
      return 0;
    while (this.#bitCount < length) {
      if (!this.#tryFillBits())
        return void 0;
    }
    return this.#bits >>> this.#bitCount - length & (1 << length) - 1;
  }
  skipBits(length) {
    let remaining = length;
    while (remaining > 0) {
      if (this.#bitCount === 0)
        this.#fillBits();
      const take = Math.min(remaining, this.#bitCount);
      this.#bitCount -= take;
      if (this.#bitCount === 0)
        this.#bits = 0;
      remaining -= take;
    }
  }
  receiveAndExtend(length) {
    if (length === 0)
      return 0;
    const value = this.readBits(length);
    return value >= 1 << length - 1 ? value : value + (-1 << length) + 1;
  }
  restart(expected) {
    this.#bits = 0;
    this.#bitCount = 0;
    if (!this.#tolerant) {
      while (byte4(this.#data, this.#offset) === 255)
        this.#offset += 1;
      const marker = byte4(this.#data, this.#offset);
      this.#offset += 1;
      if (marker !== 208 + (expected & 7)) {
        throw invalidInput(`Expected JPEG restart marker ${expected & 7}`);
      }
      return marker;
    }
    const recoveryEnd = Math.min(this.#data.byteLength, this.#offset + 65536);
    while (this.#offset < recoveryEnd) {
      if (byte4(this.#data, this.#offset) !== 255) {
        this.#offset += 1;
        continue;
      }
      this.#offset += 1;
      while (this.#offset < recoveryEnd && byte4(this.#data, this.#offset) === 255) {
        this.#offset += 1;
      }
      if (this.#offset >= recoveryEnd)
        break;
      const marker = byte4(this.#data, this.#offset);
      this.#offset += 1;
      if (marker === 0)
        continue;
      if (marker === 217) {
        this.#ended = true;
        return marker;
      }
      if (marker >= 208 && marker <= 215)
        return marker;
      throw invalidInput(`Expected JPEG restart marker ${expected & 7}`);
    }
    throw invalidInput("JPEG restart recovery exceeded 64 KiB");
  }
  scanEnd() {
    this.#bits = 0;
    this.#bitCount = 0;
    if (byte4(this.#data, this.#offset) !== 255)
      throw invalidInput("JPEG scan contains trailing entropy data");
    return this.#offset;
  }
  finish() {
    this.#bits = 0;
    this.#bitCount = 0;
    if (this.#ended)
      return;
    while (this.#offset < this.#data.byteLength) {
      if (byte4(this.#data, this.#offset) !== 255) {
        this.#offset += 1;
        continue;
      }
      this.#offset += 1;
      while (this.#offset < this.#data.byteLength && byte4(this.#data, this.#offset) === 255) {
        this.#offset += 1;
      }
      if (this.#offset >= this.#data.byteLength) {
        throw truncatedInput("JPEG end marker is truncated");
      }
      const marker = byte4(this.#data, this.#offset);
      this.#offset += 1;
      if (marker === 0)
        continue;
      if (marker === 217)
        return;
      throw invalidInput("Baseline JPEG contains additional unsupported scans");
    }
    throw truncatedInput("JPEG end marker is missing");
  }
};
var decodeHuffman = (reader, table2) => {
  const prefix = reader.peekBits(8);
  if (prefix !== void 0) {
    const length = byte4(table2.fastLengths, prefix);
    if (length !== 0) {
      reader.skipBits(length);
      return byte4(table2.fastSymbols, prefix);
    }
  }
  let code = 0;
  for (let length = 0; length < 16; length += 1) {
    code = code << 1 | reader.readBit();
    const count = byte4(table2.counts, length);
    const offset = code - byte4(table2.firstCodes, length);
    if (offset >= 0 && offset < count) {
      const symbol = table2.symbols[byte4(table2.firstSymbols, length) + offset];
      if (symbol === void 0)
        throw invalidInput("JPEG Huffman symbol is missing");
      return symbol;
    }
  }
  throw invalidInput("JPEG Huffman code is invalid");
};
var decodeBlock = (reader, component, predictor2, coefficients2) => {
  coefficients2.fill(0);
  const dcLength = decodeHuffman(reader, component.dcTable);
  if (dcLength > 16)
    throw invalidInput("JPEG DC coefficient is invalid");
  const nextPredictor = predictor2 + reader.receiveAndExtend(dcLength);
  coefficients2[0] = nextPredictor;
  let index = 1;
  while (index < 64) {
    const symbol = decodeHuffman(reader, component.acTable);
    const zeroes = symbol >>> 4;
    const length = symbol & 15;
    if (length === 0) {
      if (zeroes !== 15)
        break;
      index += 16;
      continue;
    }
    index += zeroes;
    if (index >= 64)
      throw invalidInput("JPEG AC coefficient exceeds its block");
    coefficients2[byte4(zigZag2, index)] = reader.receiveAndExtend(length);
    index += 1;
  }
  return nextPredictor;
};
var lastZigZagForScale = (scaleDenominator2) => {
  if (scaleDenominator2 === 1)
    return 63;
  if (scaleDenominator2 === 2)
    return 24;
  if (scaleDenominator2 === 4)
    return 4;
  return 0;
};
var clearReducedCoefficients = (coefficients2, lastZigZag) => {
  coefficients2[0] = 0;
  if (lastZigZag === 0)
    return;
  coefficients2[1] = 0;
  coefficients2[8] = 0;
  coefficients2[9] = 0;
  if (lastZigZag === 4)
    return;
  coefficients2[2] = 0;
  coefficients2[3] = 0;
  coefficients2[10] = 0;
  coefficients2[11] = 0;
  coefficients2[16] = 0;
  coefficients2[17] = 0;
  coefficients2[18] = 0;
  coefficients2[19] = 0;
  coefficients2[24] = 0;
  coefficients2[25] = 0;
  coefficients2[26] = 0;
  coefficients2[27] = 0;
};
var skipRemainingAc = (reader, table2, startIndex) => {
  const fastLengths = table2.fastLengths;
  const fastSymbols = table2.fastSymbols;
  let index = reader instanceof JpegEntropyReader ? reader.skipRemainingAc(fastLengths, fastSymbols, startIndex) : startIndex;
  if (index < 0)
    return;
  while (index < 64) {
    const prefix = reader.peekBits(8);
    if (prefix !== void 0) {
      const huffmanLength = fastLengths[prefix] ?? 0;
      if (huffmanLength !== 0) {
        const symbol2 = fastSymbols[prefix] ?? 0;
        const extra = symbol2 & 15;
        reader.skipBits(huffmanLength + extra);
        if (extra === 0) {
          if (symbol2 >>> 4 !== 15)
            return;
          index += 16;
          continue;
        }
        index += (symbol2 >>> 4) + 1;
        if (index > 64)
          throw invalidInput("JPEG AC coefficient exceeds its block");
        continue;
      }
    }
    const symbol = decodeHuffman(reader, table2);
    const zeroes = symbol >>> 4;
    const length = symbol & 15;
    if (length === 0) {
      if (zeroes !== 15)
        return;
      index += 16;
      continue;
    }
    index += zeroes;
    if (index >= 64)
      throw invalidInput("JPEG AC coefficient exceeds its block");
    reader.skipBits(length);
    index += 1;
  }
};
var decodeBlockLimited = (reader, component, predictor2, coefficients2, lastZigZag) => {
  if (lastZigZag >= 63)
    return decodeBlock(reader, component, predictor2, coefficients2);
  clearReducedCoefficients(coefficients2, lastZigZag);
  const dcLength = decodeHuffman(reader, component.dcTable);
  if (dcLength > 16)
    throw invalidInput("JPEG DC coefficient is invalid");
  const nextPredictor = predictor2 + reader.receiveAndExtend(dcLength);
  coefficients2[0] = nextPredictor;
  if (lastZigZag === 0) {
    skipRemainingAc(reader, component.acTable, 1);
    return nextPredictor;
  }
  const acTable = component.acTable;
  const fastLengths = acTable.fastLengths;
  const fastSymbols = acTable.fastSymbols;
  let index = 1;
  while (index < 64) {
    const prefix = reader.peekBits(8);
    let symbol;
    if (prefix !== void 0) {
      const huffmanLength = fastLengths[prefix] ?? 0;
      if (huffmanLength !== 0) {
        symbol = fastSymbols[prefix] ?? 0;
        reader.skipBits(huffmanLength);
      } else {
        symbol = decodeHuffman(reader, acTable);
      }
    } else {
      symbol = decodeHuffman(reader, acTable);
    }
    const zeroes = symbol >>> 4;
    const length = symbol & 15;
    if (length === 0) {
      if (zeroes !== 15)
        break;
      index += 16;
      if (index > lastZigZag) {
        skipRemainingAc(reader, acTable, index);
        break;
      }
      continue;
    }
    index += zeroes;
    if (index >= 64)
      throw invalidInput("JPEG AC coefficient exceeds its block");
    if (index <= lastZigZag) {
      coefficients2[byte4(zigZag2, index)] = reader.receiveAndExtend(length);
    } else {
      reader.skipBits(length);
    }
    index += 1;
    if (index > lastZigZag) {
      skipRemainingAc(reader, acTable, index);
      break;
    }
  }
  return nextPredictor;
};
var inverseDct = (coefficients2, quantization, workspace, activeRowIndices, _sampleWorkspace, output, outputStride, blockX, blockY, coefficientOffset2 = 0) => {
  let activeRowCount = 0;
  for (let vertical = 0; vertical < 8; vertical += 1) {
    const rowOffset = vertical * 8;
    let rowActive = false;
    for (let horizontal = 0; horizontal < 8; horizontal += 1) {
      const index = rowOffset + horizontal;
      const coefficient = coefficients2[coefficientOffset2 + index] ?? 0;
      if (coefficient === 0)
        continue;
      const scaled = coefficient * (quantization[index] ?? 0);
      const basisOffset = horizontal * 8;
      const basis0 = idctBasis[basisOffset] ?? 0;
      const basis1 = idctBasis[basisOffset + 1] ?? 0;
      const basis2 = idctBasis[basisOffset + 2] ?? 0;
      const basis3 = idctBasis[basisOffset + 3] ?? 0;
      const basis4 = idctBasis[basisOffset + 4] ?? 0;
      const basis5 = idctBasis[basisOffset + 5] ?? 0;
      const basis6 = idctBasis[basisOffset + 6] ?? 0;
      const basis7 = idctBasis[basisOffset + 7] ?? 0;
      if (rowActive) {
        workspace[rowOffset] = (workspace[rowOffset] ?? 0) + scaled * basis0;
        workspace[rowOffset + 1] = (workspace[rowOffset + 1] ?? 0) + scaled * basis1;
        workspace[rowOffset + 2] = (workspace[rowOffset + 2] ?? 0) + scaled * basis2;
        workspace[rowOffset + 3] = (workspace[rowOffset + 3] ?? 0) + scaled * basis3;
        workspace[rowOffset + 4] = (workspace[rowOffset + 4] ?? 0) + scaled * basis4;
        workspace[rowOffset + 5] = (workspace[rowOffset + 5] ?? 0) + scaled * basis5;
        workspace[rowOffset + 6] = (workspace[rowOffset + 6] ?? 0) + scaled * basis6;
        workspace[rowOffset + 7] = (workspace[rowOffset + 7] ?? 0) + scaled * basis7;
      } else {
        workspace[rowOffset] = scaled * basis0;
        workspace[rowOffset + 1] = scaled * basis1;
        workspace[rowOffset + 2] = scaled * basis2;
        workspace[rowOffset + 3] = scaled * basis3;
        workspace[rowOffset + 4] = scaled * basis4;
        workspace[rowOffset + 5] = scaled * basis5;
        workspace[rowOffset + 6] = scaled * basis6;
        workspace[rowOffset + 7] = scaled * basis7;
        activeRowIndices[activeRowCount] = vertical;
        activeRowCount += 1;
        rowActive = true;
      }
    }
  }
  for (let y = 0; y < 8; y += 1) {
    const outputOffset = (blockY * 8 + y) * outputStride + blockX * 8;
    let value0 = 0;
    let value1 = 0;
    let value2 = 0;
    let value3 = 0;
    let value4 = 0;
    let value5 = 0;
    let value6 = 0;
    let value7 = 0;
    for (let activeIndex = 0; activeIndex < activeRowCount; activeIndex += 1) {
      const vertical = activeRowIndices[activeIndex] ?? 0;
      const workspaceOffset = vertical * 8;
      const basis = idctBasis[workspaceOffset + y] ?? 0;
      value0 += basis * (workspace[workspaceOffset] ?? 0);
      value1 += basis * (workspace[workspaceOffset + 1] ?? 0);
      value2 += basis * (workspace[workspaceOffset + 2] ?? 0);
      value3 += basis * (workspace[workspaceOffset + 3] ?? 0);
      value4 += basis * (workspace[workspaceOffset + 4] ?? 0);
      value5 += basis * (workspace[workspaceOffset + 5] ?? 0);
      value6 += basis * (workspace[workspaceOffset + 6] ?? 0);
      value7 += basis * (workspace[workspaceOffset + 7] ?? 0);
    }
    const sample0 = Math.round(value0 + 128);
    const sample1 = Math.round(value1 + 128);
    const sample2 = Math.round(value2 + 128);
    const sample3 = Math.round(value3 + 128);
    const sample4 = Math.round(value4 + 128);
    const sample5 = Math.round(value5 + 128);
    const sample6 = Math.round(value6 + 128);
    const sample7 = Math.round(value7 + 128);
    output[outputOffset] = sample0 < 0 ? 0 : sample0 > 255 ? 255 : sample0;
    output[outputOffset + 1] = sample1 < 0 ? 0 : sample1 > 255 ? 255 : sample1;
    output[outputOffset + 2] = sample2 < 0 ? 0 : sample2 > 255 ? 255 : sample2;
    output[outputOffset + 3] = sample3 < 0 ? 0 : sample3 > 255 ? 255 : sample3;
    output[outputOffset + 4] = sample4 < 0 ? 0 : sample4 > 255 ? 255 : sample4;
    output[outputOffset + 5] = sample5 < 0 ? 0 : sample5 > 255 ? 255 : sample5;
    output[outputOffset + 6] = sample6 < 0 ? 0 : sample6 > 255 ? 255 : sample6;
    output[outputOffset + 7] = sample7 < 0 ? 0 : sample7 > 255 ? 255 : sample7;
  }
};
var inverseDct4 = (coefficients2, quantization, _workspace, _activeRowIndices, _sampleWorkspace, output, outputStride, blockX, blockY, coefficientOffset2 = 0) => {
  const c00 = (coefficients2[coefficientOffset2] ?? 0) * (quantization[0] ?? 0);
  const c01 = (coefficients2[coefficientOffset2 + 1] ?? 0) * (quantization[1] ?? 0);
  const c02 = (coefficients2[coefficientOffset2 + 2] ?? 0) * (quantization[2] ?? 0);
  const c03 = (coefficients2[coefficientOffset2 + 3] ?? 0) * (quantization[3] ?? 0);
  const c10 = (coefficients2[coefficientOffset2 + 8] ?? 0) * (quantization[8] ?? 0);
  const c11 = (coefficients2[coefficientOffset2 + 9] ?? 0) * (quantization[9] ?? 0);
  const c12 = (coefficients2[coefficientOffset2 + 10] ?? 0) * (quantization[10] ?? 0);
  const c13 = (coefficients2[coefficientOffset2 + 11] ?? 0) * (quantization[11] ?? 0);
  const c20 = (coefficients2[coefficientOffset2 + 16] ?? 0) * (quantization[16] ?? 0);
  const c21 = (coefficients2[coefficientOffset2 + 17] ?? 0) * (quantization[17] ?? 0);
  const c22 = (coefficients2[coefficientOffset2 + 18] ?? 0) * (quantization[18] ?? 0);
  const c23 = (coefficients2[coefficientOffset2 + 19] ?? 0) * (quantization[19] ?? 0);
  const c30 = (coefficients2[coefficientOffset2 + 24] ?? 0) * (quantization[24] ?? 0);
  const c31 = (coefficients2[coefficientOffset2 + 25] ?? 0) * (quantization[25] ?? 0);
  const c32 = (coefficients2[coefficientOffset2 + 26] ?? 0) * (quantization[26] ?? 0);
  const c33 = (coefficients2[coefficientOffset2 + 27] ?? 0) * (quantization[27] ?? 0);
  const w00 = c00 * idct4b00 + c01 * idct4b10 + c02 * idct4b20 + c03 * idct4b30;
  const w01 = c00 * idct4b01 + c01 * idct4b11 + c02 * idct4b21 + c03 * idct4b31;
  const w02 = c00 * idct4b02 + c01 * idct4b12 + c02 * idct4b22 + c03 * idct4b32;
  const w03 = c00 * idct4b03 + c01 * idct4b13 + c02 * idct4b23 + c03 * idct4b33;
  const w10 = c10 * idct4b00 + c11 * idct4b10 + c12 * idct4b20 + c13 * idct4b30;
  const w11 = c10 * idct4b01 + c11 * idct4b11 + c12 * idct4b21 + c13 * idct4b31;
  const w12 = c10 * idct4b02 + c11 * idct4b12 + c12 * idct4b22 + c13 * idct4b32;
  const w13 = c10 * idct4b03 + c11 * idct4b13 + c12 * idct4b23 + c13 * idct4b33;
  const w20 = c20 * idct4b00 + c21 * idct4b10 + c22 * idct4b20 + c23 * idct4b30;
  const w21 = c20 * idct4b01 + c21 * idct4b11 + c22 * idct4b21 + c23 * idct4b31;
  const w22 = c20 * idct4b02 + c21 * idct4b12 + c22 * idct4b22 + c23 * idct4b32;
  const w23 = c20 * idct4b03 + c21 * idct4b13 + c22 * idct4b23 + c23 * idct4b33;
  const w30 = c30 * idct4b00 + c31 * idct4b10 + c32 * idct4b20 + c33 * idct4b30;
  const w31 = c30 * idct4b01 + c31 * idct4b11 + c32 * idct4b21 + c33 * idct4b31;
  const w32 = c30 * idct4b02 + c31 * idct4b12 + c32 * idct4b22 + c33 * idct4b32;
  const w33 = c30 * idct4b03 + c31 * idct4b13 + c32 * idct4b23 + c33 * idct4b33;
  const s00 = Math.round(w00 * idct4b00 + w10 * idct4b10 + w20 * idct4b20 + w30 * idct4b30 + 128);
  const s01 = Math.round(w01 * idct4b00 + w11 * idct4b10 + w21 * idct4b20 + w31 * idct4b30 + 128);
  const s02 = Math.round(w02 * idct4b00 + w12 * idct4b10 + w22 * idct4b20 + w32 * idct4b30 + 128);
  const s03 = Math.round(w03 * idct4b00 + w13 * idct4b10 + w23 * idct4b20 + w33 * idct4b30 + 128);
  const s10 = Math.round(w00 * idct4b01 + w10 * idct4b11 + w20 * idct4b21 + w30 * idct4b31 + 128);
  const s11 = Math.round(w01 * idct4b01 + w11 * idct4b11 + w21 * idct4b21 + w31 * idct4b31 + 128);
  const s12 = Math.round(w02 * idct4b01 + w12 * idct4b11 + w22 * idct4b21 + w32 * idct4b31 + 128);
  const s13 = Math.round(w03 * idct4b01 + w13 * idct4b11 + w23 * idct4b21 + w33 * idct4b31 + 128);
  const s20 = Math.round(w00 * idct4b02 + w10 * idct4b12 + w20 * idct4b22 + w30 * idct4b32 + 128);
  const s21 = Math.round(w01 * idct4b02 + w11 * idct4b12 + w21 * idct4b22 + w31 * idct4b32 + 128);
  const s22 = Math.round(w02 * idct4b02 + w12 * idct4b12 + w22 * idct4b22 + w32 * idct4b32 + 128);
  const s23 = Math.round(w03 * idct4b02 + w13 * idct4b12 + w23 * idct4b22 + w33 * idct4b32 + 128);
  const s30 = Math.round(w00 * idct4b03 + w10 * idct4b13 + w20 * idct4b23 + w30 * idct4b33 + 128);
  const s31 = Math.round(w01 * idct4b03 + w11 * idct4b13 + w21 * idct4b23 + w31 * idct4b33 + 128);
  const s32 = Math.round(w02 * idct4b03 + w12 * idct4b13 + w22 * idct4b23 + w32 * idct4b33 + 128);
  const s33 = Math.round(w03 * idct4b03 + w13 * idct4b13 + w23 * idct4b23 + w33 * idct4b33 + 128);
  const row0 = blockY * 4 * outputStride + blockX * 4;
  const row1 = row0 + outputStride;
  const row2 = row1 + outputStride;
  const row3 = row2 + outputStride;
  output[row0] = s00 < 0 ? 0 : s00 > 255 ? 255 : s00;
  output[row0 + 1] = s01 < 0 ? 0 : s01 > 255 ? 255 : s01;
  output[row0 + 2] = s02 < 0 ? 0 : s02 > 255 ? 255 : s02;
  output[row0 + 3] = s03 < 0 ? 0 : s03 > 255 ? 255 : s03;
  output[row1] = s10 < 0 ? 0 : s10 > 255 ? 255 : s10;
  output[row1 + 1] = s11 < 0 ? 0 : s11 > 255 ? 255 : s11;
  output[row1 + 2] = s12 < 0 ? 0 : s12 > 255 ? 255 : s12;
  output[row1 + 3] = s13 < 0 ? 0 : s13 > 255 ? 255 : s13;
  output[row2] = s20 < 0 ? 0 : s20 > 255 ? 255 : s20;
  output[row2 + 1] = s21 < 0 ? 0 : s21 > 255 ? 255 : s21;
  output[row2 + 2] = s22 < 0 ? 0 : s22 > 255 ? 255 : s22;
  output[row2 + 3] = s23 < 0 ? 0 : s23 > 255 ? 255 : s23;
  output[row3] = s30 < 0 ? 0 : s30 > 255 ? 255 : s30;
  output[row3 + 1] = s31 < 0 ? 0 : s31 > 255 ? 255 : s31;
  output[row3 + 2] = s32 < 0 ? 0 : s32 > 255 ? 255 : s32;
  output[row3 + 3] = s33 < 0 ? 0 : s33 > 255 ? 255 : s33;
};
var inverseDct2 = (coefficients2, quantization, _workspace, _activeRowIndices, _sampleWorkspace, output, outputStride, blockX, blockY, coefficientOffset2 = 0) => {
  const c00 = (coefficients2[coefficientOffset2] ?? 0) * (quantization[0] ?? 0);
  const c01 = (coefficients2[coefficientOffset2 + 1] ?? 0) * (quantization[1] ?? 0);
  const c10 = (coefficients2[coefficientOffset2 + 8] ?? 0) * (quantization[8] ?? 0);
  const c11 = (coefficients2[coefficientOffset2 + 9] ?? 0) * (quantization[9] ?? 0);
  const b00 = idctBasis2[0] ?? 0;
  const b01 = idctBasis2[1] ?? 0;
  const b10 = idctBasis2[2] ?? 0;
  const b11 = idctBasis2[3] ?? 0;
  const w0 = c00 * b00 + c01 * b10;
  const w1 = c00 * b01 + c01 * b11;
  const w2 = c10 * b00 + c11 * b10;
  const w3 = c10 * b01 + c11 * b11;
  const s00 = Math.round(w0 * b00 + w2 * b10 + 128);
  const s01 = Math.round(w1 * b00 + w3 * b10 + 128);
  const s10 = Math.round(w0 * b01 + w2 * b11 + 128);
  const s11 = Math.round(w1 * b01 + w3 * b11 + 128);
  const row0 = blockY * 2 * outputStride + blockX * 2;
  const row1 = row0 + outputStride;
  output[row0] = s00 < 0 ? 0 : s00 > 255 ? 255 : s00;
  output[row0 + 1] = s01 < 0 ? 0 : s01 > 255 ? 255 : s01;
  output[row1] = s10 < 0 ? 0 : s10 > 255 ? 255 : s10;
  output[row1 + 1] = s11 < 0 ? 0 : s11 > 255 ? 255 : s11;
};
var inverseDct1 = (coefficients2, quantization, _workspace, _activeRowIndices, _sampleWorkspace, output, outputStride, blockX, blockY, coefficientOffset2 = 0) => {
  const sample2 = Math.round(byte4(coefficients2, coefficientOffset2) * byte4(quantization, 0) / 8 + 128);
  output[blockY * outputStride + blockX] = sample2 < 0 ? 0 : sample2 > 255 ? 255 : sample2;
};
var inverseDctForScale = (scaleDenominator2) => {
  if (scaleDenominator2 === 1)
    return inverseDct;
  if (scaleDenominator2 === 2)
    return inverseDct4;
  if (scaleDenominator2 === 4)
    return inverseDct2;
  return inverseDct1;
};
var outputSizeForScale = (scaleDenominator2) => 8 / scaleDenominator2;
var componentPlanes = (jpeg, blockSize) => jpeg.components.map((component) => new Uint8Array(jpeg.mcusPerLine * component.horizontalSampling * blockSize * (component.verticalSampling + 2) * blockSize));
var copyPlaneRow = (plane, width, sourceRow, targetRow) => {
  plane.copyWithin(targetRow * width, sourceRow * width, (sourceRow + 1) * width);
};
var replicateTopHalo = (jpeg, planes, blockSize) => {
  for (let componentIndex = 0; componentIndex < jpeg.components.length; componentIndex += 1) {
    const component = jpeg.components[componentIndex];
    const plane = planes[componentIndex];
    if (!component || !plane)
      throw invalidInput("JPEG component storage is missing");
    const width = jpeg.mcusPerLine * component.horizontalSampling * blockSize;
    for (let row = 0; row < blockSize; row += 1)
      copyPlaneRow(plane, width, blockSize, row);
  }
};
var replicateBottomHalo = (jpeg, planes, blockSize) => {
  for (let componentIndex = 0; componentIndex < jpeg.components.length; componentIndex += 1) {
    const component = jpeg.components[componentIndex];
    const plane = planes[componentIndex];
    if (!component || !plane)
      throw invalidInput("JPEG component storage is missing");
    const width = jpeg.mcusPerLine * component.horizontalSampling * blockSize;
    const lastCoreRow = blockSize + component.verticalSampling * blockSize - 1;
    const bottom = blockSize + component.verticalSampling * blockSize;
    for (let row = 0; row < blockSize; row += 1) {
      copyPlaneRow(plane, width, lastCoreRow, bottom + row);
    }
  }
};
var linkPlaneHalos = (jpeg, upper, lower, blockSize) => {
  for (let componentIndex = 0; componentIndex < jpeg.components.length; componentIndex += 1) {
    const component = jpeg.components[componentIndex];
    const upperPlane = upper[componentIndex];
    const lowerPlane = lower[componentIndex];
    if (!component || !upperPlane || !lowerPlane) {
      throw invalidInput("JPEG component storage is missing");
    }
    const width = jpeg.mcusPerLine * component.horizontalSampling * blockSize;
    const upperLastCore = blockSize + component.verticalSampling * blockSize - 1;
    const upperBottom = blockSize + component.verticalSampling * blockSize;
    const lowerFirstCore = blockSize;
    for (let row = 0; row < blockSize; row += 1) {
      upperPlane.set(lowerPlane.subarray(lowerFirstCore * width, (lowerFirstCore + 1) * width), (upperBottom + row) * width);
      lowerPlane.set(upperPlane.subarray(upperLastCore * width, (upperLastCore + 1) * width), row * width);
    }
  }
};
var clamp2 = (value) => value < 0 ? 0 : value > 255 ? 255 : value;
var createRenderPlan = (jpeg, region2, blockSize) => {
  const componentX = [];
  const componentRightX = [];
  const componentXWeights = [];
  const componentWidths = new Int32Array(jpeg.components.length);
  for (let componentIndex = 0; componentIndex < jpeg.components.length; componentIndex += 1) {
    const component = jpeg.components[componentIndex];
    if (!component)
      throw invalidInput("JPEG component metadata is missing");
    componentWidths[componentIndex] = jpeg.mcusPerLine * component.horizontalSampling * blockSize;
    const indices = new Int32Array(region2.width);
    const rightIndices = new Int32Array(region2.width);
    const weights = new Uint16Array(region2.width);
    const maximumX = (componentWidths[componentIndex] ?? 1) - 1;
    for (let x = 0; x < region2.width; x += 1) {
      const coordinate = (region2.x + x + 0.5) * component.horizontalSampling / jpeg.maximumHorizontalSampling - 0.5;
      const left = Math.floor(coordinate);
      if (left < 0) {
        indices[x] = 0;
        rightIndices[x] = 0;
      } else if (left >= maximumX) {
        indices[x] = maximumX;
        rightIndices[x] = maximumX;
      } else {
        indices[x] = left;
        rightIndices[x] = left + 1;
        weights[x] = Math.round((coordinate - left) * 256);
      }
    }
    componentX.push(indices);
    componentRightX.push(rightIndices);
    componentXWeights.push(weights);
  }
  return { componentX, componentRightX, componentWidths, componentXWeights, haloRows: blockSize };
};
var renderGrayRows = (jpeg, planes, region2, rowStart, first, height, data, plan) => {
  const luminance = jpeg.components[0];
  const luminancePlane = planes[0];
  if (!luminance || !luminancePlane)
    throw invalidInput("JPEG luminance component is missing");
  const luminanceWidth = plan.componentWidths[0] ?? 0;
  const luminanceX = plan.componentX[0];
  if (!luminanceX)
    throw invalidInput("JPEG luminance render plan is missing");
  for (let row = 0; row < height; row += 1) {
    const sourceY = first + row - rowStart;
    const luminanceY = plan.haloRows + Math.floor(sourceY * luminance.verticalSampling / jpeg.maximumVerticalSampling);
    for (let x = 0; x < region2.width; x += 1) {
      const y = byte4(luminancePlane, luminanceY * luminanceWidth + (luminanceX[x] ?? 0));
      const target = (row * region2.width + x) * 3;
      data[target] = y;
      data[target + 1] = y;
      data[target + 2] = y;
    }
  }
};
var renderRgbRows = (jpeg, planes, region2, rowStart, first, height, data, plan) => {
  const firstComponent = jpeg.components[0];
  const secondComponent = jpeg.components[1];
  const thirdComponent = jpeg.components[2];
  const firstPlane = planes[0];
  const secondPlane = planes[1];
  const thirdPlane = planes[2];
  if (!firstComponent || !secondComponent || !thirdComponent || !firstPlane || !secondPlane || !thirdPlane) {
    throw invalidInput("JPEG color components are missing");
  }
  const firstWidth = plan.componentWidths[0] ?? 0;
  const secondWidth = plan.componentWidths[1] ?? 0;
  const thirdWidth = plan.componentWidths[2] ?? 0;
  const firstX = plan.componentX[0];
  const secondX = plan.componentX[1];
  const thirdX = plan.componentX[2];
  if (!firstX || !secondX || !thirdX)
    throw invalidInput("JPEG color render plan is missing");
  for (let row = 0; row < height; row += 1) {
    const sourceY = first + row - rowStart;
    const firstY = plan.haloRows + Math.floor(sourceY * firstComponent.verticalSampling / jpeg.maximumVerticalSampling);
    const secondY = plan.haloRows + Math.floor(sourceY * secondComponent.verticalSampling / jpeg.maximumVerticalSampling);
    const thirdY = plan.haloRows + Math.floor(sourceY * thirdComponent.verticalSampling / jpeg.maximumVerticalSampling);
    for (let x = 0; x < region2.width; x += 1) {
      const firstSample = byte4(firstPlane, firstY * firstWidth + (firstX[x] ?? 0));
      const secondSample = byte4(secondPlane, secondY * secondWidth + (secondX[x] ?? 0));
      const thirdSample = byte4(thirdPlane, thirdY * thirdWidth + (thirdX[x] ?? 0));
      const target = (row * region2.width + x) * 3;
      data[target] = firstSample;
      data[target + 1] = secondSample;
      data[target + 2] = thirdSample;
    }
  }
};
var renderNativeComponentRows = (jpeg, planes, region2, rowStart, first, height, data, plan, channels8) => {
  if (channels8 < 1 || channels8 > jpeg.components.length) {
    throw invalidInput("JPEG native component count is invalid");
  }
  for (let row = 0; row < height; row += 1) {
    const sourceY = first + row - rowStart;
    for (let x = 0; x < region2.width; x += 1) {
      const target = (row * region2.width + x) * channels8;
      for (let sample2 = 0; sample2 < channels8; sample2 += 1) {
        const component = jpeg.components[sample2];
        const plane = planes[sample2];
        const sampleX = plan.componentX[sample2];
        const width = plan.componentWidths[sample2] ?? 0;
        if (!component || !plane || !sampleX) {
          throw invalidInput("JPEG native component storage is missing");
        }
        const sampleY = plan.haloRows + Math.floor(sourceY * component.verticalSampling / jpeg.maximumVerticalSampling);
        data[target + sample2] = byte4(plane, sampleY * width + (sampleX[x] ?? 0));
      }
    }
  }
};
var renderYcbcrRows = (jpeg, planes, region2, rowStart, first, height, data, plan) => {
  const luminance = jpeg.components[0];
  const blueChroma = jpeg.components[1];
  const redChroma = jpeg.components[2];
  const luminancePlane = planes[0];
  const blueChromaPlane = planes[1];
  const redChromaPlane = planes[2];
  if (!luminance || !blueChroma || !redChroma || !luminancePlane || !blueChromaPlane || !redChromaPlane) {
    throw invalidInput("JPEG color components are missing");
  }
  const luminanceWidth = plan.componentWidths[0] ?? 0;
  const blueChromaWidth = plan.componentWidths[1] ?? 0;
  const redChromaWidth = plan.componentWidths[2] ?? 0;
  const luminanceX = plan.componentX[0];
  const blueChromaX = plan.componentX[1];
  const redChromaX = plan.componentX[2];
  const luminanceRightX = plan.componentRightX[0];
  const blueChromaRightX = plan.componentRightX[1];
  const redChromaRightX = plan.componentRightX[2];
  const luminanceXWeights = plan.componentXWeights[0];
  const blueChromaXWeights = plan.componentXWeights[1];
  const redChromaXWeights = plan.componentXWeights[2];
  if (!luminanceX || !blueChromaX || !redChromaX || !luminanceRightX || !blueChromaRightX || !redChromaRightX || !luminanceXWeights || !blueChromaXWeights || !redChromaXWeights) {
    throw invalidInput("JPEG color render plan is missing");
  }
  if (luminance.horizontalSampling === jpeg.maximumHorizontalSampling && luminance.verticalSampling === jpeg.maximumVerticalSampling && blueChroma.horizontalSampling === jpeg.maximumHorizontalSampling && blueChroma.verticalSampling === jpeg.maximumVerticalSampling && redChroma.horizontalSampling === jpeg.maximumHorizontalSampling && redChroma.verticalSampling === jpeg.maximumVerticalSampling) {
    for (let row = 0; row < height; row += 1) {
      const sourceY = plan.haloRows + first + row - rowStart;
      for (let x = 0; x < region2.width; x += 1) {
        const y = byte4(luminancePlane, sourceY * luminanceWidth + (luminanceX[x] ?? 0));
        const cb = byte4(blueChromaPlane, sourceY * blueChromaWidth + (blueChromaX[x] ?? 0)) - 128;
        const cr = byte4(redChromaPlane, sourceY * redChromaWidth + (redChromaX[x] ?? 0)) - 128;
        const target = (row * region2.width + x) * 3;
        data[target] = clamp2(y + 1.402 * cr);
        data[target + 1] = clamp2(y - 0.3441363 * cb - 0.71413636 * cr);
        data[target + 2] = clamp2(y + 1.772 * cb);
      }
    }
    return;
  }
  if (luminance.horizontalSampling === jpeg.maximumHorizontalSampling && luminance.verticalSampling === jpeg.maximumVerticalSampling && blueChroma.verticalSampling === jpeg.maximumVerticalSampling && redChroma.verticalSampling === jpeg.maximumVerticalSampling) {
    for (let row = 0; row < height; row += 1) {
      const sourceY = plan.haloRows + first + row - rowStart;
      const lumaRow = sourceY * luminanceWidth;
      const blueRow = sourceY * blueChromaWidth;
      const redRow = sourceY * redChromaWidth;
      for (let x = 0; x < region2.width; x += 1) {
        const y = byte4(luminancePlane, lumaRow + (luminanceX[x] ?? 0));
        const blueChromaXWeight = blueChromaXWeights[x] ?? 0;
        const redChromaXWeight = redChromaXWeights[x] ?? 0;
        const cb = (byte4(blueChromaPlane, blueRow + (blueChromaX[x] ?? 0)) * (256 - blueChromaXWeight) + byte4(blueChromaPlane, blueRow + (blueChromaRightX[x] ?? 0)) * blueChromaXWeight + 128 >> 8) - 128;
        const cr = (byte4(redChromaPlane, redRow + (redChromaX[x] ?? 0)) * (256 - redChromaXWeight) + byte4(redChromaPlane, redRow + (redChromaRightX[x] ?? 0)) * redChromaXWeight + 128 >> 8) - 128;
        const target = (row * region2.width + x) * 3;
        data[target] = clamp2(y + 1.402 * cr);
        data[target + 1] = clamp2(y - 0.3441363 * cb - 0.71413636 * cr);
        data[target + 2] = clamp2(y + 1.772 * cb);
      }
    }
    return;
  }
  if (luminance.horizontalSampling === jpeg.maximumHorizontalSampling && luminance.verticalSampling === jpeg.maximumVerticalSampling) {
    for (let row = 0; row < height; row += 1) {
      const outputY = first + row;
      const lumaRow = (plan.haloRows + outputY - rowStart) * luminanceWidth;
      const blueChromaPosition = (outputY + 0.5) * blueChroma.verticalSampling / jpeg.maximumVerticalSampling - 0.5 - rowStart * blueChroma.verticalSampling / jpeg.maximumVerticalSampling + plan.haloRows;
      const redChromaPosition = (outputY + 0.5) * redChroma.verticalSampling / jpeg.maximumVerticalSampling - 0.5 - rowStart * redChroma.verticalSampling / jpeg.maximumVerticalSampling + plan.haloRows;
      const blueChromaY = Math.floor(blueChromaPosition);
      const redChromaY = Math.floor(redChromaPosition);
      const blueChromaBottomY = blueChromaY + 1;
      const redChromaBottomY = redChromaY + 1;
      const blueChromaYWeight = Math.round((blueChromaPosition - blueChromaY) * 256);
      const redChromaYWeight = Math.round((redChromaPosition - redChromaY) * 256);
      for (let x = 0; x < region2.width; x += 1) {
        const y = byte4(luminancePlane, lumaRow + (luminanceX[x] ?? 0));
        const blueChromaXWeight = blueChromaXWeights[x] ?? 0;
        const redChromaXWeight = redChromaXWeights[x] ?? 0;
        const blueChromaTop = byte4(blueChromaPlane, blueChromaY * blueChromaWidth + (blueChromaX[x] ?? 0)) * (256 - blueChromaXWeight) + byte4(blueChromaPlane, blueChromaY * blueChromaWidth + (blueChromaRightX[x] ?? 0)) * blueChromaXWeight;
        const blueChromaBottom = byte4(blueChromaPlane, blueChromaBottomY * blueChromaWidth + (blueChromaX[x] ?? 0)) * (256 - blueChromaXWeight) + byte4(blueChromaPlane, blueChromaBottomY * blueChromaWidth + (blueChromaRightX[x] ?? 0)) * blueChromaXWeight;
        const redChromaTop = byte4(redChromaPlane, redChromaY * redChromaWidth + (redChromaX[x] ?? 0)) * (256 - redChromaXWeight) + byte4(redChromaPlane, redChromaY * redChromaWidth + (redChromaRightX[x] ?? 0)) * redChromaXWeight;
        const redChromaBottom = byte4(redChromaPlane, redChromaBottomY * redChromaWidth + (redChromaX[x] ?? 0)) * (256 - redChromaXWeight) + byte4(redChromaPlane, redChromaBottomY * redChromaWidth + (redChromaRightX[x] ?? 0)) * redChromaXWeight;
        const cb = (blueChromaTop * (256 - blueChromaYWeight) + blueChromaBottom * blueChromaYWeight + 32768 >> 16) - 128;
        const cr = (redChromaTop * (256 - redChromaYWeight) + redChromaBottom * redChromaYWeight + 32768 >> 16) - 128;
        const target = (row * region2.width + x) * 3;
        data[target] = clamp2(y + 1.402 * cr);
        data[target + 1] = clamp2(y - 0.3441363 * cb - 0.71413636 * cr);
        data[target + 2] = clamp2(y + 1.772 * cb);
      }
    }
    return;
  }
  for (let row = 0; row < height; row += 1) {
    const outputY = first + row;
    const luminancePosition = (outputY + 0.5) * luminance.verticalSampling / jpeg.maximumVerticalSampling - 0.5 - rowStart * luminance.verticalSampling / jpeg.maximumVerticalSampling + plan.haloRows;
    const blueChromaPosition = (outputY + 0.5) * blueChroma.verticalSampling / jpeg.maximumVerticalSampling - 0.5 - rowStart * blueChroma.verticalSampling / jpeg.maximumVerticalSampling + plan.haloRows;
    const redChromaPosition = (outputY + 0.5) * redChroma.verticalSampling / jpeg.maximumVerticalSampling - 0.5 - rowStart * redChroma.verticalSampling / jpeg.maximumVerticalSampling + plan.haloRows;
    const luminanceY = Math.floor(luminancePosition);
    const blueChromaY = Math.floor(blueChromaPosition);
    const redChromaY = Math.floor(redChromaPosition);
    const luminanceBottomY = luminanceY + 1;
    const blueChromaBottomY = blueChromaY + 1;
    const redChromaBottomY = redChromaY + 1;
    const luminanceYWeight = Math.round((luminancePosition - luminanceY) * 256);
    const blueChromaYWeight = Math.round((blueChromaPosition - blueChromaY) * 256);
    const redChromaYWeight = Math.round((redChromaPosition - redChromaY) * 256);
    for (let x = 0; x < region2.width; x += 1) {
      const luminanceXWeight = luminanceXWeights[x] ?? 0;
      const blueChromaXWeight = blueChromaXWeights[x] ?? 0;
      const redChromaXWeight = redChromaXWeights[x] ?? 0;
      const luminanceTop = byte4(luminancePlane, luminanceY * luminanceWidth + (luminanceX[x] ?? 0)) * (256 - luminanceXWeight) + byte4(luminancePlane, luminanceY * luminanceWidth + (luminanceRightX[x] ?? 0)) * luminanceXWeight;
      const luminanceBottom = byte4(luminancePlane, luminanceBottomY * luminanceWidth + (luminanceX[x] ?? 0)) * (256 - luminanceXWeight) + byte4(luminancePlane, luminanceBottomY * luminanceWidth + (luminanceRightX[x] ?? 0)) * luminanceXWeight;
      const blueChromaTop = byte4(blueChromaPlane, blueChromaY * blueChromaWidth + (blueChromaX[x] ?? 0)) * (256 - blueChromaXWeight) + byte4(blueChromaPlane, blueChromaY * blueChromaWidth + (blueChromaRightX[x] ?? 0)) * blueChromaXWeight;
      const blueChromaBottom = byte4(blueChromaPlane, blueChromaBottomY * blueChromaWidth + (blueChromaX[x] ?? 0)) * (256 - blueChromaXWeight) + byte4(blueChromaPlane, blueChromaBottomY * blueChromaWidth + (blueChromaRightX[x] ?? 0)) * blueChromaXWeight;
      const redChromaTop = byte4(redChromaPlane, redChromaY * redChromaWidth + (redChromaX[x] ?? 0)) * (256 - redChromaXWeight) + byte4(redChromaPlane, redChromaY * redChromaWidth + (redChromaRightX[x] ?? 0)) * redChromaXWeight;
      const redChromaBottom = byte4(redChromaPlane, redChromaBottomY * redChromaWidth + (redChromaX[x] ?? 0)) * (256 - redChromaXWeight) + byte4(redChromaPlane, redChromaBottomY * redChromaWidth + (redChromaRightX[x] ?? 0)) * redChromaXWeight;
      const y = luminanceTop * (256 - luminanceYWeight) + luminanceBottom * luminanceYWeight + 32768 >> 16;
      const cb = (blueChromaTop * (256 - blueChromaYWeight) + blueChromaBottom * blueChromaYWeight + 32768 >> 16) - 128;
      const cr = (redChromaTop * (256 - redChromaYWeight) + redChromaBottom * redChromaYWeight + 32768 >> 16) - 128;
      const target = (row * region2.width + x) * 3;
      data[target] = clamp2(y + 1.402 * cr);
      data[target + 1] = clamp2(y - 0.3441363 * cb - 0.71413636 * cr);
      data[target + 2] = clamp2(y + 1.772 * cb);
    }
  }
};
var renderFourComponentRows = (jpeg, planes, region2, rowStart, first, height, data, ycck, iccTransform, plan) => {
  const firstComponent = jpeg.components[0];
  const secondComponent = jpeg.components[1];
  const thirdComponent = jpeg.components[2];
  const blackComponent = jpeg.components[3];
  const firstPlane = planes[0];
  const secondPlane = planes[1];
  const thirdPlane = planes[2];
  const blackPlane = planes[3];
  if (!firstComponent || !secondComponent || !thirdComponent || !blackComponent || !firstPlane || !secondPlane || !thirdPlane || !blackPlane) {
    throw invalidInput("JPEG CMYK components are missing");
  }
  const firstWidth = plan.componentWidths[0] ?? 0;
  const secondWidth = plan.componentWidths[1] ?? 0;
  const thirdWidth = plan.componentWidths[2] ?? 0;
  const blackWidth = plan.componentWidths[3] ?? 0;
  const firstX = plan.componentX[0];
  const secondX = plan.componentX[1];
  const thirdX = plan.componentX[2];
  const blackX = plan.componentX[3];
  if (!firstX || !secondX || !thirdX || !blackX) {
    throw invalidInput("JPEG CMYK render plan is missing");
  }
  for (let row = 0; row < height; row += 1) {
    const sourceY = first + row - rowStart;
    const firstY = plan.haloRows + Math.floor(sourceY * firstComponent.verticalSampling / jpeg.maximumVerticalSampling);
    const secondY = plan.haloRows + Math.floor(sourceY * secondComponent.verticalSampling / jpeg.maximumVerticalSampling);
    const thirdY = plan.haloRows + Math.floor(sourceY * thirdComponent.verticalSampling / jpeg.maximumVerticalSampling);
    const blackY = plan.haloRows + Math.floor(sourceY * blackComponent.verticalSampling / jpeg.maximumVerticalSampling);
    for (let x = 0; x < region2.width; x += 1) {
      const firstSample = byte4(firstPlane, firstY * firstWidth + (firstX[x] ?? 0));
      const secondSample = byte4(secondPlane, secondY * secondWidth + (secondX[x] ?? 0));
      const thirdSample = byte4(thirdPlane, thirdY * thirdWidth + (thirdX[x] ?? 0));
      const black = byte4(blackPlane, blackY * blackWidth + (blackX[x] ?? 0));
      const target = (row * region2.width + x) * 3;
      if (ycck) {
        const cb = secondSample - 128;
        const cr = thirdSample - 128;
        const cyan = clamp2(firstSample + 1.402 * cr) | 0;
        const magenta = clamp2(firstSample - 0.3441363 * cb - 0.71413636 * cr) | 0;
        const yellow = clamp2(firstSample + 1.772 * cb) | 0;
        if (iccTransform) {
          writeCmykIcc(iccTransform, cyan, magenta, yellow, 255 - black, data, target);
        } else {
          data[target] = Math.round((255 - cyan) * black / 255);
          data[target + 1] = Math.round((255 - magenta) * black / 255);
          data[target + 2] = Math.round((255 - yellow) * black / 255);
        }
      } else if (iccTransform) {
        writeCmykIcc(iccTransform, 255 - firstSample, 255 - secondSample, 255 - thirdSample, 255 - black, data, target);
      } else {
        data[target] = Math.round(firstSample * black / 255);
        data[target + 1] = Math.round(secondSample * black / 255);
        data[target + 2] = Math.round(thirdSample * black / 255);
      }
    }
  }
};
var renderRows = (jpeg, planes, mcuRow, region2, plan, data, blockSize, nativeChannels) => {
  const rowStart = mcuRow * jpeg.maximumVerticalSampling * blockSize;
  const first = Math.max(region2.y, rowStart);
  const last = Math.min(region2.y + region2.height, rowStart + jpeg.maximumVerticalSampling * blockSize);
  if (first >= last)
    return void 0;
  const height = last - first;
  const bytesPerPixel2 = nativeChannels ?? 3;
  const stride = region2.width * bytesPerPixel2;
  if (nativeChannels !== void 0) {
    renderNativeComponentRows(jpeg, planes, region2, rowStart, first, height, data, plan, nativeChannels);
  } else if (jpeg.colorTransform === "gray") {
    renderGrayRows(jpeg, planes, region2, rowStart, first, height, data, plan);
  } else if (jpeg.colorTransform === "rgb") {
    renderRgbRows(jpeg, planes, region2, rowStart, first, height, data, plan);
    if (jpeg.iccTransform?.kind === "rgb")
      applyRgbIcc(data, jpeg.iccTransform);
  } else if (jpeg.colorTransform === "ycbcr") {
    renderYcbcrRows(jpeg, planes, region2, rowStart, first, height, data, plan);
    if (jpeg.iccTransform?.kind === "rgb")
      applyRgbIcc(data, jpeg.iccTransform);
  } else if (jpeg.colorTransform === "components") {
    throw invalidInput("JPEG native component streams require the native sample decoder");
  } else {
    renderFourComponentRows(jpeg, planes, region2, rowStart, first, height, data, jpeg.colorTransform === "ycck", jpeg.iccTransform?.kind === "cmyk" ? jpeg.iccTransform : void 0, plan);
  }
  return {
    x: 0,
    y: first - region2.y,
    width: region2.width,
    height,
    stride,
    format: "rgb8",
    data
  };
};
var decodeBaselineJpeg = async function* (jpeg, region2, scaleDenominator2 = 1, metrics, tolerantDecoding = false, nativeChannels) {
  const blockSize = outputSizeForScale(scaleDenominator2);
  const mcuWidth = jpeg.maximumHorizontalSampling * blockSize;
  const mcuHeight = jpeg.maximumVerticalSampling * blockSize;
  const firstMcuColumn = Math.floor(region2.x / mcuWidth);
  const lastMcuColumn = Math.floor((region2.x + region2.width - 1) / mcuWidth);
  const firstMcuRow = Math.floor(region2.y / mcuHeight);
  const lastMcuRow = Math.floor((region2.y + region2.height - 1) / mcuHeight);
  const reconstructFirstColumn = Math.max(0, firstMcuColumn - 1);
  const reconstructLastColumn = Math.min(jpeg.mcusPerLine - 1, lastMcuColumn + 1);
  const reconstructFirstRow = Math.max(0, firstMcuRow - 1);
  const reconstructLastRow = Math.min(jpeg.mcusPerColumn - 1, lastMcuRow + 1);
  const scaledWidth = Math.ceil(jpeg.width / scaleDenominator2);
  const scaledHeight = Math.ceil(jpeg.height / scaleDenominator2);
  const cropped = region2.x !== 0 || region2.y !== 0 || region2.width !== scaledWidth || region2.height !== scaledHeight;
  const targetMcu = reconstructFirstRow * jpeg.mcusPerLine + reconstructFirstColumn;
  const entropyIndex = cropped && jpeg.source ? await indexJpegEntropy(jpeg.source, jpeg.scanOffset, jpeg.restartInterval, jpeg.restartInterval > 0 ? Math.ceil((jpeg.mcusPerLine * jpeg.mcusPerColumn - 1) / jpeg.restartInterval) : 0, targetMcu, tolerantDecoding) : void 0;
  const restartPoint = entropyIndex?.restart;
  const initialMcu = restartPoint?.mcu ?? 0;
  let nextRestartMcu = jpeg.restartInterval > 0 ? initialMcu + jpeg.restartInterval : Number.MAX_SAFE_INTEGER;
  let restart = restartPoint ? restartPoint.marker - 208 + 1 : 0;
  const reader = jpeg.source ? new JpegEntropyReader(jpeg.source, restartPoint?.offset ?? jpeg.scanOffset, tolerantDecoding) : new EntropyReader(jpeg.data ?? (() => {
    throw invalidInput("JPEG entropy source is missing");
  })(), jpeg.scanOffset, tolerantDecoding);
  const predictors = new Int32Array(jpeg.components.length);
  const coefficients2 = new Int32Array(64);
  const workspace = new Float64Array(64);
  const activeRowIndices = new Uint8Array(8);
  const sampleWorkspace = new Float64Array(8);
  const inverseBlock = inverseDctForScale(scaleDenominator2);
  const lastNeededZigZag = lastZigZagForScale(scaleDenominator2);
  const plan = createRenderPlan(jpeg, region2, blockSize);
  let currentPlanes = componentPlanes(jpeg, blockSize);
  let pendingPlanes;
  let pendingRow = -1;
  const recycledOutput = [];
  const outputBytes = region2.width * (nativeChannels ?? 3) * jpeg.maximumVerticalSampling * blockSize;
  const totalMcus = jpeg.mcusPerLine * jpeg.mcusPerColumn;
  if (metrics) {
    metrics.totalMcus = totalMcus;
    metrics.entropyStartMcu = initialMcu;
    metrics.entropyMcusDecoded = 0;
    metrics.blocksReconstructed = 0;
  }
  let entropyEnded = false;
  for (let mcu = initialMcu; mcu < totalMcus; mcu += 1) {
    if (metrics)
      metrics.entropyMcusDecoded += 1;
    const mcuRow = Math.floor(mcu / jpeg.mcusPerLine);
    const mcuColumn = mcu % jpeg.mcusPerLine;
    const reconstruct2 = mcuRow >= reconstructFirstRow && mcuRow <= reconstructLastRow && mcuColumn >= reconstructFirstColumn && mcuColumn <= reconstructLastColumn;
    if (!entropyEnded && reader instanceof JpegEntropyReader && reader.available < 8192) {
      await reader.refill();
    }
    if (mcu === nextRestartMcu) {
      const marker = reader.restart(restart);
      if (marker === 217) {
        entropyEnded = true;
        nextRestartMcu = Number.MAX_SAFE_INTEGER;
      } else {
        restart = marker - 208 + 1;
        predictors.fill(0);
        nextRestartMcu += jpeg.restartInterval;
      }
    }
    if (!entropyEnded) {
      let unexpectedRestart;
      try {
        for (let componentIndex = 0; componentIndex < jpeg.components.length; componentIndex += 1) {
          const component = jpeg.components[componentIndex];
          const plane = currentPlanes[componentIndex];
          if (!component || !plane)
            throw invalidInput("JPEG component storage is missing");
          const planeWidth = jpeg.mcusPerLine * component.horizontalSampling * blockSize;
          for (let blockY = 0; blockY < component.verticalSampling; blockY += 1) {
            for (let blockX = 0; blockX < component.horizontalSampling; blockX += 1) {
              predictors[componentIndex] = decodeBlockLimited(reader, component, byte4(predictors, componentIndex), coefficients2, reconstruct2 ? lastNeededZigZag : 0);
              if (reconstruct2) {
                if (metrics)
                  metrics.blocksReconstructed += 1;
                inverseBlock(coefficients2, component.quantization, workspace, activeRowIndices, sampleWorkspace, plane, planeWidth, mcuColumn * component.horizontalSampling + blockX, blockY + 1);
              }
            }
          }
        }
      } catch (error) {
        if (!(error instanceof JpegUnexpectedRestart))
          throw error;
        unexpectedRestart = error;
      }
      if (unexpectedRestart) {
        if (jpeg.restartInterval === 0) {
          throw invalidInput("JPEG restart marker has no restart interval");
        }
        restart = unexpectedRestart.marker - 208 + 1;
        predictors.fill(0);
        nextRestartMcu = mcu + 1 + jpeg.restartInterval;
      }
    }
    if (mcuColumn !== jpeg.mcusPerLine - 1)
      continue;
    if (mcuRow < reconstructFirstRow)
      continue;
    if (!pendingPlanes) {
      if (mcuRow === 0)
        replicateTopHalo(jpeg, currentPlanes, blockSize);
    } else {
      linkPlaneHalos(jpeg, pendingPlanes, currentPlanes, blockSize);
      const data2 = recycledOutput.pop() ?? new Uint8Array(outputBytes);
      const output2 = renderRows(jpeg, pendingPlanes, pendingRow, region2, plan, data2, blockSize, nativeChannels);
      if (output2) {
        let released2 = false;
        yield {
          ...output2,
          release: () => {
            if (released2)
              return;
            released2 = true;
            recycledOutput.push(data2);
          }
        };
      } else {
        recycledOutput.push(data2);
      }
      if (pendingRow >= lastMcuRow)
        return;
    }
    const previous = pendingPlanes;
    pendingPlanes = currentPlanes;
    pendingRow = mcuRow;
    currentPlanes = previous ?? componentPlanes(jpeg, blockSize);
    for (const plane of currentPlanes)
      plane.fill(0);
  }
  await reader.finish();
  if (!pendingPlanes)
    return;
  replicateBottomHalo(jpeg, pendingPlanes, blockSize);
  const data = recycledOutput.pop() ?? new Uint8Array(outputBytes);
  const output = renderRows(jpeg, pendingPlanes, pendingRow, region2, plan, data, blockSize, nativeChannels);
  if (!output)
    return;
  let released = false;
  yield {
    ...output,
    release: () => {
      if (released)
        return;
      released = true;
      recycledOutput.push(data);
    }
  };
};
var coefficientOffset = (component, blockX, blockY) => (blockY * component.blocksPerLineForMcu + blockX) * 64;
var setCoefficient = (coefficients2, index, value) => {
  if (value < -32768 || value > 32767)
    throw invalidInput("Progressive JPEG coefficient exceeds 16-bit storage");
  coefficients2[index] = value;
};
var decodeProgressiveDcFirst = (reader, selected, predictors, blockOffset, successiveLow) => {
  if (!selected.dcTable)
    throw invalidInput("Progressive JPEG DC table is missing");
  const length = decodeHuffman(reader, selected.dcTable);
  if (length > 11)
    throw invalidInput("Progressive JPEG DC coefficient is invalid");
  const predictor2 = byte4(predictors, selected.componentIndex) + reader.receiveAndExtend(length);
  predictors[selected.componentIndex] = predictor2;
  setCoefficient(selected.component.coefficients, blockOffset, predictor2 * 2 ** successiveLow);
};
var decodeProgressiveDcRefinement = (reader, component, blockOffset, successiveLow) => {
  if (reader.readBit() === 0)
    return;
  const value = byte4(component.coefficients, blockOffset);
  setCoefficient(component.coefficients, blockOffset, value | 1 << successiveLow);
};
var decodeProgressiveAcFirst = (reader, selected, blockOffset, scan, state) => {
  if (!selected.acTable)
    throw invalidInput("Progressive JPEG AC table is missing");
  if (state.eobRun > 0) {
    state.eobRun -= 1;
    return;
  }
  let spectral = scan.spectralStart;
  while (spectral <= scan.spectralEnd) {
    const symbol = decodeHuffman(reader, selected.acTable);
    const zeroes = symbol >>> 4;
    const length = symbol & 15;
    if (length === 0) {
      if (zeroes === 15) {
        spectral += 16;
        continue;
      }
      state.eobRun = (1 << zeroes) + reader.readBits(zeroes) - 1;
      return;
    }
    if (length > 10)
      throw invalidInput("Progressive JPEG AC coefficient is invalid");
    spectral += zeroes;
    if (spectral > scan.spectralEnd)
      throw invalidInput("Progressive JPEG AC coefficient exceeds its spectral band");
    const target = blockOffset + byte4(zigZag2, spectral);
    setCoefficient(selected.component.coefficients, target, reader.receiveAndExtend(length) * 2 ** scan.successiveLow);
    spectral += 1;
  }
};
var refineNonzeroCoefficient = (reader, coefficients2, index, bit) => {
  const value = byte4(coefficients2, index);
  if (reader.readBit() === 0 || (Math.abs(value) & bit) !== 0)
    return;
  setCoefficient(coefficients2, index, value + (value > 0 ? bit : -bit));
};
var decodeProgressiveAcRefinement = (reader, selected, blockOffset, scan, state) => {
  if (!selected.acTable)
    throw invalidInput("Progressive JPEG AC table is missing");
  const coefficients2 = selected.component.coefficients;
  const bit = 1 << scan.successiveLow;
  let spectral = scan.spectralStart;
  if (state.eobRun > 0) {
    for (; spectral <= scan.spectralEnd; spectral += 1) {
      const target = blockOffset + byte4(zigZag2, spectral);
      if (byte4(coefficients2, target) !== 0)
        refineNonzeroCoefficient(reader, coefficients2, target, bit);
    }
    state.eobRun -= 1;
    return;
  }
  while (spectral <= scan.spectralEnd) {
    const symbol = decodeHuffman(reader, selected.acTable);
    let zeroes = symbol >>> 4;
    const length = symbol & 15;
    if (length === 0) {
      if (zeroes !== 15) {
        state.eobRun = (1 << zeroes) + reader.readBits(zeroes) - 1;
        for (; spectral <= scan.spectralEnd; spectral += 1) {
          const target = blockOffset + byte4(zigZag2, spectral);
          if (byte4(coefficients2, target) !== 0)
            refineNonzeroCoefficient(reader, coefficients2, target, bit);
        }
        return;
      }
      zeroes = 16;
      while (spectral <= scan.spectralEnd && zeroes > 0) {
        const target = blockOffset + byte4(zigZag2, spectral);
        if (byte4(coefficients2, target) !== 0) {
          refineNonzeroCoefficient(reader, coefficients2, target, bit);
        } else {
          zeroes -= 1;
        }
        spectral += 1;
      }
      continue;
    }
    if (length !== 1)
      throw invalidInput("Progressive JPEG AC refinement coefficient is invalid");
    const newCoefficient = reader.readBit() === 1 ? bit : -bit;
    while (spectral <= scan.spectralEnd) {
      const target = blockOffset + byte4(zigZag2, spectral);
      if (byte4(coefficients2, target) !== 0) {
        refineNonzeroCoefficient(reader, coefficients2, target, bit);
      } else {
        if (zeroes === 0)
          break;
        zeroes -= 1;
      }
      spectral += 1;
    }
    if (spectral > scan.spectralEnd)
      throw invalidInput("Progressive JPEG AC refinement exceeds its spectral band");
    setCoefficient(coefficients2, blockOffset + byte4(zigZag2, spectral), newCoefficient);
    spectral += 1;
  }
};
var validateProgressiveScan = (scan) => {
  const { spectralStart, spectralEnd, successiveHigh, successiveLow } = scan;
  if (spectralStart > spectralEnd || spectralEnd > 63 || successiveHigh > 13 || successiveLow > 13 || successiveHigh !== 0 && successiveHigh !== successiveLow + 1) {
    throw invalidInput("Progressive JPEG scan parameters are invalid");
  }
  if (spectralStart === 0 && spectralEnd !== 0)
    throw invalidInput("Progressive JPEG DC scan must contain only coefficient zero");
  if (spectralStart > 0 && scan.components.length !== 1)
    throw invalidInput("Progressive JPEG AC scan must contain one component");
  for (const selected of scan.components) {
    const progression = selected.component.successiveBits;
    for (let spectral = spectralStart; spectral <= spectralEnd; spectral += 1) {
      const previous = progression[spectral] ?? -1;
      if (successiveHigh === 0 && previous !== -1 || successiveHigh !== 0 && previous !== successiveHigh) {
        throw invalidInput("Progressive JPEG scan order is invalid");
      }
      progression[spectral] = successiveLow;
    }
  }
};
var progressiveFrameComponents = (frame, maximumHorizontalSampling, maximumVerticalSampling, mcusPerLine, mcusPerColumn, maximumCoefficientBytes = Number.MAX_SAFE_INTEGER) => {
  let coefficientBytes = 0n;
  for (const component of frame.components) {
    coefficientBytes += BigInt(mcusPerLine) * BigInt(component.horizontalSampling) * BigInt(mcusPerColumn) * BigInt(component.verticalSampling) * 64n * 2n;
  }
  if (coefficientBytes > BigInt(maximumCoefficientBytes)) {
    throw limitExceeded(`JPEG coefficient storage is ${coefficientBytes} bytes; limit is ${maximumCoefficientBytes}`);
  }
  return frame.components.map((component) => {
    const blocksPerLine = Math.ceil(Math.ceil(frame.width / 8) * component.horizontalSampling / maximumHorizontalSampling);
    const blocksPerColumn = Math.ceil(Math.ceil(frame.height / 8) * component.verticalSampling / maximumVerticalSampling);
    const blocksPerLineForMcu = mcusPerLine * component.horizontalSampling;
    const blocksPerColumnForMcu = mcusPerColumn * component.verticalSampling;
    const successiveBits = new Int8Array(64);
    successiveBits.fill(-1);
    return {
      ...component,
      blocksPerLine,
      blocksPerColumn,
      blocksPerLineForMcu,
      blocksPerColumnForMcu,
      coefficients: new Int16Array(blocksPerLineForMcu * blocksPerColumnForMcu * 64),
      successiveBits
    };
  });
};
var decodeProgressiveSourceScan = async (source, offset, scan, mcusPerLine, mcusPerColumn, restartInterval, tolerantDecoding = false) => {
  validateProgressiveScan(scan);
  const reader = new JpegEntropyReader(source, offset, false, tolerantDecoding);
  const predictors = new Int32Array(Math.max(...scan.components.map((selected) => selected.componentIndex)) + 1);
  const state = { eobRun: 0 };
  const single = scan.components.length === 1 ? scan.components[0] : void 0;
  const scanMcusPerLine = single ? single.component.blocksPerLine : mcusPerLine;
  const scanMcusPerColumn = single ? single.component.blocksPerColumn : mcusPerColumn;
  let mcu = 0;
  let restart = 0;
  for (let mcuY = 0; mcuY < scanMcusPerColumn; mcuY += 1) {
    for (let mcuX = 0; mcuX < scanMcusPerLine; mcuX += 1) {
      if (reader.available < 8192)
        await reader.refill();
      if (restartInterval > 0 && mcu > 0 && mcu % restartInterval === 0) {
        reader.restart(restart);
        restart += 1;
        predictors.fill(0);
        state.eobRun = 0;
      }
      try {
        for (const selected of scan.components) {
          const blocksWide = single ? 1 : selected.component.horizontalSampling;
          const blocksHigh = single ? 1 : selected.component.verticalSampling;
          for (let blockY = 0; blockY < blocksHigh; blockY += 1) {
            for (let blockX = 0; blockX < blocksWide; blockX += 1) {
              const x = single ? mcuX : mcuX * blocksWide + blockX;
              const y = single ? mcuY : mcuY * blocksHigh + blockY;
              const target = coefficientOffset(selected.component, x, y);
              if (scan.spectralStart === 0) {
                if (scan.successiveHigh === 0) {
                  decodeProgressiveDcFirst(reader, selected, predictors, target, scan.successiveLow);
                } else {
                  decodeProgressiveDcRefinement(reader, selected.component, target, scan.successiveLow);
                }
              } else if (scan.successiveHigh === 0) {
                decodeProgressiveAcFirst(reader, selected, target, scan, state);
              } else {
                decodeProgressiveAcRefinement(reader, selected, target, scan, state);
              }
            }
          }
        }
      } catch (error) {
        if (!tolerantDecoding || !(error instanceof JpegUnexpectedScanBoundary) || error.marker !== 196 && error.marker !== 218 && error.marker !== 217) {
          throw error;
        }
        return { offset: error.offset, recovered: true };
      }
      mcu += 1;
    }
  }
  if (reader.available === 0)
    await reader.refill();
  return { offset: reader.scanEnd(), recovered: false };
};
var decodeSequentialSourceScan = async (source, offset, scan, mcusPerLine, mcusPerColumn, restartInterval, quantizationTables) => {
  if (scan.spectralStart !== 0 || scan.spectralEnd !== 63 || scan.successiveHigh !== 0 || scan.successiveLow !== 0) {
    throw invalidInput("Sequential JPEG scan parameters are invalid");
  }
  const selectedComponents = scan.components.map((selected) => {
    const quantization = quantizationTables.get(selected.component.quantizationId);
    if (!quantization || !selected.dcTable || !selected.acTable) {
      throw invalidInput("Sequential JPEG scan references a missing coding table");
    }
    return {
      selected,
      decoder: {
        id: selected.component.id,
        horizontalSampling: selected.component.horizontalSampling,
        verticalSampling: selected.component.verticalSampling,
        quantization,
        dcTable: selected.dcTable,
        acTable: selected.acTable
      }
    };
  });
  const reader = new JpegEntropyReader(source, offset);
  const predictors = new Int32Array(Math.max(...scan.components.map((selected) => selected.componentIndex)) + 1);
  const coefficients2 = new Int32Array(64);
  const single = selectedComponents.length === 1 ? selectedComponents[0] : void 0;
  const scanMcusPerLine = single ? single.selected.component.blocksPerLine : mcusPerLine;
  const scanMcusPerColumn = single ? single.selected.component.blocksPerColumn : mcusPerColumn;
  let mcu = 0;
  let restart = 0;
  for (let mcuY = 0; mcuY < scanMcusPerColumn; mcuY += 1) {
    for (let mcuX = 0; mcuX < scanMcusPerLine; mcuX += 1) {
      if (reader.available < 8192)
        await reader.refill();
      if (restartInterval > 0 && mcu > 0 && mcu % restartInterval === 0) {
        reader.restart(restart);
        restart += 1;
        predictors.fill(0);
      }
      for (const entry of selectedComponents) {
        const blocksWide = single ? 1 : entry.selected.component.horizontalSampling;
        const blocksHigh = single ? 1 : entry.selected.component.verticalSampling;
        for (let blockY = 0; blockY < blocksHigh; blockY += 1) {
          for (let blockX = 0; blockX < blocksWide; blockX += 1) {
            const x = single ? mcuX : mcuX * blocksWide + blockX;
            const y = single ? mcuY : mcuY * blocksHigh + blockY;
            const predictor2 = decodeBlock(reader, entry.decoder, predictors[entry.selected.componentIndex] ?? 0, coefficients2);
            predictors[entry.selected.componentIndex] = predictor2;
            const target = coefficientOffset(entry.selected.component, x, y);
            for (let coefficient = 0; coefficient < 64; coefficient += 1) {
              setCoefficient(entry.selected.component.coefficients, target + coefficient, coefficients2[coefficient] ?? 0);
            }
          }
        }
      }
      mcu += 1;
    }
  }
  if (reader.available === 0)
    await reader.refill();
  return reader.scanEnd();
};
var parseCoefficientJpegSource = async (source, validateDimensions, applyIcc = true, maximumCoefficientBytes = Number.MAX_SAFE_INTEGER, tolerantDecoding = false) => {
  let reader = new SourceReader(source);
  const signature3 = await reader.read(2);
  if (readUint16(signature3, 0) !== 65496)
    throw invalidInput("JPEG start marker is missing");
  const quantizationTables = /* @__PURE__ */ new Map();
  const dcTables = /* @__PURE__ */ new Map();
  const acTables = /* @__PURE__ */ new Map();
  let frame;
  let progressive = false;
  let adobeTransform2;
  const iccChunks = [];
  let components;
  let maximumHorizontalSampling = 1;
  let maximumVerticalSampling = 1;
  let mcusPerLine = 0;
  let mcusPerColumn = 0;
  let restartInterval = 0;
  let scanCount = 0;
  let recoveredProgressiveScan = false;
  const sequentialSeen = /* @__PURE__ */ new Set();
  while (reader.position < source.size) {
    const marker = await nextSourceMarker(reader, tolerantDecoding && scanCount > 0);
    if (marker === 217) {
      if (!frame || !components || scanCount === 0) {
        throw invalidInput("JPEG ended before complete image data");
      }
      if (!progressive && sequentialSeen.size !== components.length) {
        throw invalidInput("Sequential JPEG is missing component scans");
      }
      const outputComponents = components.map((component) => {
        const quantization = quantizationTables.get(component.quantizationId);
        if (!quantization) {
          throw invalidInput("JPEG component references a missing quantization table");
        }
        return { ...component, quantization };
      });
      const jpegColorTransform = colorTransform(frame, adobeTransform2);
      let iccTransform;
      if (applyIcc) {
        try {
          iccTransform = createIccTransform(iccChunks, jpegColorTransform);
        } catch (error) {
          if (!recoveredProgressiveScan || !(error instanceof ImageError) || error.code !== "INVALID_INPUT" && error.code !== "TRUNCATED_INPUT") {
            throw error;
          }
        }
      }
      return {
        width: frame.width,
        height: frame.height,
        components: outputComponents,
        colorTransform: jpegColorTransform,
        ...iccTransform ? { iccTransform } : {},
        maximumHorizontalSampling,
        maximumVerticalSampling,
        mcusPerLine,
        mcusPerColumn,
        progressive
      };
    }
    const payload = await sourceSegment(reader);
    const end = payload.byteLength;
    if (marker === 219)
      parseQuantizationTables(payload, 0, end, quantizationTables);
    else if (marker === 196)
      parseHuffmanTables(payload, 0, end, dcTables, acTables);
    else if (marker === 226) {
      const chunk = parseIccChunk(payload, 0, end);
      if (chunk)
        iccChunks.push(chunk);
    } else if (marker === 238) {
      adobeTransform2 = parseAdobeTransform(payload, 0, end) ?? adobeTransform2;
    } else if (isArithmeticFrameMarker(marker)) {
      throw unsupportedOperation("Arithmetic-coded JPEG images are unsupported");
    } else if (marker === 192 || marker === 193 || marker === 194) {
      if (frame)
        throw invalidInput("JPEG contains multiple frames");
      progressive = marker === 194;
      frame = parseFrame(payload, 0, end);
      validateDimensions(frame.width, frame.height);
      for (const component of frame.components) {
        maximumHorizontalSampling = Math.max(maximumHorizontalSampling, component.horizontalSampling);
        maximumVerticalSampling = Math.max(maximumVerticalSampling, component.verticalSampling);
      }
      mcusPerLine = Math.ceil(frame.width / (8 * maximumHorizontalSampling));
      mcusPerColumn = Math.ceil(frame.height / (8 * maximumVerticalSampling));
      components = progressiveFrameComponents(frame, maximumHorizontalSampling, maximumVerticalSampling, mcusPerLine, mcusPerColumn, maximumCoefficientBytes);
    } else if (marker >= 195 && marker <= 207 && marker !== 196 && marker !== 200) {
      return void 0;
    } else if (marker === 221) {
      if (end !== 2)
        throw invalidInput("JPEG restart interval is invalid");
      restartInterval = readUint16(payload, 0);
    } else if (marker === 218) {
      if (!frame || !components)
        throw invalidInput("JPEG scan appears before its frame");
      scanCount += 1;
      if (scanCount > 1024)
        throw invalidInput("JPEG scan count exceeds 1024");
      const selectorCount = byte4(payload, 0);
      if (selectorCount < 1 || selectorCount > components.length || 1 + selectorCount * 2 + 3 !== end) {
        throw invalidInput("JPEG scan header is invalid");
      }
      const selected = [];
      const selectedIds = /* @__PURE__ */ new Set();
      for (let index = 0; index < selectorCount; index += 1) {
        const selectorOffset = 1 + index * 2;
        const selectedId = byte4(payload, selectorOffset);
        if (selectedIds.has(selectedId))
          throw invalidInput("JPEG scan repeats a component");
        if (!progressive && sequentialSeen.has(selectedId)) {
          throw invalidInput("Sequential JPEG repeats a component scan");
        }
        selectedIds.add(selectedId);
        const component = components.find((candidate) => candidate.id === selectedId);
        if (!component)
          throw invalidInput("JPEG scan references an unknown component");
        const componentIndex = components.indexOf(component);
        const tables = byte4(payload, selectorOffset + 1);
        const dcTable = dcTables.get(tables >>> 4);
        const acTable = acTables.get(tables & 15);
        selected.push({
          component,
          componentIndex,
          ...dcTable ? { dcTable } : {},
          ...acTable ? { acTable } : {}
        });
      }
      const spectralOffset = 1 + selectorCount * 2;
      const successive = byte4(payload, spectralOffset + 2);
      const scan = {
        components: selected,
        spectralStart: byte4(payload, spectralOffset),
        spectralEnd: byte4(payload, spectralOffset + 1),
        successiveHigh: successive >>> 4,
        successiveLow: successive & 15
      };
      let nextOffset;
      if (progressive) {
        const result = await decodeProgressiveSourceScan(source, reader.position, scan, mcusPerLine, mcusPerColumn, restartInterval, tolerantDecoding);
        nextOffset = result.offset;
        recoveredProgressiveScan ||= result.recovered;
      } else {
        nextOffset = await decodeSequentialSourceScan(source, reader.position, scan, mcusPerLine, mcusPerColumn, restartInterval, quantizationTables);
      }
      if (!progressive)
        for (const id of selectedIds)
          sequentialSeen.add(id);
      reader = new SourceReader(source, nextOffset);
    }
  }
  throw truncatedInput("JPEG is missing its end marker");
};
var decodeProgressiveJpeg = async function* (jpeg, region2, scaleDenominator2 = 1) {
  const workspace = new Float64Array(64);
  const activeRowIndices = new Uint8Array(8);
  const sampleWorkspace = new Float64Array(8);
  const blockSize = outputSizeForScale(scaleDenominator2);
  const inverseBlock = inverseDctForScale(scaleDenominator2);
  const plan = createRenderPlan(jpeg, region2, blockSize);
  const mcuWidth = jpeg.maximumHorizontalSampling * blockSize;
  const mcuHeight = jpeg.maximumVerticalSampling * blockSize;
  const firstMcuColumn = Math.max(0, Math.floor(region2.x / mcuWidth) - 1);
  const lastMcuColumn = Math.min(jpeg.mcusPerLine - 1, Math.floor((region2.x + region2.width - 1) / mcuWidth) + 1);
  const firstMcuRow = Math.max(0, Math.floor(region2.y / mcuHeight) - 1);
  const lastOutputMcuRow = Math.floor((region2.y + region2.height - 1) / mcuHeight);
  const lastMcuRow = Math.min(jpeg.mcusPerColumn - 1, lastOutputMcuRow + 1);
  let currentPlanes = componentPlanes(jpeg, blockSize);
  let pendingPlanes;
  let pendingRow = -1;
  const recycledOutput = [];
  const outputBytes = region2.width * 3 * jpeg.maximumVerticalSampling * blockSize;
  for (let mcuRow = firstMcuRow; mcuRow <= lastMcuRow; mcuRow += 1) {
    for (let componentIndex = 0; componentIndex < jpeg.components.length; componentIndex += 1) {
      const component = jpeg.components[componentIndex];
      const plane = currentPlanes[componentIndex];
      if (!component || !plane)
        throw invalidInput("JPEG component storage is missing");
      const planeWidth = jpeg.mcusPerLine * component.horizontalSampling * blockSize;
      for (let blockY = 0; blockY < component.verticalSampling; blockY += 1) {
        const sourceBlockY = mcuRow * component.verticalSampling + blockY;
        for (let mcuColumn = firstMcuColumn; mcuColumn <= lastMcuColumn; mcuColumn += 1) {
          for (let blockX = 0; blockX < component.horizontalSampling; blockX += 1) {
            const sourceBlockX = mcuColumn * component.horizontalSampling + blockX;
            inverseBlock(component.coefficients, component.quantization, workspace, activeRowIndices, sampleWorkspace, plane, planeWidth, sourceBlockX, blockY + 1, coefficientOffset(component, sourceBlockX, sourceBlockY));
          }
        }
      }
    }
    if (!pendingPlanes) {
      if (mcuRow === 0)
        replicateTopHalo(jpeg, currentPlanes, blockSize);
    } else {
      linkPlaneHalos(jpeg, pendingPlanes, currentPlanes, blockSize);
      const data2 = recycledOutput.pop() ?? new Uint8Array(outputBytes);
      const output2 = renderRows(jpeg, pendingPlanes, pendingRow, region2, plan, data2, blockSize);
      if (output2) {
        let released2 = false;
        yield {
          ...output2,
          release: () => {
            if (released2)
              return;
            released2 = true;
            recycledOutput.push(data2);
          }
        };
      } else {
        recycledOutput.push(data2);
      }
      if (pendingRow >= lastOutputMcuRow)
        return;
    }
    const previous = pendingPlanes;
    pendingPlanes = currentPlanes;
    pendingRow = mcuRow;
    currentPlanes = previous ?? componentPlanes(jpeg, blockSize);
    for (const plane of currentPlanes)
      plane.fill(0);
  }
  if (!pendingPlanes)
    return;
  replicateBottomHalo(jpeg, pendingPlanes, blockSize);
  const data = recycledOutput.pop() ?? new Uint8Array(outputBytes);
  const output = renderRows(jpeg, pendingPlanes, pendingRow, region2, plan, data, blockSize);
  if (!output)
    return;
  let released = false;
  yield {
    ...output,
    release: () => {
      if (released)
        return;
      released = true;
      recycledOutput.push(data);
    }
  };
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/jpeg.js
var startOfFrameMarkers = /* @__PURE__ */ new Set([
  192,
  193,
  194,
  195,
  197,
  198,
  199,
  201,
  202,
  203,
  205,
  206,
  207
]);
var standaloneMarkers = /* @__PURE__ */ new Set([
  1,
  216,
  217,
  208,
  209,
  210,
  211,
  212,
  213,
  214,
  215
]);
var isJpeg = (header) => header[0] === 255 && header[1] === 216 && header[2] === 255;
var exifOrientation = (segment) => {
  if (segment.byteLength < 14 || segment[0] !== 69 || segment[1] !== 120 || segment[2] !== 105 || segment[3] !== 102 || segment[4] !== 0 || segment[5] !== 0) {
    return void 0;
  }
  const tiff = 6;
  const littleEndian = segment[tiff] === 73 && segment[tiff + 1] === 73;
  const bigEndian = segment[tiff] === 77 && segment[tiff + 1] === 77;
  if (!littleEndian && !bigEndian)
    return void 0;
  const read162 = (offset) => {
    const first = segment[offset];
    const second = segment[offset + 1];
    if (first === void 0 || second === void 0)
      return void 0;
    return littleEndian ? first + second * 256 : first * 256 + second;
  };
  const read322 = (offset) => {
    const first = read162(offset);
    const second = read162(offset + 2);
    if (first === void 0 || second === void 0)
      return void 0;
    return littleEndian ? first + second * 65536 : first * 65536 + second;
  };
  if (read162(tiff + 2) !== 42)
    return void 0;
  const relativeIfd = read322(tiff + 4);
  if (relativeIfd === void 0)
    return void 0;
  const ifd = tiff + relativeIfd;
  const entries = read162(ifd);
  if (entries === void 0 || entries > 4096)
    return void 0;
  for (let index = 0; index < entries; index += 1) {
    const entry = ifd + 2 + index * 12;
    if (entry + 12 > segment.byteLength)
      return void 0;
    if (read162(entry) !== 274 || read162(entry + 2) !== 3 || read322(entry + 4) !== 1)
      continue;
    const orientation = read162(entry + 8);
    return orientation !== void 0 && orientation >= 1 && orientation <= 8 ? orientation : void 0;
  }
  return void 0;
};
var adobeTransform = (segment) => {
  if (segment.byteLength < 12 || segment[0] !== 65 || segment[1] !== 100 || segment[2] !== 111 || segment[3] !== 98 || segment[4] !== 101 || segment[5] !== 0) {
    return void 0;
  }
  return segment[11];
};
var jpegColorSpace = (frame, transform) => {
  const { components, componentIds } = frame;
  if (components === 1)
    return "gray";
  if (components === 4)
    return transform === 2 ? "ycck" : "cmyk";
  if (transform === 0 || componentIds[0] === 82 && componentIds[1] === 71 && componentIds[2] === 66) {
    return "rgb";
  }
  return "ycbcr";
};
var jpegChromaSubsampling = (frame) => {
  if (frame.components === 1)
    return "400";
  if (frame.components !== 3)
    return void 0;
  const yH = frame.horizontalSampling[0];
  const yV = frame.verticalSampling[0];
  const cbH = frame.horizontalSampling[1];
  const cbV = frame.verticalSampling[1];
  const crH = frame.horizontalSampling[2];
  const crV = frame.verticalSampling[2];
  if (yH === void 0 || yV === void 0 || cbH === void 0 || cbV === void 0 || cbH !== crH || cbV !== crV) {
    return void 0;
  }
  if (yH === cbH && yV === cbV)
    return "444";
  if (yH === cbH && yV === cbV * 2)
    return "440";
  if (yH === cbH * 2 && yV === cbV)
    return "422";
  if (yH === cbH * 2 && yV === cbV * 2)
    return "420";
  if (yH === cbH * 4 && yV === cbV)
    return "411";
  return void 0;
};
var mpfImageCount = (segment) => {
  if (segment.byteLength < 18 || segment[0] !== 77 || segment[1] !== 80 || segment[2] !== 70 || segment[3] !== 0) {
    return void 0;
  }
  const tiff = 4;
  const littleEndian = segment[tiff] === 73 && segment[tiff + 1] === 73;
  const bigEndian = segment[tiff] === 77 && segment[tiff + 1] === 77;
  if (!littleEndian && !bigEndian)
    return void 0;
  const view = new DataView(segment.buffer, segment.byteOffset, segment.byteLength);
  const read162 = (offset) => offset >= 0 && offset + 2 <= segment.byteLength ? view.getUint16(offset, littleEndian) : void 0;
  const read322 = (offset) => offset >= 0 && offset + 4 <= segment.byteLength ? view.getUint32(offset, littleEndian) : void 0;
  if (read162(tiff + 2) !== 42)
    return void 0;
  const relativeIfd = read322(tiff + 4);
  if (relativeIfd === void 0)
    return void 0;
  const ifd = tiff + relativeIfd;
  const entries = read162(ifd);
  if (entries === void 0 || entries > 4096 || ifd + 2 + entries * 12 > segment.byteLength) {
    return void 0;
  }
  for (let index = 0; index < entries; index += 1) {
    const entry = ifd + 2 + index * 12;
    if (read162(entry) !== 45057 || read162(entry + 2) !== 4 || read322(entry + 4) !== 1) {
      continue;
    }
    const count = read322(entry + 8);
    return count !== void 0 && count >= 1 && count <= 1e3 ? count : void 0;
  }
  return void 0;
};
var region = (width, height, request = {}) => {
  const x = request.x ?? 0;
  const y = request.y ?? 0;
  const outputWidth = request.width ?? width - x;
  const outputHeight = request.height ?? height - y;
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || !Number.isSafeInteger(outputWidth) || !Number.isSafeInteger(outputHeight) || x < 0 || y < 0 || outputWidth < 1 || outputHeight < 1) {
    throw invalidInput("JPEG decode region is invalid");
  }
  if (x + outputWidth > width || y + outputHeight > height) {
    throw invalidInput(`Decode region ${x},${y} ${outputWidth}x${outputHeight} exceeds ${width}x${height}`);
  }
  return { x, y, width: outputWidth, height: outputHeight };
};
var scaleDenominator = (request) => {
  const scale = request.scaleDenominator ?? 1;
  if (scale !== 1 && scale !== 2 && scale !== 4 && scale !== 8) {
    throw invalidInput("JPEG decode scale denominator must be 1, 2, 4, or 8");
  }
  return scale;
};
var JpegDecoder = class {
  width;
  height;
  pixelFormat = "rgb8";
  capabilities = Object.freeze({
    sequential: true,
    regionDecode: true,
    scaledDecode: true,
    progressive: false
  });
  #jpeg;
  #accelerations;
  #tolerantDecoding;
  constructor(jpeg, accelerations, tolerantDecoding) {
    this.width = jpeg.width;
    this.height = jpeg.height;
    this.#jpeg = jpeg;
    this.#accelerations = accelerations;
    this.#tolerantDecoding = tolerantDecoding;
  }
  async *decode(request = {}) {
    const scale = scaleDenominator(request);
    const output = region(Math.ceil(this.width / scale), Math.ceil(this.height / scale), request);
    for (const acceleration of this.#accelerations) {
      if (!acceleration.decode)
        continue;
      let accelerated;
      try {
        accelerated = await acceleration.decode({
          jpeg: this.#jpeg,
          region: output,
          scaleDenominator: scale,
          tolerantDecoding: this.#tolerantDecoding
        });
      } catch {
        continue;
      }
      if (!accelerated)
        continue;
      const iterator = accelerated[Symbol.asyncIterator]();
      let firstOutputRow = 0;
      while (true) {
        let result;
        try {
          result = await iterator.next();
        } catch {
          try {
            await iterator.return?.();
          } catch {
          }
          yield* resumePixelBlocks(decodeBaselineJpeg(this.#jpeg, output, scale, void 0, this.#tolerantDecoding), firstOutputRow);
          return;
        }
        if (result.done)
          return;
        const block = result.value;
        firstOutputRow = Math.max(firstOutputRow, block.y + block.height);
        yield block;
      }
    }
    yield* decodeBaselineJpeg(this.#jpeg, output, scale, void 0, this.#tolerantDecoding);
  }
};
var ProgressiveJpegDecoder = class {
  width;
  height;
  pixelFormat = "rgb8";
  capabilities;
  #jpeg;
  constructor(jpeg) {
    this.width = jpeg.width;
    this.height = jpeg.height;
    this.#jpeg = jpeg;
    this.capabilities = Object.freeze({
      sequential: true,
      regionDecode: false,
      scaledDecode: true,
      progressive: jpeg.progressive
    });
  }
  async *decode(request = {}) {
    const scale = scaleDenominator(request);
    const output = region(Math.ceil(this.width / scale), Math.ceil(this.height / scale), request);
    yield* decodeProgressiveJpeg(this.#jpeg, output, scale);
  }
};
var decodeJpeg = async (source, limits2, options2 = {}, accelerations = []) => {
  const applyIcc = options2.preserveIcc !== true;
  const baseline = await parseBaselineJpegSource(source, applyIcc);
  if (baseline) {
    validateImageDimensions(baseline.width, baseline.height, 1, limits2);
    return new JpegDecoder(baseline, accelerations, options2.tolerantDecoding === true);
  }
  const progressive = await parseCoefficientJpegSource(source, (width, height) => {
    validateImageDimensions(width, height, 1, limits2);
  }, applyIcc, limits2.maxDecodedBytes, options2.tolerantDecoding === true);
  if (!progressive)
    throw invalidInput("JPEG coding process is unsupported");
  return new ProgressiveJpegDecoder(progressive);
};
var jpegPreservedMetadata = async (source) => {
  const data = await readExactly(source, 0, source.size);
  let exif;
  const iccChunks = [];
  let offset = 2;
  while (offset < data.byteLength) {
    while (data[offset] === 255)
      offset += 1;
    const marker = data[offset];
    if (marker === void 0)
      throw truncatedInput("JPEG marker is truncated");
    offset += 1;
    if (marker === 217 || marker === 218)
      break;
    if (marker === 0 || standaloneMarkers.has(marker))
      continue;
    if (offset + 2 > data.byteLength)
      throw truncatedInput("JPEG segment length is truncated");
    const length = uint16BigEndian(data, offset);
    if (length < 2)
      throw invalidInput("JPEG segment length is invalid");
    const start = offset + 2;
    const end = offset + length;
    if (end > data.byteLength)
      throw truncatedInput("JPEG segment is truncated");
    if (marker === 225 && exif === void 0 && end - start >= 6 && data[start] === 69 && data[start + 1] === 120 && data[start + 2] === 105 && data[start + 3] === 102 && data[start + 4] === 0 && data[start + 5] === 0) {
      exif = Uint8Array.from(data.subarray(start + 6, end));
    } else if (marker === 226 && end - start >= 14 && data[start] === 73 && data[start + 1] === 67 && data[start + 2] === 67 && data[start + 3] === 95 && data[start + 4] === 80 && data[start + 5] === 82 && data[start + 6] === 79 && data[start + 7] === 70 && data[start + 8] === 73 && data[start + 9] === 76 && data[start + 10] === 69 && data[start + 11] === 0) {
      const sequence = data[start + 12] ?? 0;
      const count = data[start + 13] ?? 0;
      if (sequence < 1 || count < 1 || sequence > count)
        throw invalidInput("JPEG ICC chunk numbering is invalid");
      iccChunks.push({ sequence, count, data: Uint8Array.from(data.subarray(start + 14, end)) });
    }
    offset = end;
  }
  let icc;
  if (iccChunks.length > 0) {
    const count = iccChunks[0]?.count ?? 0;
    if (count !== iccChunks.length || iccChunks.some((chunk) => chunk.count !== count))
      throw invalidInput("JPEG ICC profile chunks are incomplete");
    const ordered = new Array(count);
    let size = 0;
    for (const chunk of iccChunks) {
      if (ordered[chunk.sequence - 1])
        throw invalidInput("JPEG ICC profile repeats a chunk");
      ordered[chunk.sequence - 1] = chunk.data;
      size += chunk.data.byteLength;
      if (size > 16 * 1024 * 1024)
        throw invalidInput("JPEG ICC profile exceeds 16 MiB");
    }
    icc = new Uint8Array(size);
    let position = 0;
    for (const chunk of ordered) {
      if (!chunk)
        throw invalidInput("JPEG ICC profile chunks are incomplete");
      icc.set(chunk, position);
      position += chunk.byteLength;
    }
  }
  return {
    ...exif ? { exif } : {},
    ...icc ? { icc } : {}
  };
};
var jpegCodec = {
  format: "jpeg",
  mimeTypes: ["image/jpeg"],
  minimumBytes: 3,
  detect: isJpeg,
  async metadata(source, limits2) {
    const reader = new SourceReader(source, 2);
    let width;
    let height;
    let bitDepth;
    let frameMetadata;
    let orientation;
    let transform;
    let frames;
    for (let segments = 0; reader.position < source.size && segments < 1e4; segments += 1) {
      let prefix = await reader.readByte();
      while (prefix !== 255 && reader.position < source.size)
        prefix = await reader.readByte();
      if (prefix !== 255)
        break;
      let marker = await reader.readByte();
      while (marker === 255)
        marker = await reader.readByte();
      if (marker === 0 || standaloneMarkers.has(marker))
        continue;
      const length = uint16BigEndian(await reader.read(2), 0);
      if (length < 2)
        throw invalidInput(`JPEG marker 0x${marker.toString(16)} has an invalid length`);
      const payloadLength = length - 2;
      if (marker === 218) {
        reader.skip(payloadLength);
        break;
      }
      if (marker === 225 && orientation === void 0) {
        orientation = exifOrientation(await reader.read(payloadLength));
        continue;
      }
      if (marker === 226 && frames === void 0) {
        frames = mpfImageCount(await reader.read(payloadLength));
        continue;
      }
      if (marker === 238 && transform === void 0) {
        transform = adobeTransform(await reader.read(payloadLength));
        continue;
      }
      if (startOfFrameMarkers.has(marker)) {
        const frame = await reader.read(payloadLength);
        if (frame.byteLength < 6)
          throw invalidInput("JPEG start-of-frame marker is truncated");
        bitDepth = frame[0];
        height = uint16BigEndian(frame, 1);
        width = uint16BigEndian(frame, 3);
        const components = frame[5] ?? 0;
        if (components < 1 || frame.byteLength < 6 + components * 3) {
          throw invalidInput("JPEG start-of-frame components are truncated");
        }
        const componentIds = new Uint8Array(components);
        const horizontalSampling = new Uint8Array(components);
        const verticalSampling = new Uint8Array(components);
        for (let index = 0; index < components; index += 1) {
          const offset = 6 + index * 3;
          componentIds[index] = frame[offset] ?? 0;
          const sampling = frame[offset + 1] ?? 0;
          horizontalSampling[index] = sampling >>> 4;
          verticalSampling[index] = sampling & 15;
        }
        frameMetadata = {
          components,
          componentIds,
          horizontalSampling,
          verticalSampling
        };
        continue;
      }
      reader.skip(payloadLength);
    }
    if (width === void 0 || height === void 0 || bitDepth === void 0 || frameMetadata === void 0) {
      throw invalidInput("JPEG dimensions were not found before image data");
    }
    validateImageDimensions(width, height, 1, limits2);
    const chromaSubsampling = jpegChromaSubsampling(frameMetadata);
    return {
      width,
      height,
      format: "jpeg",
      mimeType: "image/jpeg",
      hasAlpha: false,
      ...orientation ? { orientation } : {},
      colorSpace: jpegColorSpace(frameMetadata, transform),
      bitDepth,
      ...chromaSubsampling ? { chromaSubsampling } : {},
      frames: frames ?? 1
    };
  },
  preservedMetadata: jpegPreservedMetadata,
  createDecoder: decodeJpeg,
  createEncoder: createBaselineJpegEncoder
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/crc32.js
var table = new Uint32Array(256);
for (let index = 0; index < table.length; index += 1) {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value & 1) === 1 ? 3988292384 ^ value >>> 1 : value >>> 1;
  }
  table[index] = value >>> 0;
}
var updateCrc32 = (crc, data) => {
  let value = crc;
  const length = data.byteLength;
  for (let index = 0; index < length; index += 1) {
    value = (table[(value ^ (data[index] ?? 0)) & 255] ?? 0) ^ value >>> 8;
  }
  return value >>> 0;
};
var crc32 = (...parts) => {
  let value = 4294967295;
  for (const part of parts)
    value = updateCrc32(value, part);
  return (value ^ 4294967295) >>> 0;
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/png.js
var signature2 = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
var idatType = Uint8Array.of(73, 68, 65, 84);
var scanlineBlockRows = 32;
var sourceReadSize = 65536;
var adam7Passes = Object.freeze([
  { startX: 0, startY: 0, stepX: 8, stepY: 8 },
  { startX: 4, startY: 0, stepX: 8, stepY: 8 },
  { startX: 0, startY: 4, stepX: 4, stepY: 8 },
  { startX: 2, startY: 0, stepX: 4, stepY: 4 },
  { startX: 0, startY: 2, stepX: 2, stepY: 4 },
  { startX: 1, startY: 0, stepX: 2, stepY: 2 },
  { startX: 0, startY: 1, stepX: 1, stepY: 2 }
]);
var isPng = (header) => signature2.every((byte6, index) => header[index] === byte6);
var isColorType = (value) => value === 0 || value === 2 || value === 3 || value === 4 || value === 6;
var validBitDepth = (colorType, bitDepth) => {
  if (colorType === 0)
    return bitDepth === 1 || bitDepth === 2 || bitDepth === 4 || bitDepth === 8 || bitDepth === 16;
  if (colorType === 3)
    return bitDepth === 1 || bitDepth === 2 || bitDepth === 4 || bitDepth === 8;
  return bitDepth === 8 || bitDepth === 16;
};
var colorSpace = (colorType) => {
  if (colorType === 0 || colorType === 4)
    return "gray";
  if (colorType === 3)
    return "indexed";
  return "srgb";
};
var channelsForColorType = (colorType) => {
  if (colorType === 0 || colorType === 3)
    return 1;
  if (colorType === 2)
    return 3;
  if (colorType === 4)
    return 2;
  return 4;
};
var outputFormat = (description) => {
  if (description.colorType === 0 && !description.hasAlpha)
    return "gray8";
  if ((description.colorType === 2 || description.colorType === 3) && !description.hasAlpha) {
    return "rgb8";
  }
  return "rgba8";
};
var bytesPerPixel = (format) => {
  if (format === "gray8")
    return 1;
  if (format === "rgb8")
    return 3;
  if (format === "rgba8")
    return 4;
  throw invalidInput(`PNG does not support ${format} encoder input`);
};
var checkedChunkEnd = (offset, length, size, type) => {
  const end = offset + length + 12;
  if (!Number.isSafeInteger(end) || end > size)
    throw truncatedInput(`PNG ${type} chunk is truncated`);
  return end;
};
var validChunkType = (type) => {
  if (type.byteLength !== 4)
    return false;
  for (const byte6 of type) {
    if (!(byte6 >= 65 && byte6 <= 90 || byte6 >= 97 && byte6 <= 122))
      return false;
  }
  return ((type[2] ?? 0) & 32) === 0;
};
var validateChunkCrc = async (source, type, typeBytes2, dataOffset, length) => {
  let crc = updateCrc32(4294967295, typeBytes2);
  let position = 0;
  while (position < length) {
    const data = await readExactly(source, dataOffset + position, Math.min(sourceReadSize, length - position));
    crc = updateCrc32(crc, data);
    position += data.byteLength;
  }
  const expected = uint32BigEndian2(await readExactly(source, dataOffset + length, 4), 0);
  if ((crc ^ 4294967295) >>> 0 !== expected) {
    throw invalidInput(`PNG ${type} checksum does not match its data`);
  }
};
var inflateIccProfile = async (compressed) => {
  if (compressed.byteLength === 0)
    throw invalidInput("PNG iCCP profile data is empty");
  if (compressed.byteLength > MAX_ICC_PROFILE_BYTES) {
    throw limitExceeded("PNG compressed ICC profile exceeds 16 MiB");
  }
  const chunks = [];
  let bytes = 0;
  let reader;
  try {
    const stream = new Blob([compressed.slice()]).stream().pipeThrough(new DecompressionStream("deflate"));
    reader = stream.getReader();
    while (true) {
      const result = await reader.read();
      if (result.done)
        break;
      bytes += result.value.byteLength;
      if (bytes > MAX_ICC_PROFILE_BYTES) {
        await reader.cancel();
        throw limitExceeded("PNG decompressed ICC profile exceeds 16 MiB");
      }
      chunks.push(result.value);
    }
  } catch (error) {
    if (error instanceof ImageError)
      throw error;
    throw invalidInput("PNG iCCP profile could not be decompressed");
  } finally {
    reader?.releaseLock();
  }
  const profile = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    profile.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return profile;
};
var parseIccChunk2 = (data) => {
  let separator = -1;
  for (let index = 0; index < Math.min(data.byteLength, 80); index += 1) {
    if (data[index] === 0) {
      separator = index;
      break;
    }
  }
  if (separator < 1 || separator > 79 || separator + 2 > data.byteLength) {
    throw invalidInput("PNG iCCP profile name or compression header is invalid");
  }
  let previousSpace = false;
  for (let index = 0; index < separator; index += 1) {
    const value = data[index] ?? 0;
    const space = value === 32;
    if (!(value >= 32 && value <= 126 || value >= 161) || space && (index === 0 || index === separator - 1 || previousSpace)) {
      throw invalidInput("PNG iCCP profile name is invalid");
    }
    previousSpace = space;
  }
  if (data[separator + 1] !== 0) {
    throw unsupportedOperation("PNG iCCP compression method is unsupported");
  }
  return data.slice(separator + 2);
};
var parseChromaticities = (data) => {
  if (data.byteLength !== 32)
    throw invalidInput("PNG cHRM chunk must contain 32 bytes");
  const value = (offset) => uint32BigEndian2(data, offset) / 1e5;
  const chromaticities = {
    whiteX: value(0),
    whiteY: value(4),
    redX: value(8),
    redY: value(12),
    greenX: value(16),
    greenY: value(20),
    blueX: value(24),
    blueY: value(28)
  };
  const pairs = [
    [chromaticities.whiteX, chromaticities.whiteY],
    [chromaticities.redX, chromaticities.redY],
    [chromaticities.greenX, chromaticities.greenY],
    [chromaticities.blueX, chromaticities.blueY]
  ];
  if (pairs.some(([x, y]) => y <= 0 || x + y > 1)) {
    throw invalidInput("PNG cHRM contains an invalid chromaticity");
  }
  return chromaticities;
};
var parseCicp = (data) => {
  if (data.byteLength !== 4)
    throw invalidInput("PNG cICP chunk must contain four bytes");
  const primaries = data[0] ?? 0;
  const transfer = data[1] ?? 0;
  const matrix = data[2] ?? 0;
  const fullRange = data[3] ?? 0;
  if (matrix !== 0)
    throw invalidInput("PNG cICP matrix coefficients must be zero");
  if (fullRange !== 0 && fullRange !== 1) {
    throw invalidInput("PNG cICP full-range flag must be zero or one");
  }
  return [primaries, transfer, matrix, fullRange];
};
var cicpColorTransform = (cicp, colorType) => {
  const [primaries, transfer, , fullRange] = cicp;
  if (colorType === 0 || colorType === 4) {
    throw unsupportedOperation("PNG cICP color management for grayscale pixels is not implemented");
  }
  if (fullRange !== 1) {
    throw unsupportedOperation("PNG cICP narrow-range color management is not implemented");
  }
  if (transfer === 13 && primaries === 1)
    return void 0;
  if (transfer === 13 && primaries === 12)
    return createDisplayP3Transform();
  throw unsupportedOperation(`PNG cICP primaries ${primaries} and transfer ${transfer} are not implemented`);
};
var parsePng = async (source, limits2, requireImageData) => {
  const header = await readExactly(source, 0, 33);
  if (!isPng(header) || ascii(header, 12, 4) !== "IHDR" || uint32BigEndian2(header, 8) !== 13) {
    throw invalidInput("PNG is missing a valid IHDR chunk");
  }
  if (crc32(header.subarray(12, 16), header.subarray(16, 29)) !== uint32BigEndian2(header, 29)) {
    throw invalidInput("PNG IHDR checksum does not match its data");
  }
  const width = uint32BigEndian2(header, 16);
  const height = uint32BigEndian2(header, 20);
  const bitDepth = header[24];
  const rawColorType = header[25];
  const compression = header[26];
  const filter = header[27];
  const interlace = header[28];
  if (bitDepth === void 0 || rawColorType === void 0 || !isColorType(rawColorType) || !validBitDepth(rawColorType, bitDepth)) {
    throw invalidInput("PNG has unsupported or invalid color metadata");
  }
  if (compression !== 0 || filter !== 0 || interlace !== 0 && interlace !== 1) {
    throw invalidInput("PNG uses unsupported compression, filtering, or interlace metadata");
  }
  validateImageDimensions(width, height, 1, limits2);
  let frames = 1;
  let hasAlpha = rawColorType === 4 || rawColorType === 6;
  let palette;
  let transparency;
  const idat = [];
  let offset = 33;
  let chunks = 0;
  let foundEnd = false;
  let foundPalette = false;
  let foundTransparency = false;
  let foundAnimation = false;
  let foundIcc = false;
  let foundGamma = false;
  let foundChromaticities = false;
  let foundSrgb = false;
  let foundCicp = false;
  let compressedIcc;
  let exif;
  let gamma;
  let chromaticities;
  let cicp;
  let imageDataState = "before";
  while (offset + 12 <= source.size && chunks < 1e4) {
    const chunkHeader = await readExactly(source, offset, 8);
    const length = uint32BigEndian2(chunkHeader, 0);
    const type = ascii(chunkHeader, 4, 4);
    const typeBytes2 = chunkHeader.subarray(4, 8);
    if (!validChunkType(typeBytes2))
      throw invalidInput(`PNG chunk type ${type} is invalid`);
    const end = checkedChunkEnd(offset, length, source.size, type);
    const dataOffset = offset + 8;
    if (type !== "IDAT")
      await validateChunkCrc(source, type, typeBytes2, dataOffset, length);
    if (type !== "IDAT" && imageDataState === "inside")
      imageDataState = "after";
    if (type === "iCCP") {
      if (foundIcc)
        throw invalidInput("PNG contains multiple iCCP chunks");
      if (imageDataState !== "before" || foundPalette)
        throw invalidInput("PNG iCCP must precede the palette and image data");
      compressedIcc = parseIccChunk2(await readExactly(source, dataOffset, length));
      foundIcc = true;
    } else if (type === "eXIf") {
      if (exif)
        throw invalidInput("PNG contains multiple eXIf chunks");
      if (length > 16 * 1024 * 1024)
        throw limitExceeded("PNG EXIF data exceeds 16 MiB");
      exif = Uint8Array.from(await readExactly(source, dataOffset, length));
    } else if (type === "gAMA") {
      if (foundGamma)
        throw invalidInput("PNG contains multiple gAMA chunks");
      if (imageDataState !== "before" || foundPalette)
        throw invalidInput("PNG gAMA must precede the palette and image data");
      if (length !== 4)
        throw invalidInput("PNG gAMA chunk must contain four bytes");
      const encodedGamma = uint32BigEndian2(await readExactly(source, dataOffset, length), 0);
      if (encodedGamma === 0)
        throw invalidInput("PNG gAMA value must be positive");
      gamma = encodedGamma / 1e5;
      foundGamma = true;
    } else if (type === "cHRM") {
      if (foundChromaticities)
        throw invalidInput("PNG contains multiple cHRM chunks");
      if (imageDataState !== "before" || foundPalette)
        throw invalidInput("PNG cHRM must precede the palette and image data");
      chromaticities = parseChromaticities(await readExactly(source, dataOffset, length));
      foundChromaticities = true;
    } else if (type === "sRGB") {
      if (foundSrgb)
        throw invalidInput("PNG contains multiple sRGB chunks");
      if (imageDataState !== "before" || foundPalette)
        throw invalidInput("PNG sRGB must precede the palette and image data");
      const intent = await readExactly(source, dataOffset, length);
      if (length !== 1 || (intent[0] ?? 4) > 3)
        throw invalidInput("PNG sRGB rendering intent is invalid");
      foundSrgb = true;
    } else if (type === "cICP") {
      if (foundCicp)
        throw invalidInput("PNG contains multiple cICP chunks");
      if (imageDataState !== "before" || foundPalette)
        throw invalidInput("PNG cICP must precede the palette and image data");
      cicp = parseCicp(await readExactly(source, dataOffset, length));
      foundCicp = true;
    } else if (type === "PLTE") {
      if (foundPalette)
        throw invalidInput("PNG contains multiple PLTE chunks");
      if (imageDataState !== "before")
        throw invalidInput("PNG PLTE must precede image data");
      if (foundTransparency)
        throw invalidInput("PNG PLTE must precede tRNS");
      if (rawColorType === 0 || rawColorType === 4)
        throw invalidInput("PNG grayscale images cannot contain a palette");
      if (length < 3 || length > 768 || length % 3 !== 0)
        throw invalidInput("PNG palette is invalid");
      if (rawColorType === 3 && length / 3 > 1 << bitDepth)
        throw invalidInput("PNG palette exceeds its indexed bit depth");
      palette = (await readExactly(source, dataOffset, length)).slice();
      foundPalette = true;
    } else if (type === "tRNS") {
      if (foundTransparency)
        throw invalidInput("PNG contains multiple tRNS chunks");
      if (imageDataState !== "before")
        throw invalidInput("PNG tRNS must precede image data");
      if (rawColorType === 4 || rawColorType === 6)
        throw invalidInput("PNG tRNS is invalid for an alpha color type");
      if (rawColorType === 3 && !foundPalette)
        throw invalidInput("PNG indexed transparency requires a preceding palette");
      transparency = (await readExactly(source, dataOffset, length)).slice();
      hasAlpha = true;
      foundTransparency = true;
    } else if (type === "acTL") {
      if (foundAnimation)
        throw invalidInput("PNG contains multiple acTL chunks");
      if (imageDataState !== "before")
        throw invalidInput("PNG acTL must precede image data");
      if (length !== 8)
        throw invalidInput("PNG acTL chunk is invalid");
      const animation = await readExactly(source, dataOffset, length);
      frames = uint32BigEndian2(animation, 0);
      if (frames < 1)
        throw invalidInput("PNG animation has no frames");
      validateImageDimensions(width, height, frames, limits2);
      foundAnimation = true;
    } else if (type === "IDAT") {
      if (imageDataState === "after")
        throw invalidInput("PNG IDAT chunks must be consecutive");
      if (rawColorType === 3 && !foundPalette)
        throw invalidInput("Indexed PNG image data requires a preceding palette");
      imageDataState = "inside";
      const crcBytes = await readExactly(source, dataOffset + length, 4);
      idat.push({ offset: dataOffset, length, expectedCrc: uint32BigEndian2(crcBytes, 0) });
      if (!requireImageData)
        break;
    } else if (type === "IEND") {
      if (length !== 0)
        throw invalidInput("PNG IEND chunk is invalid");
      foundEnd = true;
      break;
    } else {
      const typeByte = chunkHeader[4];
      if (typeByte !== void 0 && (typeByte & 32) === 0) {
        throw invalidInput(`PNG contains unsupported critical chunk ${type}`);
      }
    }
    offset = end;
    chunks += 1;
  }
  if (chunks >= 1e4)
    throw invalidInput("PNG contains too many chunks");
  if (requireImageData) {
    if (idat.length === 0)
      throw invalidInput("PNG is missing image data");
    if (!foundEnd)
      throw truncatedInput("PNG is missing its IEND chunk");
    if (rawColorType === 3 && palette === void 0)
      throw invalidInput("Indexed PNG is missing its palette");
    if (rawColorType === 3 && transparency !== void 0 && transparency.byteLength === 0) {
      throw invalidInput("Indexed PNG transparency is empty");
    }
    if (rawColorType === 0 && transparency !== void 0 && transparency.byteLength !== 2) {
      throw invalidInput("Grayscale PNG transparency is invalid");
    }
    if (rawColorType === 2 && transparency !== void 0 && transparency.byteLength !== 6) {
      throw invalidInput("Truecolor PNG transparency is invalid");
    }
    if (rawColorType === 3 && transparency !== void 0 && transparency.byteLength > (palette?.byteLength ?? 0) / 3) {
      throw invalidInput("Indexed PNG transparency exceeds its palette");
    }
  }
  let colorTransform2;
  let grayTransform;
  let iccProfile;
  if (compressedIcc)
    iccProfile = await inflateIccProfile(compressedIcc);
  if (cicp) {
    colorTransform2 = cicpColorTransform(cicp, rawColorType);
  } else if (iccProfile) {
    colorTransform2 = parseRgbIccTransform(iccProfile);
  } else if (!foundSrgb && gamma !== void 0) {
    if (rawColorType === 0 && !hasAlpha) {
      grayTransform = createPngGrayTransform(gamma);
    } else {
      colorTransform2 = createPngColorTransform(gamma, chromaticities);
    }
  }
  return {
    width,
    height,
    bitDepth,
    colorType: rawColorType,
    interlace,
    hasAlpha,
    frames,
    palette,
    transparency,
    idat,
    colorTransform: colorTransform2,
    grayTransform,
    iccProfile,
    exif
  };
};
var readCompressedChunks = async function* (source, chunks) {
  for (const chunk of chunks) {
    let crc = updateCrc32(4294967295, idatType);
    let position = 0;
    while (position < chunk.length) {
      const data = await readExactly(source, chunk.offset + position, Math.min(sourceReadSize, chunk.length - position));
      crc = updateCrc32(crc, data);
      position += data.byteLength;
      yield data;
    }
    if ((crc ^ 4294967295) >>> 0 !== chunk.expectedCrc) {
      throw invalidInput("PNG IDAT checksum does not match its data");
    }
  }
};
var ownedArrayBufferView = (data) => Uint8Array.from(data);
var decompressedChunks = async function* (source, chunks, maximumDecodedBytes) {
  const decompressor = new DecompressionStream("deflate");
  const writer = decompressor.writable.getWriter();
  const reader = decompressor.readable.getReader();
  let feedError;
  const feeding = (async () => {
    try {
      for await (const chunk of readCompressedChunks(source, chunks)) {
        await writer.write(ownedArrayBufferView(chunk));
      }
      await writer.close();
    } catch (error) {
      feedError = error;
      try {
        await writer.abort(error);
      } catch {
      }
    }
  })();
  let readError;
  let completed = false;
  let decodedBytes = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) {
        completed = true;
        break;
      }
      if (next.value.byteLength > maximumDecodedBytes - decodedBytes) {
        readError = limitExceeded(`PNG decompressed data exceeds maxDecodedBytes ${maximumDecodedBytes}`);
        try {
          await reader.cancel(readError);
        } catch {
        }
        break;
      }
      decodedBytes += next.value.byteLength;
      yield next.value;
    }
  } catch (error) {
    readError = error;
  } finally {
    if (!completed && readError === void 0) {
      try {
        await reader.cancel();
      } catch {
      }
    }
    reader.releaseLock();
    await feeding;
  }
  if (readError instanceof ImageError)
    throw readError;
  if (feedError instanceof ImageError)
    throw feedError;
  if (feedError !== void 0 || readError !== void 0) {
    throw invalidInput("PNG image data could not be decompressed");
  }
};
var paeth = (left, up, upperLeft) => {
  const prediction = left + up - upperLeft;
  const leftDistance = Math.abs(prediction - left);
  const upDistance = Math.abs(prediction - up);
  const upperLeftDistance = Math.abs(prediction - upperLeft);
  if (leftDistance <= upDistance && leftDistance <= upperLeftDistance)
    return left;
  return upDistance <= upperLeftDistance ? up : upperLeft;
};
var unfilter = (scanline, previous, filterBytesPerPixel) => {
  const filterType = scanline[0];
  if (filterType === void 0 || filterType > 4)
    throw invalidInput(`PNG filter ${filterType ?? -1} is invalid`);
  if (filterType === 0)
    return;
  if (filterType === 1) {
    for (let index = filterBytesPerPixel; index < previous.byteLength; index += 1) {
      scanline[index + 1] = (scanline[index + 1] ?? 0) + (scanline[index + 1 - filterBytesPerPixel] ?? 0) & 255;
    }
    return;
  }
  if (filterType === 2) {
    for (let index = 0; index < previous.byteLength; index += 1) {
      scanline[index + 1] = (scanline[index + 1] ?? 0) + (previous[index] ?? 0) & 255;
    }
    return;
  }
  for (let index = 0; index < filterBytesPerPixel; index += 1) {
    const encoded = scanline[index + 1] ?? 0;
    const up = previous[index] ?? 0;
    scanline[index + 1] = filterType === 3 ? encoded + (up >>> 1) & 255 : encoded + up & 255;
  }
  if (filterType === 3) {
    for (let index = filterBytesPerPixel; index < previous.byteLength; index += 1) {
      const left = scanline[index + 1 - filterBytesPerPixel] ?? 0;
      const up = previous[index] ?? 0;
      scanline[index + 1] = (scanline[index + 1] ?? 0) + (left + up >>> 1) & 255;
    }
    return;
  }
  for (let index = filterBytesPerPixel; index < previous.byteLength; index += 1) {
    const left = scanline[index + 1 - filterBytesPerPixel] ?? 0;
    const up = previous[index] ?? 0;
    const upperLeft = previous[index - filterBytesPerPixel] ?? 0;
    scanline[index + 1] = (scanline[index + 1] ?? 0) + paeth(left, up, upperLeft) & 255;
  }
};
var sample = (row, sampleIndex, bitDepth) => {
  if (bitDepth === 16) {
    const offset = sampleIndex * 2;
    const high = row[offset];
    const low = row[offset + 1];
    if (high === void 0 || low === void 0)
      throw truncatedInput("PNG scanline sample is truncated");
    return high * 256 + low;
  }
  if (bitDepth === 8) {
    const value = row[sampleIndex];
    if (value === void 0)
      throw truncatedInput("PNG scanline sample is truncated");
    return value;
  }
  const bitOffset = sampleIndex * bitDepth;
  const packed = row[Math.floor(bitOffset / 8)];
  if (packed === void 0)
    throw truncatedInput("PNG packed scanline sample is truncated");
  return packed >>> 8 - bitDepth - bitOffset % 8 & (1 << bitDepth) - 1;
};
var sampleToByte = (value, bitDepth) => {
  if (bitDepth === 16)
    return value >>> 8;
  if (bitDepth === 8)
    return value;
  return Math.round(value * 255 / ((1 << bitDepth) - 1));
};
var writeSample = (row, sampleIndex, bitDepth, value) => {
  if (bitDepth === 16) {
    const offset = sampleIndex * 2;
    row[offset] = value >>> 8;
    row[offset + 1] = value & 255;
    return;
  }
  if (bitDepth === 8) {
    row[sampleIndex] = value;
    return;
  }
  const bitOffset = sampleIndex * bitDepth;
  const byteOffset = Math.floor(bitOffset / 8);
  const shift = 8 - bitDepth - bitOffset % 8;
  const mask = (1 << bitDepth) - 1 << shift;
  row[byteOffset] = (row[byteOffset] ?? 0) & ~mask | value << shift;
};
var passLength = (size, start, step) => start >= size ? 0 : Math.floor((size - start + step - 1) / step);
var adam7RuntimePasses = (width, height, bitsPerPixel) => {
  const passes = [];
  for (const pass of adam7Passes) {
    const passWidth = passLength(width, pass.startX, pass.stepX);
    const passHeight = passLength(height, pass.startY, pass.stepY);
    if (passWidth === 0 || passHeight === 0)
      continue;
    passes.push({
      ...pass,
      width: passWidth,
      height: passHeight,
      rowBytes: Math.ceil(passWidth * bitsPerPixel / 8)
    });
  }
  return passes;
};
var scatterAdam7Row = (passRow, pass, description, cropX, cropWidth, output) => {
  const channels8 = channelsForColorType(description.colorType);
  const cropEnd = cropX + cropWidth;
  for (let passX = 0; passX < pass.width; passX += 1) {
    const sourceX = pass.startX + passX * pass.stepX;
    if (sourceX < cropX || sourceX >= cropEnd)
      continue;
    const outputX = sourceX - cropX;
    for (let channel3 = 0; channel3 < channels8; channel3 += 1) {
      writeSample(output, outputX * channels8 + channel3, description.bitDepth, sample(passRow, passX * channels8 + channel3, description.bitDepth));
    }
  }
};
var uint162 = (data, offset) => {
  const high = data[offset];
  const low = data[offset + 1];
  if (high === void 0 || low === void 0)
    throw invalidInput("PNG transparency data is truncated");
  return high * 256 + low;
};
var convertRow = (row, description, cropX, width, output, outputOffset) => {
  const { bitDepth, colorType, palette, transparency } = description;
  if (bitDepth === 8 && colorType === 6 && transparency === void 0) {
    output.set(row.subarray(cropX * 4, (cropX + width) * 4), outputOffset);
    return;
  }
  let target = outputOffset;
  for (let x = cropX; x < cropX + width; x += 1) {
    if (colorType === 0) {
      const gray = sample(row, x, bitDepth);
      const byte6 = sampleToByte(gray, bitDepth);
      if (transparency === void 0)
        output[target++] = byte6;
      else {
        output[target++] = byte6;
        output[target++] = byte6;
        output[target++] = byte6;
        output[target++] = gray === uint162(transparency, 0) ? 0 : 255;
      }
      continue;
    }
    if (colorType === 2) {
      const source2 = x * 3;
      const red = sample(row, source2, bitDepth);
      const green = sample(row, source2 + 1, bitDepth);
      const blue = sample(row, source2 + 2, bitDepth);
      output[target++] = sampleToByte(red, bitDepth);
      output[target++] = sampleToByte(green, bitDepth);
      output[target++] = sampleToByte(blue, bitDepth);
      if (transparency !== void 0) {
        output[target++] = red === uint162(transparency, 0) && green === uint162(transparency, 2) && blue === uint162(transparency, 4) ? 0 : 255;
      }
      continue;
    }
    if (colorType === 3) {
      const paletteIndex = sample(row, x, bitDepth);
      const paletteOffset = paletteIndex * 3;
      const red = palette?.[paletteOffset];
      const green = palette?.[paletteOffset + 1];
      const blue = palette?.[paletteOffset + 2];
      if (red === void 0 || green === void 0 || blue === void 0)
        throw invalidInput(`PNG palette index ${paletteIndex} is out of range`);
      output[target++] = red;
      output[target++] = green;
      output[target++] = blue;
      if (transparency !== void 0)
        output[target++] = transparency[paletteIndex] ?? 255;
      continue;
    }
    if (colorType === 4) {
      const source2 = x * 2;
      const gray = sampleToByte(sample(row, source2, bitDepth), bitDepth);
      output[target++] = gray;
      output[target++] = gray;
      output[target++] = gray;
      output[target++] = sampleToByte(sample(row, source2 + 1, bitDepth), bitDepth);
      continue;
    }
    const source = x * 4;
    output[target++] = sampleToByte(sample(row, source, bitDepth), bitDepth);
    output[target++] = sampleToByte(sample(row, source + 1, bitDepth), bitDepth);
    output[target++] = sampleToByte(sample(row, source + 2, bitDepth), bitDepth);
    output[target++] = sampleToByte(sample(row, source + 3, bitDepth), bitDepth);
  }
};
var cropRegion = (width, height, request = {}) => {
  const x = request.x ?? 0;
  const y = request.y ?? 0;
  const cropWidth = request.width ?? width - x;
  const cropHeight = request.height ?? height - y;
  for (const [name, value] of Object.entries({ x, y, width: cropWidth, height: cropHeight })) {
    const minimum = name === "x" || name === "y" ? 0 : 1;
    if (!Number.isSafeInteger(value) || value < minimum)
      throw invalidInput(`Decode ${name} is invalid`);
  }
  if (x + cropWidth > width || y + cropHeight > height) {
    throw invalidInput(`Decode region ${x},${y} ${cropWidth}x${cropHeight} exceeds ${width}x${height}`);
  }
  return { x, y, width: cropWidth, height: cropHeight };
};
var PngDecoder = class {
  width;
  height;
  pixelFormat;
  capabilities = Object.freeze({
    sequential: true,
    regionDecode: false,
    scaledDecode: false,
    progressive: false
  });
  #source;
  #description;
  #limits;
  #accelerations;
  constructor(source, description, limits2, accelerations) {
    this.#source = source;
    this.#description = description;
    this.#limits = limits2;
    this.#accelerations = accelerations;
    this.width = description.width;
    this.height = description.height;
    this.pixelFormat = outputFormat(description);
  }
  async *decode(request = {}) {
    const region2 = cropRegion(this.width, this.height, request);
    const sourceChannels = channelsForColorType(this.#description.colorType);
    const bitsPerPixel = sourceChannels * this.#description.bitDepth;
    if (this.#description.interlace === 0) {
      const rowBytes = Math.ceil(this.width * bitsPerPixel / 8);
      const inflatedBytes = BigInt(rowBytes + 1) * BigInt(this.height);
      if (inflatedBytes > BigInt(this.#limits.maxDecodedBytes)) {
        throw limitExceeded(`PNG scanlines require ${inflatedBytes} bytes; maxDecodedBytes is ${this.#limits.maxDecodedBytes}`);
      }
    }
    for (const acceleration of this.#accelerations) {
      if (!acceleration.decode)
        continue;
      let accelerated;
      try {
        accelerated = await acceleration.decode({
          width: this.width,
          height: this.height,
          bitDepth: this.#description.bitDepth,
          colorType: this.#description.colorType,
          interlace: this.#description.interlace,
          frames: this.#description.frames,
          transparency: this.#description.transparency !== void 0,
          pixelFormat: this.pixelFormat,
          region: region2,
          inflated: decompressedChunks(this.#source, this.#description.idat, this.#limits.maxDecodedBytes)
        });
      } catch {
        continue;
      }
      if (!accelerated)
        continue;
      const iterator = accelerated[Symbol.asyncIterator]();
      let firstOutputRow = 0;
      while (true) {
        let result;
        try {
          result = await iterator.next();
        } catch {
          try {
            await iterator.return?.();
          } catch {
          }
          yield* resumePixelBlocks(this.#decodeTypeScript(region2, bitsPerPixel), firstOutputRow);
          return;
        }
        if (result.done)
          return;
        const block = result.value;
        firstOutputRow = Math.max(firstOutputRow, block.y + block.height);
        yield block;
      }
    }
    yield* this.#decodeTypeScript(region2, bitsPerPixel);
  }
  async *#decodeTypeScript(region2, bitsPerPixel) {
    if (this.#description.interlace === 1) {
      yield* this.#decodeAdam7(region2);
      return;
    }
    const rowBytes = Math.ceil(this.width * bitsPerPixel / 8);
    const filterBytesPerPixel = Math.max(1, Math.ceil(bitsPerPixel / 8));
    const scanline = new Uint8Array(rowBytes + 1);
    const previous = new Uint8Array(rowBytes);
    const outputChannels = bytesPerPixel(this.pixelFormat);
    const outputStride = region2.width * outputChannels;
    const rowsPerBlock = Math.min(scanlineBlockRows, region2.height);
    let block = new Uint8Array(outputStride * rowsPerBlock);
    let blockHeight = 0;
    let outputY = 0;
    let filled = 0;
    let row = 0;
    for await (const chunk of decompressedChunks(this.#source, this.#description.idat, this.#limits.maxDecodedBytes)) {
      let chunkOffset = 0;
      while (chunkOffset < chunk.byteLength) {
        if (row >= this.height)
          throw invalidInput("PNG image data contains extra scanlines");
        const length = Math.min(scanline.byteLength - filled, chunk.byteLength - chunkOffset);
        scanline.set(chunk.subarray(chunkOffset, chunkOffset + length), filled);
        filled += length;
        chunkOffset += length;
        if (filled !== scanline.byteLength)
          continue;
        unfilter(scanline, previous, filterBytesPerPixel);
        if (row >= region2.y && row < region2.y + region2.height) {
          convertRow(scanline.subarray(1), this.#description, region2.x, region2.width, block, blockHeight * outputStride);
          blockHeight += 1;
          if (blockHeight === rowsPerBlock) {
            yield {
              x: 0,
              y: outputY,
              width: region2.width,
              height: blockHeight,
              stride: outputStride,
              format: this.pixelFormat,
              data: block
            };
            outputY += blockHeight;
            blockHeight = 0;
            const remainingRows = region2.height - outputY;
            if (remainingRows > 0)
              block = new Uint8Array(outputStride * Math.min(rowsPerBlock, remainingRows));
          }
        }
        previous.set(scanline.subarray(1));
        filled = 0;
        row += 1;
      }
    }
    if (filled !== 0 || row !== this.height)
      throw truncatedInput(`PNG ended after ${row} of ${this.height} scanlines`);
    if (blockHeight > 0) {
      yield {
        x: 0,
        y: outputY,
        width: region2.width,
        height: blockHeight,
        stride: outputStride,
        format: this.pixelFormat,
        data: block.subarray(0, outputStride * blockHeight)
      };
    }
  }
  async *#decodeAdam7(region2) {
    const sourceChannels = channelsForColorType(this.#description.colorType);
    const bitsPerPixel = sourceChannels * this.#description.bitDepth;
    const passes = adam7RuntimePasses(this.width, this.height, bitsPerPixel);
    let inflatedBytes = 0n;
    for (const pass2 of passes) {
      inflatedBytes += BigInt(pass2.rowBytes + 1) * BigInt(pass2.height);
    }
    if (inflatedBytes > BigInt(this.#limits.maxDecodedBytes)) {
      throw limitExceeded(`PNG Adam7 scanlines require ${inflatedBytes} bytes; maxDecodedBytes is ${this.#limits.maxDecodedBytes}`);
    }
    const evenRowBytes = Math.ceil(region2.width * bitsPerPixel / 8);
    const regionEndY = region2.y + region2.height;
    const firstEvenY = region2.y % 2 === 0 ? region2.y : region2.y + 1;
    const evenRowCount = firstEvenY < regionEndY ? Math.floor((regionEndY - 1 - firstEvenY) / 2) + 1 : 0;
    const retainedBytes = BigInt(evenRowBytes) * BigInt(evenRowCount);
    if (retainedBytes > BigInt(this.#limits.maxDecodedBytes)) {
      throw limitExceeded(`PNG Adam7 retained rows require ${retainedBytes} bytes; maxDecodedBytes is ${this.#limits.maxDecodedBytes}`);
    }
    const evenRows = new Uint8Array(Number(retainedBytes));
    const outputChannels = bytesPerPixel(this.pixelFormat);
    const outputStride = region2.width * outputChannels;
    const rowsPerBlock = Math.min(scanlineBlockRows, region2.height);
    let block = new Uint8Array(outputStride * rowsPerBlock);
    let blockHeight = 0;
    let outputY = 0;
    let nextOutputSourceY = region2.y;
    const appendRow = (row, cropX) => {
      convertRow(row, this.#description, cropX, region2.width, block, blockHeight * outputStride);
      blockHeight += 1;
      if (blockHeight !== rowsPerBlock)
        return void 0;
      const completed = {
        x: 0,
        y: outputY,
        width: region2.width,
        height: blockHeight,
        stride: outputStride,
        format: this.pixelFormat,
        data: block
      };
      outputY += blockHeight;
      blockHeight = 0;
      const remainingRows = region2.height - outputY;
      if (remainingRows > 0) {
        block = new Uint8Array(outputStride * Math.min(rowsPerBlock, remainingRows));
      }
      return completed;
    };
    const appendEvenRow = (sourceY) => {
      const rowIndex = (sourceY - firstEvenY) / 2;
      const offset = rowIndex * evenRowBytes;
      return appendRow(evenRows.subarray(offset, offset + evenRowBytes), 0);
    };
    let passIndex = 0;
    let pass = passes[passIndex];
    let passRow = 0;
    let filled = 0;
    let scanline = new Uint8Array((pass?.rowBytes ?? 0) + 1);
    let previous = new Uint8Array(pass?.rowBytes ?? 0);
    for await (const chunk of decompressedChunks(this.#source, this.#description.idat, this.#limits.maxDecodedBytes)) {
      let chunkOffset = 0;
      while (chunkOffset < chunk.byteLength) {
        if (pass === void 0)
          throw invalidInput("PNG Adam7 image data contains extra scanlines");
        const length = Math.min(scanline.byteLength - filled, chunk.byteLength - chunkOffset);
        scanline.set(chunk.subarray(chunkOffset, chunkOffset + length), filled);
        filled += length;
        chunkOffset += length;
        if (filled !== scanline.byteLength)
          continue;
        unfilter(scanline, previous, Math.max(1, Math.ceil(bitsPerPixel / 8)));
        const sourceY = pass.startY + passRow * pass.stepY;
        const isFinalPass = pass.startX === 0 && pass.startY === 1 && pass.stepX === 1 && pass.stepY === 2;
        if (!isFinalPass) {
          if (sourceY >= region2.y && sourceY < regionEndY) {
            const rowIndex = (sourceY - firstEvenY) / 2;
            const offset = rowIndex * evenRowBytes;
            scatterAdam7Row(scanline.subarray(1), pass, this.#description, region2.x, region2.width, evenRows.subarray(offset, offset + evenRowBytes));
          }
        } else if (sourceY >= region2.y && sourceY < regionEndY) {
          while (nextOutputSourceY < sourceY) {
            if (nextOutputSourceY % 2 !== 0)
              throw invalidInput("PNG Adam7 rows are not sequential");
            const completed = appendEvenRow(nextOutputSourceY);
            nextOutputSourceY += 1;
            if (completed)
              yield completed;
          }
          if (nextOutputSourceY === sourceY) {
            const completed = appendRow(scanline.subarray(1), region2.x);
            nextOutputSourceY += 1;
            if (completed)
              yield completed;
          }
        }
        previous.set(scanline.subarray(1));
        passRow += 1;
        filled = 0;
        if (passRow === pass.height) {
          passIndex += 1;
          pass = passes[passIndex];
          passRow = 0;
          scanline = new Uint8Array((pass?.rowBytes ?? 0) + 1);
          previous = new Uint8Array(pass?.rowBytes ?? 0);
        }
      }
    }
    if (filled !== 0 || pass !== void 0)
      throw truncatedInput("PNG Adam7 image data is truncated");
    while (nextOutputSourceY < regionEndY) {
      if (nextOutputSourceY % 2 !== 0)
        throw truncatedInput("PNG Adam7 image data is missing a row");
      const completed = appendEvenRow(nextOutputSourceY);
      nextOutputSourceY += 1;
      if (completed)
        yield completed;
    }
    if (blockHeight > 0) {
      yield {
        x: 0,
        y: outputY,
        width: region2.width,
        height: blockHeight,
        stride: outputStride,
        format: this.pixelFormat,
        data: block.subarray(0, outputStride * blockHeight)
      };
    }
  }
};
var isRecord2 = (value) => typeof value === "object" && value !== null;
var compressionLevel = (options2) => {
  if (!isRecord2(options2))
    throw invalidInput("PNG encoder options must be an object");
  const value = options2.compressionLevel ?? 6;
  if (!Number.isInteger(value) || typeof value !== "number" || value < 0 || value > 9) {
    throw invalidInput("PNG compressionLevel must be an integer from 0 to 9");
  }
  return value;
};
var typeBytes = (type) => {
  if (type.length !== 4)
    throw new Error("PNG chunk types contain four bytes");
  return Uint8Array.from(type, (character) => character.charCodeAt(0));
};
var uint32Bytes = (value) => {
  const output = new Uint8Array(4);
  new DataView(output.buffer).setUint32(0, value);
  return output;
};
var writeChunk = async (sink, type, data) => {
  const encodedType = typeBytes(type);
  await sink.write(uint32Bytes(data.byteLength));
  await sink.write(encodedType);
  await sink.write(data);
  await sink.write(uint32Bytes(crc32(encodedType, data)));
};
var filteredMagnitudeTable = Uint8Array.from({ length: 256 }, (_entry, value) => Math.min(value, 256 - value));
var filteredMagnitude = (value) => filteredMagnitudeTable[value] ?? 0;
var chooseAdaptiveFilter = (none, sub, up, average4, paethScore) => {
  let filter = 0;
  let score = none;
  if (sub < score) {
    filter = 1;
    score = sub;
  }
  if (up < score) {
    filter = 2;
    score = up;
  }
  if (average4 < score) {
    filter = 3;
    score = average4;
  }
  if (paethScore < score)
    return 4;
  return filter;
};
var applyFilterScanline = (source, previous, bytesPerPixel2, output, filter) => {
  output[0] = filter;
  if (filter === 0) {
    output.set(source, 1);
    return;
  }
  if (filter === 1) {
    output.set(source.subarray(0, bytesPerPixel2), 1);
    for (let index = bytesPerPixel2; index < source.byteLength; index += 1) {
      output[index + 1] = (source[index] ?? 0) - (source[index - bytesPerPixel2] ?? 0) & 255;
    }
    return;
  }
  if (filter === 2) {
    for (let index = 0; index < source.byteLength; index += 1) {
      output[index + 1] = (source[index] ?? 0) - (previous[index] ?? 0) & 255;
    }
    return;
  }
  for (let index = 0; index < bytesPerPixel2; index += 1) {
    const value = source[index] ?? 0;
    const above = previous[index] ?? 0;
    output[index + 1] = filter === 3 ? value - (above >>> 1) & 255 : value - above & 255;
  }
  if (filter === 3) {
    for (let index = bytesPerPixel2; index < source.byteLength; index += 1) {
      const left = source[index - bytesPerPixel2] ?? 0;
      const above = previous[index] ?? 0;
      output[index + 1] = (source[index] ?? 0) - (left + above >>> 1) & 255;
    }
    return;
  }
  for (let index = bytesPerPixel2; index < source.byteLength; index += 1) {
    const left = source[index - bytesPerPixel2] ?? 0;
    const above = previous[index] ?? 0;
    const upperLeft = previous[index - bytesPerPixel2] ?? 0;
    output[index + 1] = (source[index] ?? 0) - paeth(left, above, upperLeft) & 255;
  }
};
var filterScanline = (source, previous, bytesPerPixel2, output, adaptive) => {
  let filter = 0;
  if (adaptive) {
    let none = 0;
    let sub = 0;
    let up = 0;
    let average4 = 0;
    let paethScore = 0;
    const length = source.byteLength;
    for (let index = 0; index < bytesPerPixel2 && index < length; index += 1) {
      const value = source[index] ?? 0;
      const above = previous[index] ?? 0;
      const residual = value - above & 255;
      none += filteredMagnitude(value);
      sub += filteredMagnitude(value);
      up += filteredMagnitude(residual);
      average4 += filteredMagnitude(value - Math.floor(above / 2) & 255);
      paethScore += filteredMagnitude(residual);
    }
    for (let index = bytesPerPixel2; index < length; index += 1) {
      const value = source[index] ?? 0;
      const left = source[index - bytesPerPixel2] ?? 0;
      const above = previous[index] ?? 0;
      const upperLeft = previous[index - bytesPerPixel2] ?? 0;
      none += filteredMagnitude(value);
      sub += filteredMagnitude(value - left & 255);
      up += filteredMagnitude(value - above & 255);
      average4 += filteredMagnitude(value - Math.floor((left + above) / 2) & 255);
      paethScore += filteredMagnitude(value - paeth(left, above, upperLeft) & 255);
    }
    filter = chooseAdaptiveFilter(none, sub, up, average4, paethScore);
  }
  applyFilterScanline(source, previous, bytesPerPixel2, output, filter);
};
var PngEncoder = class {
  #sink;
  #deflater;
  #width;
  #height;
  #format;
  #channels;
  #adaptiveFiltering;
  #previousRow;
  #acceleratedFilter;
  #expectedY = 0;
  #finished = false;
  constructor(sink, deflater, width, height, format, adaptiveFiltering, acceleratedFilter) {
    this.#sink = sink;
    this.#deflater = deflater;
    this.#width = width;
    this.#height = height;
    this.#format = format;
    this.#channels = bytesPerPixel(format);
    this.#adaptiveFiltering = adaptiveFiltering;
    this.#previousRow = new Uint8Array(width * this.#channels);
    this.#acceleratedFilter = acceleratedFilter;
  }
  async write(block) {
    if (this.#finished)
      throw new Error("Cannot write to a finished PNG encoder");
    try {
      if (block.x !== 0 || block.y !== this.#expectedY || block.width !== this.#width || block.height < 1 || block.y + block.height > this.#height || block.format !== this.#format) {
        throw invalidInput("PNG encoder requires ordered, full-width pixel blocks");
      }
      const rowBytes = this.#width * this.#channels;
      if (block.stride < rowBytes || block.data.byteLength < block.stride * (block.height - 1) + rowBytes) {
        throw invalidInput("PNG encoder pixel block data is truncated");
      }
      for (let firstRow = 0; firstRow < block.height; firstRow += scanlineBlockRows) {
        const rows2 = Math.min(scanlineBlockRows, block.height - firstRow);
        let scanlines;
        if (this.#acceleratedFilter) {
          scanlines = this.#acceleratedFilter.filter(block.data.subarray(firstRow * block.stride), block.stride, rows2);
        } else {
          scanlines = new Uint8Array((rowBytes + 1) * rows2);
          for (let row = 0; row < rows2; row += 1) {
            const sourceOffset = (firstRow + row) * block.stride;
            const source = block.data.subarray(sourceOffset, sourceOffset + rowBytes);
            filterScanline(source, this.#previousRow, this.#channels, scanlines.subarray(row * (rowBytes + 1), (row + 1) * (rowBytes + 1)), this.#adaptiveFiltering);
            this.#previousRow.set(source);
          }
        }
        await this.#deflater.write(scanlines);
      }
      this.#expectedY += block.height;
    } catch (error) {
      if (this.#acceleratedFilter) {
        this.#finished = true;
        this.#releaseFilter();
      }
      throw error;
    }
  }
  async finish() {
    if (this.#finished)
      throw new Error("PNG encoder is already finished");
    this.#finished = true;
    try {
      if (this.#expectedY !== this.#height) {
        throw invalidInput(`PNG encoder received ${this.#expectedY} of ${this.#height} rows`);
      }
      await this.#deflater.finish();
      await writeChunk(this.#sink, "IEND", new Uint8Array());
    } finally {
      this.#releaseFilter();
    }
  }
  async abort(reason) {
    this.#finished = true;
    try {
      await this.#deflater.abort(reason);
    } finally {
      this.#releaseFilter();
    }
  }
  #releaseFilter() {
    this.#acceleratedFilter?.release();
    this.#acceleratedFilter = void 0;
  }
};
var createPngEncoder = async (sink, request, accelerations = []) => {
  if (!Number.isSafeInteger(request.width) || !Number.isSafeInteger(request.height) || request.width < 1 || request.height < 1 || request.width > 4294967295 || request.height > 4294967295) {
    throw invalidInput(`Invalid PNG output dimensions: ${request.width}x${request.height}`);
  }
  const channels8 = bytesPerPixel(request.pixelFormat);
  const level = compressionLevel(request.options);
  const runtime = request.runtime;
  if (!runtime)
    throw unsupportedOperation("PNG encoding requires a runtime compression provider");
  let acceleratedFilter;
  for (const acceleration of accelerations) {
    if (!acceleration.encode)
      continue;
    acceleratedFilter = await acceleration.encode({
      width: request.width,
      height: request.height,
      pixelFormat: request.pixelFormat,
      adaptiveFiltering: level !== 0
    });
    if (acceleratedFilter)
      break;
  }
  try {
    await sink.write(signature2);
    const header = new Uint8Array(13);
    const view = new DataView(header.buffer);
    view.setUint32(0, request.width);
    view.setUint32(4, request.height);
    header[8] = 8;
    header[9] = channels8 === 1 ? 0 : channels8 === 3 ? 2 : 6;
    await writeChunk(sink, "IHDR", header);
    const icc = request.metadata?.icc;
    if (icc) {
      const colorSpace2 = iccColorSpace(icc);
      if (colorSpace2 === "other" || request.pixelFormat === "gray8" && colorSpace2 !== "gray" || request.pixelFormat !== "gray8" && colorSpace2 !== "rgb") {
        throw invalidInput("Preserved ICC profile does not match PNG output pixels");
      }
      const name = Uint8Array.of(80, 117, 114, 101, 74, 115, 73, 109, 97, 103, 101, 0, 0);
      const compressed = await runtime.deflate(icc, { level: 6, strategy: "default" });
      const payload = new Uint8Array(name.byteLength + compressed.byteLength);
      payload.set(name);
      payload.set(compressed, name.byteLength);
      await writeChunk(sink, "iCCP", payload);
    }
    if (request.metadata?.exif)
      await writeChunk(sink, "eXIf", request.metadata.exif);
    return new PngEncoder(sink, runtime.createDeflateEncoder({
      level,
      strategy: request.pixelFormat === "rgb8" ? "rle" : "default"
    }, (chunk) => writeChunk(sink, "IDAT", chunk)), request.width, request.height, request.pixelFormat, level !== 0, acceleratedFilter);
  } catch (error) {
    acceleratedFilter?.release();
    throw error;
  }
};
var decodePng = async (source, limits2, options2 = {}, accelerations = []) => {
  const description = await parsePng(source, limits2, true);
  const decoder = new PngDecoder(source, description, limits2, accelerations);
  if (options2.preserveIcc === true && description.iccProfile)
    return decoder;
  if (description.colorTransform)
    return new ColorManagedDecoder(decoder, description.colorTransform);
  return description.grayTransform ? new GrayColorManagedDecoder(decoder, description.grayTransform) : decoder;
};
var pngCodec = {
  format: "png",
  mimeTypes: ["image/png"],
  minimumBytes: signature2.length,
  detect: isPng,
  async metadata(source, limits2) {
    const description = await parsePng(source, limits2, false);
    return {
      width: description.width,
      height: description.height,
      format: "png",
      mimeType: "image/png",
      hasAlpha: description.hasAlpha,
      colorSpace: colorSpace(description.colorType),
      bitDepth: description.bitDepth,
      frames: description.frames
    };
  },
  async preservedMetadata(source, limits2) {
    const description = await parsePng(source, limits2, true);
    return {
      ...description.exif ? { exif: Uint8Array.from(description.exif) } : {},
      ...description.iccProfile ? { icc: Uint8Array.from(description.iccProfile) } : {}
    };
  },
  createDecoder: decodePng,
  createEncoder: createPngEncoder
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/webp-lossless.js
var codeLengthOrder = Uint8Array.of(17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15);
var vp8lDistanceMap = Int8Array.of(0, 1, 1, 0, 1, 1, -1, 1, 0, 2, 2, 0, 1, 2, -1, 2, 2, 1, -2, 1, 2, 2, -2, 2, 0, 3, 3, 0, 1, 3, -1, 3, 3, 1, -3, 1, 2, 3, -2, 3, 3, 2, -3, 2, 0, 4, 4, 0, 1, 4, -1, 4, 4, 1, -4, 1, 3, 3, -3, 3, 2, 4, -2, 4, 4, 2, -4, 2, 0, 5, 3, 4, -3, 4, 4, 3, -4, 3, 5, 0, 1, 5, -1, 5, 5, 1, -5, 1, 2, 5, -2, 5, 5, 2, -5, 2, 4, 4, -4, 4, 3, 5, -3, 5, 5, 3, -5, 3, 0, 6, 6, 0, 1, 6, -1, 6, 6, 1, -6, 1, 2, 6, -2, 6, 6, 2, -6, 2, 4, 5, -4, 5, 5, 4, -5, 4, 3, 6, -3, 6, 6, 3, -6, 3, 0, 7, 7, 0, 1, 7, -1, 7, 5, 5, -5, 5, 7, 1, -7, 1, 4, 6, -4, 6, 6, 4, -6, 4, 2, 7, -2, 7, 7, 2, -7, 2, 3, 7, -3, 7, 7, 3, -7, 3, 5, 6, -5, 6, 6, 5, -6, 5, 8, 0, 4, 7, -4, 7, 7, 4, -7, 4, 8, 1, 8, 2, 6, 6, -6, 6, 8, 3, 5, 7, -5, 7, 7, 5, -7, 5, 8, 4, 6, 7, -6, 7, 7, 6, -7, 6, 8, 5, 7, 7, -7, 7, 8, 6, 8, 7);
var BitReader = class {
  #data;
  #end;
  #offset;
  #bits = 0;
  #bitCount = 0;
  constructor(data, offset, length) {
    this.#data = data;
    this.#offset = offset;
    this.#end = offset + length;
  }
  readBits(length) {
    if (length < 0 || length > 24)
      throw invalidInput("WebP bit length is invalid");
    let value = 0;
    let written = 0;
    while (written < length) {
      if (this.#bitCount === 0) {
        const next = this.#data[this.#offset];
        if (next === void 0 || this.#offset >= this.#end)
          throw truncatedInput("WebP lossless bitstream is truncated");
        this.#bits = next;
        this.#offset += 1;
        this.#bitCount = 8;
      }
      const take = Math.min(this.#bitCount, length - written);
      value |= (this.#bits & (1 << take) - 1) << written;
      this.#bits >>>= take;
      this.#bitCount -= take;
      written += take;
    }
    return value;
  }
};
var reverseBits = (value, length) => {
  let reversed = 0;
  for (let index = 0; index < length; index += 1) {
    reversed = reversed << 1 | value >>> index & 1;
  }
  return reversed;
};
var uniformGreenChannel = (data) => {
  if (data.length === 0)
    return void 0;
  const first = (data[0] ?? 0) >>> 8 & 255;
  for (let index = 1; index < data.length; index += 1) {
    if (((data[index] ?? 0) >>> 8 & 255) !== first)
      return void 0;
  }
  return first;
};
var buildHuffmanCode = (lengths) => {
  const counts = new Uint16Array(16);
  let symbolCount = 0;
  let maximumLength = 0;
  let singleSymbol;
  for (let symbol = 0; symbol < lengths.length; symbol += 1) {
    const length = lengths[symbol] ?? 0;
    if (length > 15)
      throw invalidInput("WebP Huffman code length exceeds 15 bits");
    if (length === 0)
      continue;
    counts[length] = (counts[length] ?? 0) + 1;
    maximumLength = Math.max(maximumLength, length);
    singleSymbol = symbol;
    symbolCount += 1;
  }
  if (symbolCount === 0)
    return { symbols: /* @__PURE__ */ new Map(), maximumLength: 0, singleSymbol: 0 };
  let available = 1;
  for (let length = 1; length <= 15; length += 1) {
    available = available * 2 - (counts[length] ?? 0);
    if (available < 0)
      throw invalidInput("WebP Huffman tree is oversubscribed");
  }
  if (symbolCount > 1 && available !== 0)
    throw invalidInput("WebP Huffman tree is incomplete");
  if (symbolCount === 1) {
    if (singleSymbol === void 0)
      throw invalidInput("WebP Huffman symbol is missing");
    return { symbols: /* @__PURE__ */ new Map(), maximumLength: 0, singleSymbol };
  }
  const nextCode = new Uint16Array(16);
  let code = 0;
  for (let length = 1; length <= 15; length += 1) {
    code = code + (counts[length - 1] ?? 0) << 1;
    nextCode[length] = code;
  }
  const symbols = /* @__PURE__ */ new Map();
  for (let symbol = 0; symbol < lengths.length; symbol += 1) {
    const length = lengths[symbol] ?? 0;
    if (length === 0)
      continue;
    const canonical = nextCode[length] ?? 0;
    nextCode[length] = canonical + 1;
    symbols.set(1 << length | reverseBits(canonical, length), symbol);
  }
  return { symbols, maximumLength };
};
var readHuffmanSymbol = (reader, code) => {
  if (code.singleSymbol !== void 0)
    return code.singleSymbol;
  let bits = 0;
  for (let length = 1; length <= code.maximumLength; length += 1) {
    bits |= reader.readBits(1) << length - 1;
    const symbol = code.symbols.get(1 << length | bits);
    if (symbol !== void 0)
      return symbol;
  }
  throw invalidInput("WebP Huffman symbol is invalid");
};
var readHuffmanCode = (reader, alphabetSize) => {
  const lengths = new Uint8Array(alphabetSize);
  if (reader.readBits(1) === 1) {
    const symbols = reader.readBits(1) + 1;
    const first = reader.readBits(1 + 7 * reader.readBits(1));
    if (first >= alphabetSize)
      throw invalidInput("WebP simple Huffman symbol exceeds its alphabet");
    lengths[first] = 1;
    if (symbols === 2) {
      const second = reader.readBits(8);
      if (second >= alphabetSize)
        throw invalidInput("WebP simple Huffman symbol exceeds its alphabet");
      lengths[second] = 1;
    }
    return buildHuffmanCode(lengths);
  }
  const codeLengthLengths = new Uint8Array(19);
  const count = 4 + reader.readBits(4);
  for (let index2 = 0; index2 < count; index2 += 1) {
    codeLengthLengths[codeLengthOrder[index2] ?? 0] = reader.readBits(3);
  }
  const codeLengthCode = buildHuffmanCode(codeLengthLengths);
  const useMaximum = reader.readBits(1);
  const maximumCodes = useMaximum === 0 ? alphabetSize : 2 + reader.readBits(2 + 2 * reader.readBits(3));
  if (maximumCodes > alphabetSize)
    throw invalidInput("WebP Huffman symbol count exceeds its alphabet");
  let index = 0;
  let codesRead = 0;
  let previous = 8;
  while (index < alphabetSize && codesRead < maximumCodes) {
    const symbol = readHuffmanSymbol(reader, codeLengthCode);
    codesRead += 1;
    if (symbol < 16) {
      lengths[index] = symbol;
      if (symbol !== 0)
        previous = symbol;
      index += 1;
      continue;
    }
    const repeat = symbol === 16 ? 3 + reader.readBits(2) : symbol === 17 ? 3 + reader.readBits(3) : symbol === 18 ? 11 + reader.readBits(7) : 0;
    if (repeat === 0 || index + repeat > alphabetSize)
      throw invalidInput("WebP Huffman code-length repeat is invalid");
    const value = symbol === 16 ? previous : 0;
    const end = index + repeat;
    lengths.fill(value, index, end);
    index = end;
  }
  return buildHuffmanCode(lengths);
};
var prefixValue = (reader, prefix) => {
  if (prefix < 4)
    return prefix + 1;
  const extraBits2 = prefix - 2 >>> 1;
  const offset = 2 + (prefix & 1) << extraBits2;
  return offset + reader.readBits(extraBits2) + 1;
};
var distanceValue = (code, width) => {
  if (code > 120)
    return code - 120;
  const offset = (code - 1) * 2;
  const x = vp8lDistanceMap[offset];
  const y = vp8lDistanceMap[offset + 1];
  if (x === void 0 || y === void 0)
    throw invalidInput("WebP distance code is invalid");
  return Math.max(1, x + y * width);
};
var maximumBackwardDistance = 1048576;
function* decodeImageRows(reader, width, height, spatial) {
  let cacheBits = 0;
  let cache;
  if (reader.readBits(1) === 1) {
    cacheBits = reader.readBits(4);
    if (cacheBits < 1 || cacheBits > 11)
      throw invalidInput("WebP color cache size is invalid");
    cache = new Uint32Array(1 << cacheBits);
  }
  let prefixBits = 0;
  let prefixWidth = 1;
  let metaCodes;
  let groupCount = 1;
  if (spatial && reader.readBits(1) === 1) {
    prefixBits = reader.readBits(3) + 2;
    prefixWidth = Math.ceil(width / 2 ** prefixBits);
    const prefixHeight = Math.ceil(height / 2 ** prefixBits);
    metaCodes = decodeImageData(reader, prefixWidth, prefixHeight, false);
    let maximum = 0;
    for (const pixel of metaCodes)
      maximum = Math.max(maximum, pixel >>> 8 & 65535);
    groupCount = maximum + 1;
  }
  const groups = [];
  const cacheSize = cache?.length ?? 0;
  for (let index = 0; index < groupCount; index += 1) {
    groups.push({
      green: readHuffmanCode(reader, 256 + 24 + cacheSize),
      red: readHuffmanCode(reader, 256),
      blue: readHuffmanCode(reader, 256),
      alpha: readHuffmanCode(reader, 256),
      distance: readHuffmanCode(reader, 40)
    });
  }
  const pixelCount = width * height;
  const historyLength = Math.min(pixelCount, maximumBackwardDistance);
  const history = new Uint32Array(historyLength);
  const historyMask = historyLength - 1;
  const historyPowerOfTwo = (historyLength & historyMask) === 0;
  const firstRow = new Uint32Array(width);
  const secondRow = new Uint32Array(width);
  let row = firstRow;
  let position = 0;
  let x = 0;
  let y = 0;
  const hashShift = 32 - cacheBits;
  const write = (color) => {
    history[historyPowerOfTwo ? position & historyMask : position] = color;
    row[x] = color;
    if (cache)
      cache[Math.imul(506832829, color) >>> hashShift] = color;
    position += 1;
    x += 1;
    if (x !== width)
      return void 0;
    const completed = row;
    row = completed === firstRow ? secondRow : firstRow;
    x = 0;
    y += 1;
    return completed;
  };
  while (position < pixelCount) {
    const metaIndex = (y >>> prefixBits) * prefixWidth + (x >>> prefixBits);
    const groupIndex = metaCodes ? (metaCodes[metaIndex] ?? 0) >>> 8 & 65535 : 0;
    const group = groups[groupIndex];
    if (!group)
      throw invalidInput("WebP meta prefix code is invalid");
    const symbol = readHuffmanSymbol(reader, group.green);
    if (symbol < 256) {
      const red = readHuffmanSymbol(reader, group.red);
      const blue = readHuffmanSymbol(reader, group.blue);
      const alpha = readHuffmanSymbol(reader, group.alpha);
      const color2 = (alpha << 24 | red << 16 | symbol << 8 | blue) >>> 0;
      const completed2 = write(color2);
      if (completed2)
        yield completed2;
      continue;
    }
    if (symbol < 280) {
      const length = prefixValue(reader, symbol - 256);
      const distancePrefix = readHuffmanSymbol(reader, group.distance);
      const distanceCode2 = prefixValue(reader, distancePrefix);
      const distance = distanceValue(distanceCode2, width);
      if (distance > position || position + length > pixelCount)
        throw invalidInput(`WebP backward reference exceeds decoded pixels (${position}, length ${length}, distance prefix ${distancePrefix}, code ${distanceCode2}, distance ${distance}, size ${pixelCount})`);
      let remaining = length;
      while (remaining > 0) {
        const room = width - x;
        const run = remaining < room ? remaining : room;
        if (historyPowerOfTwo) {
          for (let index = 0; index < run; index += 1) {
            const color2 = history[position - distance & historyMask] ?? 0;
            history[position & historyMask] = color2;
            row[x] = color2;
            if (cache)
              cache[Math.imul(506832829, color2) >>> hashShift] = color2;
            position += 1;
            x += 1;
          }
        } else {
          for (let index = 0; index < run; index += 1) {
            const color2 = history[position - distance] ?? 0;
            history[position] = color2;
            row[x] = color2;
            if (cache)
              cache[Math.imul(506832829, color2) >>> hashShift] = color2;
            position += 1;
            x += 1;
          }
        }
        remaining -= run;
        if (x === width) {
          const completed2 = row;
          row = completed2 === firstRow ? secondRow : firstRow;
          x = 0;
          y += 1;
          yield completed2;
        }
      }
      continue;
    }
    const cacheEntry = symbol - 280;
    if (!cache || cacheEntry >= cache.length)
      throw invalidInput("WebP color cache code is invalid");
    const color = cache[cacheEntry] ?? 0;
    const completed = write(color);
    if (completed)
      yield completed;
  }
}
var decodeImageData = (reader, width, height, spatial) => {
  const pixels = new Uint32Array(width * height);
  let offset = 0;
  for (const row of decodeImageRows(reader, width, height, spatial)) {
    pixels.set(row, offset);
    offset += row.length;
  }
  return pixels;
};
var channel = (color, shift) => color >>> shift & 255;
var pack = (alpha, red, green, blue) => ((alpha & 255) << 24 | (red & 255) << 16 | (green & 255) << 8 | blue & 255) >>> 0;
var clamp3 = (value) => value < 0 ? 0 : value > 255 ? 255 : value;
var average = (first, second) => pack(channel(first, 24) + channel(second, 24) >>> 1, channel(first, 16) + channel(second, 16) >>> 1, channel(first, 8) + channel(second, 8) >>> 1, channel(first, 0) + channel(second, 0) >>> 1);
var select = (left, top, topLeft) => {
  let leftDistance = 0;
  let topDistance = 0;
  for (let shift = 24; shift >= 0; shift -= 8) {
    const estimate = channel(left, shift) + channel(top, shift) - channel(topLeft, shift);
    leftDistance += Math.abs(estimate - channel(left, shift));
    topDistance += Math.abs(estimate - channel(top, shift));
  }
  return leftDistance < topDistance ? left : top;
};
var predictor = (mode, left, top, topLeft, topRight) => {
  if (mode === 0)
    return 4278190080;
  if (mode === 1)
    return left;
  if (mode === 2)
    return top;
  if (mode === 3)
    return topRight;
  if (mode === 4)
    return topLeft;
  if (mode === 5)
    return average(average(left, topRight), top);
  if (mode === 6)
    return average(left, topLeft);
  if (mode === 7)
    return average(left, top);
  if (mode === 8)
    return average(topLeft, top);
  if (mode === 9)
    return average(top, topRight);
  if (mode === 10)
    return average(average(left, topLeft), average(top, topRight));
  if (mode === 11)
    return select(left, top, topLeft);
  if (mode === 12) {
    return pack(clamp3(channel(left, 24) + channel(top, 24) - channel(topLeft, 24)), clamp3(channel(left, 16) + channel(top, 16) - channel(topLeft, 16)), clamp3(channel(left, 8) + channel(top, 8) - channel(topLeft, 8)), clamp3(channel(left, 0) + channel(top, 0) - channel(topLeft, 0)));
  }
  if (mode === 13) {
    const base = average(left, top);
    const baseAlpha = channel(base, 24);
    const baseRed = channel(base, 16);
    const baseGreen = channel(base, 8);
    const baseBlue = channel(base, 0);
    return pack(clamp3(baseAlpha + Math.trunc((baseAlpha - channel(topLeft, 24)) / 2)), clamp3(baseRed + Math.trunc((baseRed - channel(topLeft, 16)) / 2)), clamp3(baseGreen + Math.trunc((baseGreen - channel(topLeft, 8)) / 2)), clamp3(baseBlue + Math.trunc((baseBlue - channel(topLeft, 0)) / 2)));
  }
  throw invalidInput("WebP predictor mode is invalid");
};
var addPixels = (residual, predicted) => pack(channel(residual, 24) + channel(predicted, 24), channel(residual, 16) + channel(predicted, 16), channel(residual, 8) + channel(predicted, 8), channel(residual, 0) + channel(predicted, 0));
var addPacked = (first, second) => {
  const mask = 16711935;
  const low = (first & mask) + (second & mask);
  const high = (first >>> 8 & mask) + (second >>> 8 & mask);
  return (low & mask | (high & mask) << 8) >>> 0;
};
var selectPacked = (left, top, topLeft) => {
  const diagonalBlue = topLeft & 255;
  const diagonalGreen = topLeft >>> 8 & 255;
  const diagonalRed = topLeft >>> 16 & 255;
  const diagonalAlpha = topLeft >>> 24;
  const leftDistance = Math.abs((top & 255) - diagonalBlue) + Math.abs((top >>> 8 & 255) - diagonalGreen) + Math.abs((top >>> 16 & 255) - diagonalRed) + Math.abs((top >>> 24) - diagonalAlpha);
  const topDistance = Math.abs((left & 255) - diagonalBlue) + Math.abs((left >>> 8 & 255) - diagonalGreen) + Math.abs((left >>> 16 & 255) - diagonalRed) + Math.abs((left >>> 24) - diagonalAlpha);
  return leftDistance < topDistance ? left : top;
};
var inversePredictorSelectRow = (row, width, previous) => {
  row[0] = addPacked(row[0] ?? 0, previous[0] ?? 0);
  for (let x = 1; x < width; x += 1) {
    row[x] = addPacked(row[x] ?? 0, selectPacked(row[x - 1] ?? 0, previous[x] ?? 0, previous[x - 1] ?? 0));
  }
};
var inversePredictorRow = (row, width, y, previous, transform) => {
  if (y === 0) {
    row[0] = addPacked(row[0] ?? 0, 4278190080);
    for (let x = 1; x < width; x += 1)
      row[x] = addPacked(row[x] ?? 0, row[x - 1] ?? 0);
    return;
  }
  if (!previous)
    throw invalidInput("WebP predictor previous row is missing");
  if (transform.uniformMode === 11) {
    inversePredictorSelectRow(row, width, previous);
    return;
  }
  row[0] = addPacked(row[0] ?? 0, previous[0] ?? 0);
  const sizeBits = transform.sizeBits;
  const transformWidth = transform.width;
  const modes = transform.data;
  const last = width - 1;
  const rowOffset = (y >>> sizeBits) * transformWidth;
  for (let x = 1; x < width; x += 1) {
    const mode = (modes[rowOffset + (x >>> sizeBits)] ?? 0) >>> 8 & 255;
    const left = row[x - 1] ?? 0;
    const top = previous[x] ?? 0;
    const topLeft = previous[x - 1] ?? 0;
    const predicted = mode === 11 ? selectPacked(left, top, topLeft) : predictor(mode, left, top, topLeft, x === last ? row[0] ?? 0 : previous[x + 1] ?? 0);
    row[x] = addPacked(row[x] ?? 0, predicted);
  }
};
var signedByte = (value) => value < 128 ? value : value - 256;
var colorDelta = (transform, color) => signedByte(transform) * signedByte(color) >> 5;
var inverseColorRow = (row, width, y, transform) => {
  for (let x = 0; x < width; x += 1) {
    const element = transform.data[(y >>> transform.sizeBits) * transform.width + (x >>> transform.sizeBits)] ?? 0;
    const color = row[x] ?? 0;
    const green = channel(color, 8);
    const red = channel(color, 16) + colorDelta(channel(element, 0), green) & 255;
    const blue = channel(color, 0) + colorDelta(channel(element, 8), green) + colorDelta(channel(element, 16), red) & 255;
    row[x] = pack(channel(color, 24), red, green, blue);
  }
};
var inverseSubtractGreen = (pixels) => {
  for (let index = 0; index < pixels.length; index += 1) {
    const color = pixels[index] ?? 0;
    const green = channel(color, 8);
    pixels[index] = pack(channel(color, 24), channel(color, 16) + green, green, channel(color, 0) + green);
  }
};
var addPaletteDeltas = (deltas) => {
  const palette = new Uint32Array(deltas.length);
  let previous = 0;
  for (let index = 0; index < deltas.length; index += 1) {
    previous = addPixels(previous, deltas[index] ?? 0);
    palette[index] = previous;
  }
  return palette;
};
var inverseColorIndexingRow = (row, transform) => {
  const output = new Uint32Array(transform.width);
  const packedWidth = Math.ceil(transform.width / 2 ** transform.widthBits);
  if (row.length !== packedWidth)
    throw invalidInput("WebP color-index row width is invalid");
  const mask = (1 << (8 >>> transform.widthBits)) - 1;
  for (let x = 0; x < transform.width; x += 1) {
    const packed = row[x >>> transform.widthBits] ?? 0;
    const index = channel(packed, 8) >>> (x & (1 << transform.widthBits) - 1) * (8 >>> transform.widthBits) & mask;
    output[x] = transform.palette[index] ?? 0;
  }
  return output;
};
function* decodeLosslessImageRows(reader, width, height, kernel) {
  const transforms = [];
  const seen = /* @__PURE__ */ new Set();
  let encodedWidth = width;
  while (reader.readBits(1) === 1) {
    const type = reader.readBits(2);
    if (seen.has(type))
      throw invalidInput("WebP lossless transform is repeated");
    seen.add(type);
    if (type === 0 || type === 1) {
      const sizeBits = reader.readBits(3) + 2;
      const transformWidth = Math.ceil(encodedWidth / 2 ** sizeBits);
      const data = decodeImageData(reader, transformWidth, Math.ceil(height / 2 ** sizeBits), false);
      transforms.push(type === 0 ? {
        type: "predictor",
        sizeBits,
        width: transformWidth,
        data,
        uniformMode: uniformGreenChannel(data)
      } : { type: "color", sizeBits, width: transformWidth, data });
    } else if (type === 2) {
      transforms.push({ type: "subtract-green" });
    } else {
      const paletteSize = reader.readBits(8) + 1;
      const palette = addPaletteDeltas(decodeImageData(reader, paletteSize, 1, false));
      const widthBits = paletteSize <= 2 ? 3 : paletteSize <= 4 ? 2 : paletteSize <= 16 ? 1 : 0;
      transforms.push({ type: "color-indexing", width: encodedWidth, widthBits, palette });
      encodedWidth = Math.ceil(encodedWidth / 2 ** widthBits);
    }
  }
  const firstInverse = transforms[2];
  const secondInverse = transforms[1];
  const thirdInverse = transforms[0];
  const fusedTransforms = transforms.length === 3 && firstInverse?.type === "color" && secondInverse?.type === "predictor" && thirdInverse?.type === "subtract-green" ? { color: firstInverse, predictor: secondInverse } : void 0;
  let predictorPrevious;
  let y = 0;
  for (const encodedRow of decodeImageRows(reader, encodedWidth, height, true)) {
    let row = encodedRow;
    let currentWidth = encodedWidth;
    const fusedPredictorOutput = fusedTransforms && kernel ? predictorPrevious ?? new Uint32Array(currentWidth) : void 0;
    const fused = fusedTransforms && fusedPredictorOutput && kernel?.vp8lInverseRow(row, predictorPrevious, fusedTransforms.predictor.data, (y >>> fusedTransforms.predictor.sizeBits) * fusedTransforms.predictor.width, fusedTransforms.predictor.width, fusedTransforms.predictor.sizeBits, fusedTransforms.color.data, (y >>> fusedTransforms.color.sizeBits) * fusedTransforms.color.width, fusedTransforms.color.width, fusedTransforms.color.sizeBits, y, fusedPredictorOutput);
    if (fused) {
      predictorPrevious = fusedPredictorOutput;
    }
    for (let index = fused ? -1 : transforms.length - 1; index >= 0; index -= 1) {
      const transform = transforms[index];
      if (!transform)
        continue;
      if (transform.type === "color-indexing") {
        row = inverseColorIndexingRow(row, transform);
        currentWidth = transform.width;
      } else if (transform.type === "subtract-green") {
        if (!kernel?.vp8lInverseSubtractGreen(row))
          inverseSubtractGreen(row);
      } else if (transform.type === "color") {
        const elementOffset = (y >>> transform.sizeBits) * transform.width;
        if (!kernel?.vp8lInverseColor(row, transform.data, elementOffset, transform.width, transform.sizeBits)) {
          inverseColorRow(row, currentWidth, y, transform);
        }
      } else {
        const modeOffset = (y >>> transform.sizeBits) * transform.width;
        if (!kernel?.vp8lInversePredictor(row, predictorPrevious, transform.data, modeOffset, transform.width, transform.sizeBits, y)) {
          inversePredictorRow(row, currentWidth, y, predictorPrevious, transform);
        }
        if (predictorPrevious === void 0 || predictorPrevious.length !== currentWidth) {
          predictorPrevious = new Uint32Array(currentWidth);
        }
        predictorPrevious.set(row);
      }
    }
    if (currentWidth !== width || row.length !== width) {
      throw invalidInput("WebP lossless transforms produced invalid dimensions");
    }
    yield { y, pixels: row };
    y += 1;
  }
}
var decodeLosslessWebp = (data, offset, length, validateDimensions, kernel) => {
  if (data[offset] !== 47)
    throw invalidInput("WebP lossless signature is invalid");
  const reader = new BitReader(data, offset + 1, length - 1);
  const width = reader.readBits(14) + 1;
  const height = reader.readBits(14) + 1;
  reader.readBits(1);
  if (reader.readBits(3) !== 0)
    throw invalidInput("WebP lossless version is unsupported");
  validateDimensions(width, height);
  return {
    width,
    height,
    *rows() {
      const imageReader = new BitReader(data, offset + 1, length - 1);
      imageReader.readBits(14);
      imageReader.readBits(14);
      imageReader.readBits(1);
      imageReader.readBits(3);
      yield* decodeLosslessImageRows(imageReader, width, height, kernel);
    }
  };
};
var decodeLosslessWebpAlpha = (data, offset, length, width, height, kernel) => ({
  width,
  height,
  *rows() {
    yield* decodeLosslessImageRows(new BitReader(data, offset, length), width, height, kernel);
  }
});

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/webp-lossless-encode.js
var BitCounter = class {
  #bits = 0;
  get bits() {
    return this.#bits;
  }
  writeBits(_value, length) {
    this.#bits += length;
  }
};
var BitWriter = class {
  #bytes = new Uint8Array(4096);
  #length = 0;
  #current = 0;
  #bitCount = 0;
  writeBits(value, length) {
    let remaining = length;
    let bits = value;
    while (remaining > 0) {
      const count = Math.min(8 - this.#bitCount, remaining);
      this.#current |= (bits & (1 << count) - 1) << this.#bitCount;
      this.#bitCount += count;
      remaining -= count;
      bits >>>= count;
      if (this.#bitCount === 8) {
        this.#append(this.#current);
        this.#current = 0;
        this.#bitCount = 0;
      }
    }
  }
  finish() {
    if (this.#bitCount > 0)
      this.#append(this.#current);
    this.#current = 0;
    this.#bitCount = 0;
    return this.#bytes.slice(0, this.#length);
  }
  #append(value) {
    if (this.#length === this.#bytes.length) {
      const grown = new Uint8Array(this.#bytes.length * 2);
      grown.set(this.#bytes);
      this.#bytes = grown;
    }
    this.#bytes[this.#length] = value;
    this.#length += 1;
  }
};
var reverseBits2 = (value, length) => {
  let reversed = 0;
  for (let bit = 0; bit < length; bit += 1) {
    reversed = reversed << 1 | value >>> bit & 1;
  }
  return reversed;
};
var fixedHuffmanLengths = (alphabetSize) => {
  const lengths = new Uint8Array(alphabetSize);
  const shortLength = Math.floor(Math.log2(alphabetSize));
  const longSymbols = 2 * (alphabetSize - 2 ** shortLength);
  const shortSymbols = alphabetSize - longSymbols;
  lengths.fill(shortLength, 0, shortSymbols);
  lengths.fill(shortLength + 1, shortSymbols);
  return lengths;
};
var buildHuffmanLengths = (frequencies, maximumBits = 15) => {
  const active = [];
  for (let symbol = 0; symbol < frequencies.length; symbol += 1) {
    const weight = frequencies[symbol] ?? 0;
    if (weight !== 0)
      active.push({ weight, symbol, minimumSymbol: symbol });
  }
  if (active.length === 0)
    return Uint8Array.from({ length: frequencies.length }, (_, i) => i === 0 ? 1 : 0);
  if (active.length === 1) {
    const lengths2 = new Uint8Array(frequencies.length);
    const symbol = active[0]?.symbol;
    if (symbol === void 0)
      throw invalidInput("WebP Huffman symbol is missing");
    lengths2[symbol] = 1;
    return lengths2;
  }
  while (active.length > 1) {
    active.sort((left2, right2) => left2.weight - right2.weight || left2.minimumSymbol - right2.minimumSymbol);
    const left = active.shift();
    const right = active.shift();
    if (!left || !right)
      throw invalidInput("WebP Huffman tree is incomplete");
    active.push({
      weight: left.weight + right.weight,
      minimumSymbol: Math.min(left.minimumSymbol, right.minimumSymbol),
      left,
      right
    });
  }
  const lengths = new Uint8Array(frequencies.length);
  const stack = [];
  const root = active[0];
  if (!root)
    throw invalidInput("WebP Huffman root is missing");
  stack.push({ node: root, depth: 0 });
  let maximumLength = 0;
  while (stack.length > 0) {
    const entry = stack.pop();
    if (!entry)
      continue;
    if (entry.node.symbol !== void 0) {
      const length = Math.max(1, entry.depth);
      lengths[entry.node.symbol] = length;
      maximumLength = Math.max(maximumLength, length);
      continue;
    }
    if (entry.node.right)
      stack.push({ node: entry.node.right, depth: entry.depth + 1 });
    if (entry.node.left)
      stack.push({ node: entry.node.left, depth: entry.depth + 1 });
  }
  if (maximumLength <= maximumBits)
    return lengths;
  return fixedHuffmanLengths(frequencies.length);
};
var buildHuffmanTable = (frequencies, maximumBits = 15) => {
  const lengths = buildHuffmanLengths(frequencies, maximumBits);
  const counts = new Uint16Array(16);
  for (const length of lengths) {
    if (length > 15)
      throw invalidInput("WebP Huffman code length exceeds 15 bits");
    if (length !== 0)
      counts[length] = (counts[length] ?? 0) + 1;
  }
  const nextCode = new Uint16Array(16);
  let code = 0;
  for (let length = 1; length <= 15; length += 1) {
    code = code + (counts[length - 1] ?? 0) << 1;
    nextCode[length] = code;
  }
  const codes = new Uint16Array(lengths.length);
  for (let symbol = 0; symbol < lengths.length; symbol += 1) {
    const length = lengths[symbol] ?? 0;
    if (length === 0)
      continue;
    const canonical = nextCode[length] ?? 0;
    nextCode[length] = canonical + 1;
    codes[symbol] = reverseBits2(canonical, length);
  }
  let singleSymbol;
  let symbolCount = 0;
  for (let symbol = 0; symbol < lengths.length; symbol += 1) {
    if ((lengths[symbol] ?? 0) === 0)
      continue;
    singleSymbol = symbol;
    symbolCount += 1;
  }
  return symbolCount === 1 && singleSymbol !== void 0 ? { lengths, codes, singleSymbol } : { lengths, codes };
};
var codeLengthOrder2 = Uint8Array.of(17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15);
var codeLengthTokens = (lengths) => {
  const tokens = [];
  let index = 0;
  let previous = 8;
  while (index < lengths.length) {
    const length = lengths[index] ?? 0;
    let run = 1;
    while (index + run < lengths.length && (lengths[index + run] ?? 0) === length)
      run += 1;
    index += run;
    if (length === 0) {
      while (run >= 11) {
        const count = Math.min(run, 138);
        tokens.push({ symbol: 18, extra: count - 11, extraBits: 7 });
        run -= count;
      }
      if (run >= 3) {
        const count = Math.min(run, 10);
        tokens.push({ symbol: 17, extra: count - 3, extraBits: 3 });
        run -= count;
      }
      while (run > 0) {
        tokens.push({ symbol: 0, extra: 0, extraBits: 0 });
        run -= 1;
      }
      continue;
    }
    tokens.push({ symbol: length, extra: 0, extraBits: 0 });
    previous = length;
    run -= 1;
    while (run >= 3) {
      const count = Math.min(run, 6);
      tokens.push({ symbol: 16, extra: count - 3, extraBits: 2 });
      run -= count;
    }
    while (run > 0) {
      tokens.push({ symbol: previous, extra: 0, extraBits: 0 });
      run -= 1;
    }
  }
  return tokens;
};
var writeHuffmanTree = (writer, table2) => {
  let symbolCount = 0;
  let singleSymbol = 0;
  for (let symbol = 0; symbol < table2.lengths.length; symbol += 1) {
    if ((table2.lengths[symbol] ?? 0) === 0)
      continue;
    symbolCount += 1;
    singleSymbol = symbol;
  }
  if (symbolCount === 1 && singleSymbol <= 255) {
    writer.writeBits(1, 1);
    writer.writeBits(0, 1);
    const useEightBits = singleSymbol > 1;
    writer.writeBits(useEightBits ? 1 : 0, 1);
    writer.writeBits(singleSymbol, useEightBits ? 8 : 1);
    return;
  }
  const tokens = codeLengthTokens(table2.lengths);
  const frequencies = new Uint32Array(19);
  for (const token of tokens) {
    frequencies[token.symbol] = (frequencies[token.symbol] ?? 0) + 1;
  }
  const codeLengthTable = buildHuffmanTable(frequencies, 7);
  let codeLengthCount = 4;
  for (let index = codeLengthOrder2.length - 1; index >= 4; index -= 1) {
    if ((codeLengthTable.lengths[codeLengthOrder2[index] ?? 0] ?? 0) !== 0) {
      codeLengthCount = index + 1;
      break;
    }
  }
  writer.writeBits(0, 1);
  writer.writeBits(codeLengthCount - 4, 4);
  for (let index = 0; index < codeLengthCount; index += 1) {
    writer.writeBits(codeLengthTable.lengths[codeLengthOrder2[index] ?? 0] ?? 0, 3);
  }
  writer.writeBits(0, 1);
  for (const token of tokens) {
    writeHuffmanSymbol(writer, codeLengthTable, token.symbol);
    writer.writeBits(token.extra, token.extraBits);
  }
};
var writeHuffmanSymbol = (writer, table2, symbol) => {
  if (table2.singleSymbol !== void 0) {
    if (symbol !== table2.singleSymbol)
      throw invalidInput(`WebP Huffman symbol ${symbol} is absent`);
    return;
  }
  const length = table2.lengths[symbol] ?? 0;
  if (length === 0) {
    throw invalidInput(`WebP Huffman symbol ${symbol} is absent`);
  }
  writer.writeBits(table2.codes[symbol] ?? 0, length);
};
var prefixCode = (value, maximumPrefix) => {
  if (value < 1)
    throw invalidInput("WebP prefix value must be positive");
  for (let prefix = 0; prefix <= maximumPrefix; prefix += 1) {
    if (prefix < 4) {
      if (value === prefix + 1)
        return { prefix, extra: 0, extraBits: 0 };
      continue;
    }
    const extraBits2 = prefix - 2 >>> 1;
    const offset = 2 + (prefix & 1) << extraBits2;
    const extra = value - offset - 1;
    if (extra >= 0 && extra < 2 ** extraBits2)
      return { prefix, extra, extraBits: extraBits2 };
  }
  throw invalidInput(`WebP prefix value ${value} exceeds its alphabet`);
};
var channel2 = (color, shift) => color >>> shift & 255;
var pack2 = (alpha, red, green, blue) => ((alpha & 255) << 24 | (red & 255) << 16 | (green & 255) << 8 | blue & 255) >>> 0;
var pixelResidual = (color, predicted) => {
  const alpha = channel2(color, 24) - channel2(predicted, 24) & 255;
  const green = channel2(color, 8) - channel2(predicted, 8) & 255;
  const red = channel2(color, 16) - channel2(predicted, 16) & 255;
  const blue = channel2(color, 0) - channel2(predicted, 0) & 255;
  return pack2(alpha, red, green, blue);
};
var subtractGreen = (color) => {
  const green = channel2(color, 8);
  return pack2(channel2(color, 24), channel2(color, 16) - green, green, channel2(color, 0) - green);
};
var clampByte = (value) => value < 0 ? 0 : value > 255 ? 255 : value;
var averageColors = (first, second) => pack2(channel2(first, 24) + channel2(second, 24) >>> 1, channel2(first, 16) + channel2(second, 16) >>> 1, channel2(first, 8) + channel2(second, 8) >>> 1, channel2(first, 0) + channel2(second, 0) >>> 1);
var selectColor = (left, top, topLeft) => {
  const blueEstimate = channel2(left, 0) + channel2(top, 0) - channel2(topLeft, 0);
  const greenEstimate = channel2(left, 8) + channel2(top, 8) - channel2(topLeft, 8);
  const redEstimate = channel2(left, 16) + channel2(top, 16) - channel2(topLeft, 16);
  const alphaEstimate = channel2(left, 24) + channel2(top, 24) - channel2(topLeft, 24);
  const leftDistance = Math.abs(blueEstimate - channel2(left, 0)) + Math.abs(greenEstimate - channel2(left, 8)) + Math.abs(redEstimate - channel2(left, 16)) + Math.abs(alphaEstimate - channel2(left, 24));
  const topDistance = Math.abs(blueEstimate - channel2(top, 0)) + Math.abs(greenEstimate - channel2(top, 8)) + Math.abs(redEstimate - channel2(top, 16)) + Math.abs(alphaEstimate - channel2(top, 24));
  return leftDistance < topDistance ? left : top;
};
var predictedColor = (mode, left, top, topLeft, topRight) => {
  if (mode === 0)
    return 4278190080;
  if (mode === 1)
    return left;
  if (mode === 2)
    return top;
  if (mode === 3)
    return topRight;
  if (mode === 4)
    return topLeft;
  if (mode === 5)
    return averageColors(averageColors(left, topRight), top);
  if (mode === 6)
    return averageColors(left, topLeft);
  if (mode === 7)
    return averageColors(left, top);
  if (mode === 8)
    return averageColors(topLeft, top);
  if (mode === 9)
    return averageColors(top, topRight);
  if (mode === 10)
    return averageColors(averageColors(left, topLeft), averageColors(top, topRight));
  if (mode === 11)
    return selectColor(left, top, topLeft);
  if (mode === 12) {
    return pack2(clampByte(channel2(left, 24) + channel2(top, 24) - channel2(topLeft, 24)), clampByte(channel2(left, 16) + channel2(top, 16) - channel2(topLeft, 16)), clampByte(channel2(left, 8) + channel2(top, 8) - channel2(topLeft, 8)), clampByte(channel2(left, 0) + channel2(top, 0) - channel2(topLeft, 0)));
  }
  if (mode === 13) {
    const base = averageColors(left, top);
    return pack2(clampByte(channel2(base, 24) + Math.trunc((channel2(base, 24) - channel2(topLeft, 24)) / 2)), clampByte(channel2(base, 16) + Math.trunc((channel2(base, 16) - channel2(topLeft, 16)) / 2)), clampByte(channel2(base, 8) + Math.trunc((channel2(base, 8) - channel2(topLeft, 8)) / 2)), clampByte(channel2(base, 0) + Math.trunc((channel2(base, 0) - channel2(topLeft, 0)) / 2)));
  }
  throw invalidInput("WebP predictor mode is invalid");
};
var residualCost = (residual) => {
  const blue = channel2(residual, 0);
  const green = channel2(residual, 8);
  const red = channel2(residual, 16);
  const alpha = channel2(residual, 24);
  return Math.min(blue, 256 - blue) + Math.min(green, 256 - green) + Math.min(red, 256 - red) + Math.min(alpha, 256 - alpha);
};
var predictorSizeBits = 4;
var predictorBlockSize = 1 << predictorSizeBits;
var selectPredictorModes = (pixels, width, height) => {
  const modeWidth = Math.ceil(width / predictorBlockSize);
  const modeHeight = Math.ceil(height / predictorBlockSize);
  const modes = new Uint32Array(modeWidth * modeHeight);
  for (let blockY = 0; blockY < modeHeight; blockY += 1) {
    const startY = blockY * predictorBlockSize;
    const endY = Math.min(height, startY + predictorBlockSize);
    for (let blockX = 0; blockX < modeWidth; blockX += 1) {
      const startX = blockX * predictorBlockSize;
      const endX = Math.min(width, startX + predictorBlockSize);
      let bestMode = 0;
      let bestCost = Number.POSITIVE_INFINITY;
      for (let mode = 0; mode <= 13; mode += 1) {
        let cost = 0;
        for (let y = Math.max(1, startY); y < endY; y += 1) {
          for (let x = Math.max(1, startX); x < endX; x += 1) {
            const position = y * width + x;
            const predicted = predictedColor(mode, pixels[position - 1] ?? 0, pixels[position - width] ?? 0, pixels[position - width - 1] ?? 0, x === width - 1 ? pixels[y * width] ?? 0 : pixels[position - width + 1] ?? 0);
            cost += residualCost(subtractGreen(pixelResidual(pixels[position] ?? 0, predicted)));
          }
        }
        if (cost < bestCost) {
          bestCost = cost;
          bestMode = mode;
        }
      }
      modes[blockY * modeWidth + blockX] = pack2(0, 0, bestMode, 0);
    }
  }
  return { modes, width: modeWidth };
};
var leftPredictorModes = (width, height) => {
  const modeWidth = Math.ceil(width / predictorBlockSize);
  const modes = new Uint32Array(modeWidth * Math.ceil(height / predictorBlockSize));
  modes.fill(pack2(0, 0, 1, 0));
  return { modes, width: modeWidth };
};
var prefersSimpleEncoding = (pixels, width) => {
  let equalNeighbors = 0;
  let comparisons = 0;
  for (let position = 0; position < pixels.length; position += 1) {
    const color = pixels[position] ?? 0;
    if (position % width !== 0) {
      if ((pixels[position - 1] ?? 1) === color)
        equalNeighbors += 1;
      comparisons += 1;
    }
    if (position >= width) {
      if ((pixels[position - width] ?? 1) === color)
        equalNeighbors += 1;
      comparisons += 1;
    }
  }
  return equalNeighbors * 4 >= comparisons * 3;
};
var applyPredictorTransform = (pixels, width, modes, modeWidth, previousRow, currentRow, kernel) => {
  const height = pixels.length / width;
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    currentRow.set(pixels.subarray(rowOffset, rowOffset + width));
    if (kernel?.vp8lForwardPredictor(currentRow, y === 0 ? void 0 : previousRow, modes, (y >>> predictorSizeBits) * modeWidth, modeWidth, predictorSizeBits, y, pixels.subarray(rowOffset, rowOffset + width))) {
      previousRow.set(currentRow);
      continue;
    }
    for (let x = 0; x < width; x += 1) {
      const position = y * width + x;
      const color = currentRow[x] ?? 0;
      let predicted;
      if (position === 0)
        predicted = 4278190080;
      else if (y === 0)
        predicted = currentRow[x - 1] ?? 0;
      else if (x === 0)
        predicted = previousRow[x] ?? 0;
      else {
        const modePosition = (y >>> predictorSizeBits) * modeWidth + (x >>> predictorSizeBits);
        const mode = channel2(modes[modePosition] ?? 0, 8);
        predicted = predictedColor(mode, currentRow[x - 1] ?? 0, previousRow[x] ?? 0, previousRow[x - 1] ?? 0, x === width - 1 ? currentRow[0] ?? 0 : previousRow[x + 1] ?? 0);
      }
      pixels[position] = pixelResidual(color, predicted);
    }
    previousRow.set(currentRow);
  }
};
var createPrefixHistograms = (cacheSize) => ({
  green: new Uint32Array(280 + cacheSize),
  red: new Uint32Array(256),
  blue: new Uint32Array(256),
  alpha: new Uint32Array(256),
  distance: new Uint32Array(40)
});
var createEntropyMap = (pixels, width, height, bits) => {
  const blockSize = 1 << bits;
  const mapWidth = Math.ceil(width / blockSize);
  const mapHeight = Math.ceil(height / blockSize);
  if (mapWidth * mapHeight < 4)
    return void 0;
  const energies = new Float64Array(mapWidth * mapHeight);
  for (let blockY = 0; blockY < mapHeight; blockY += 1) {
    const startY = blockY * blockSize;
    const endY = Math.min(height, startY + blockSize);
    for (let blockX = 0; blockX < mapWidth; blockX += 1) {
      const startX = blockX * blockSize;
      const endX = Math.min(width, startX + blockSize);
      let energy = 0;
      for (let y = startY; y < endY; y += 1) {
        for (let x = startX; x < endX; x += 1) {
          energy += residualCost(pixels[y * width + x] ?? 0);
        }
      }
      energies[blockY * mapWidth + blockX] = energy / ((endY - startY) * (endX - startX));
    }
  }
  const sorted = Array.from(energies).sort((left, right) => left - right);
  const first = sorted[Math.floor(sorted.length / 4)] ?? 0;
  const second = sorted[Math.floor(sorted.length / 2)] ?? first;
  const third = sorted[Math.floor(sorted.length * 3 / 4)] ?? second;
  const labels = new Uint8Array(energies.length);
  const remap = new Int8Array(4);
  remap.fill(-1);
  let count = 0;
  for (let index = 0; index < energies.length; index += 1) {
    const energy = energies[index] ?? 0;
    const label = energy <= first ? 0 : energy <= second ? 1 : energy <= third ? 2 : 3;
    if ((remap[label] ?? -1) < 0) {
      remap[label] = count;
      count += 1;
    }
    labels[index] = remap[label] ?? 0;
  }
  if (count < 2)
    return void 0;
  const image = new Uint32Array(labels.length);
  for (let index = 0; index < labels.length; index += 1) {
    image[index] = pack2(255, 0, labels[index] ?? 0, 0);
  }
  return { bits, groups: labels, image, count, width: mapWidth };
};
var entropyGroup = (map, position, imageWidth) => {
  const x = position % imageWidth;
  const y = Math.floor(position / imageWidth);
  return map.groups[(y >>> map.bits) * map.width + (x >>> map.bits)] ?? 0;
};
var matchLength = (pixels, position, distance) => {
  if (position < distance)
    return 0;
  const maximum = Math.min(4096, pixels.length - position);
  let length = 0;
  while (length < maximum && (pixels[position + length] ?? 0) === (pixels[position + length - distance] ?? 1)) {
    length += 1;
  }
  return length;
};
var matchHash = (pixels, position) => {
  const first = pixels[position] ?? 0;
  const second = pixels[position + 1] ?? 0;
  const third = pixels[position + 2] ?? 0;
  return (Math.imul(first ^ first >>> 16, 506832829) ^ Math.imul(second ^ second >>> 15, 2654435761) ^ third) >>> 16;
};
var colorCacheIndex = (color, bits) => Math.imul(506832829, color) >>> 32 - bits;
var updateColorCache = (cache, bits, pixels, position, length) => {
  if (!cache)
    return;
  const end = position + length;
  for (let current = position; current < end; current += 1) {
    const color = pixels[current] ?? 0;
    cache[colorCacheIndex(color, bits)] = color;
  }
};
var matchCandidateCount = (pixelCount) => pixelCount < 16384 ? 1 : 16;
var createMatchTable = (pixelCount, deepSearch) => {
  const candidateCount = deepSearch ? matchCandidateCount(pixelCount) : 1;
  return {
    candidateCount,
    heads: new Uint8Array(1 << 16),
    slots: new Int32Array((1 << 16) * candidateCount)
  };
};
var resetMatchTable = (matches) => {
  matches.slots.fill(-1);
  matches.heads.fill(0);
};
var bestMatch = (pixels, position, width, matches) => {
  const candidateCount = matches.candidateCount;
  let distance = 1;
  let length = matchLength(pixels, position, distance);
  const previousRow = matchLength(pixels, position, width);
  if (previousRow > length) {
    distance = width;
    length = previousRow;
  }
  const hash = matchHash(pixels, position);
  const bucket = hash * candidateCount;
  const head = matches.heads[hash] ?? 0;
  let index = head === 0 ? candidateCount - 1 : head - 1;
  for (let visited = 0; visited < candidateCount; visited += 1) {
    const candidate = matches.slots[bucket + index] ?? -1;
    const candidateDistance = position - candidate;
    if (candidate >= 0 && candidateDistance <= 1048456) {
      const candidateLength = matchLength(pixels, position, candidateDistance);
      if (candidateLength > length) {
        distance = candidateDistance;
        length = candidateLength;
      }
    }
    index = index === 0 ? candidateCount - 1 : index - 1;
  }
  return { length, distance };
};
var createDistanceCodeMap = (width) => {
  const codes = /* @__PURE__ */ new Map();
  for (let code = 1; code <= 120; code += 1) {
    const offset = (code - 1) * 2;
    const x = vp8lDistanceMap[offset] ?? 0;
    const y = vp8lDistanceMap[offset + 1] ?? 0;
    const distance = Math.max(1, x + y * width);
    if (!codes.has(distance))
      codes.set(distance, code);
  }
  return codes;
};
var distanceCode = (distance, codes) => prefixCode(codes.get(distance) ?? distance + 120, 39);
var updateMatches = (matches, pixels, position, length) => {
  const candidateCount = matches.candidateCount;
  const end = position + length;
  for (let current = position; current < end; current += 1) {
    const hash = matchHash(pixels, current);
    const head = matches.heads[hash] ?? 0;
    matches.slots[hash * candidateCount + head] = current;
    matches.heads[hash] = head + 1 === candidateCount ? 0 : head + 1;
  }
};
var TOKEN_LITERAL = 0;
var TOKEN_CACHE = 1;
var TOKEN_MATCH = 2;
var recordToken = (stream, kind, value, length, distance, position) => {
  const index = stream.count;
  stream.kinds[index] = kind;
  stream.values[index] = value;
  stream.lengths[index] = length;
  stream.distances[index] = distance;
  stream.positions[index] = position;
  stream.count += 1;
};
var addHistogramToken = (histograms, kind, value, length, distance, distanceCodes) => {
  if (kind === TOKEN_MATCH) {
    const lengthCode = prefixCode(length, 23);
    histograms.green[256 + lengthCode.prefix] = (histograms.green[256 + lengthCode.prefix] ?? 0) + 1;
    const coded = distanceCode(distance, distanceCodes);
    histograms.distance[coded.prefix] = (histograms.distance[coded.prefix] ?? 0) + 1;
    return;
  }
  if (kind === TOKEN_CACHE) {
    histograms.green[280 + value] = (histograms.green[280 + value] ?? 0) + 1;
    return;
  }
  histograms.green[channel2(value, 8)] = (histograms.green[channel2(value, 8)] ?? 0) + 1;
  histograms.red[channel2(value, 16)] = (histograms.red[channel2(value, 16)] ?? 0) + 1;
  histograms.blue[channel2(value, 0)] = (histograms.blue[channel2(value, 0)] ?? 0) + 1;
  histograms.alpha[channel2(value, 24)] = (histograms.alpha[channel2(value, 24)] ?? 0) + 1;
};
var collectLz77 = (pixels, width, cacheBits, matches) => {
  const cacheSize = cacheBits === 0 ? 0 : 1 << cacheBits;
  const histograms = createPrefixHistograms(cacheSize);
  const stream = {
    count: 0,
    distances: new Int32Array(pixels.length),
    kinds: new Uint8Array(pixels.length),
    lengths: new Uint16Array(pixels.length),
    positions: new Int32Array(pixels.length),
    values: new Uint32Array(pixels.length)
  };
  resetMatchTable(matches);
  const cache = cacheBits === 0 ? void 0 : new Uint32Array(cacheSize);
  const distanceCodes = createDistanceCodeMap(width);
  let position = 0;
  while (position < pixels.length) {
    const match = bestMatch(pixels, position, width, matches);
    if (match.length >= 2) {
      recordToken(stream, TOKEN_MATCH, 0, match.length, match.distance, position);
      addHistogramToken(histograms, TOKEN_MATCH, 0, match.length, match.distance, distanceCodes);
      updateMatches(matches, pixels, position, match.length);
      updateColorCache(cache, cacheBits, pixels, position, match.length);
      position += match.length;
      continue;
    }
    const color = pixels[position] ?? 0;
    const cacheEntry = cache ? colorCacheIndex(color, cacheBits) : -1;
    if (cache && (cache[cacheEntry] ?? 0) === color) {
      recordToken(stream, TOKEN_CACHE, cacheEntry, 1, 0, position);
      addHistogramToken(histograms, TOKEN_CACHE, cacheEntry, 1, 0, distanceCodes);
      updateMatches(matches, pixels, position, 1);
      updateColorCache(cache, cacheBits, pixels, position, 1);
      position += 1;
      continue;
    }
    recordToken(stream, TOKEN_LITERAL, color, 1, 0, position);
    addHistogramToken(histograms, TOKEN_LITERAL, color, 1, 0, distanceCodes);
    updateMatches(matches, pixels, position, 1);
    updateColorCache(cache, cacheBits, pixels, position, 1);
    position += 1;
  }
  return { histograms, stream };
};
var collectSpatialHistograms = (stream, width, cacheSize, map) => {
  const groups = Array.from({ length: map.count }, () => createPrefixHistograms(cacheSize));
  const distanceCodes = createDistanceCodeMap(width);
  for (let index = 0; index < stream.count; index += 1) {
    const histograms = groups[entropyGroup(map, stream.positions[index] ?? 0, width)];
    if (!histograms)
      throw invalidInput("WebP entropy group is missing");
    addHistogramToken(histograms, stream.kinds[index] ?? 0, stream.values[index] ?? 0, stream.lengths[index] ?? 0, stream.distances[index] ?? 0, distanceCodes);
  }
  return groups;
};
var buildPrefixTables = (histograms) => ({
  green: buildHuffmanTable(histograms.green),
  red: buildHuffmanTable(histograms.red),
  blue: buildHuffmanTable(histograms.blue),
  alpha: buildHuffmanTable(histograms.alpha),
  distance: buildHuffmanTable(histograms.distance)
});
var huffmanDataBits = (frequencies, table2) => {
  if (table2.singleSymbol !== void 0)
    return 0;
  let bits = 0;
  for (let symbol = 0; symbol < frequencies.length; symbol += 1) {
    bits += (frequencies[symbol] ?? 0) * (table2.lengths[symbol] ?? 0);
  }
  return bits;
};
var prefixGroupBits = (histograms, tables) => {
  const counter = new BitCounter();
  writeHuffmanTree(counter, tables.green);
  writeHuffmanTree(counter, tables.red);
  writeHuffmanTree(counter, tables.blue);
  writeHuffmanTree(counter, tables.alpha);
  writeHuffmanTree(counter, tables.distance);
  return counter.bits + huffmanDataBits(histograms.green, tables.green) + huffmanDataBits(histograms.red, tables.red) + huffmanDataBits(histograms.blue, tables.blue) + huffmanDataBits(histograms.alpha, tables.alpha) + huffmanDataBits(histograms.distance, tables.distance);
};
var writeStreamTokens = (writer, stream, width, tablesFor) => {
  const distanceCodes = createDistanceCodeMap(width);
  for (let index = 0; index < stream.count; index += 1) {
    const tables = tablesFor(index);
    const kind = stream.kinds[index] ?? 0;
    if (kind === TOKEN_MATCH) {
      const lengthCode = prefixCode(stream.lengths[index] ?? 0, 23);
      writeHuffmanSymbol(writer, tables.green, 256 + lengthCode.prefix);
      writer.writeBits(lengthCode.extra, lengthCode.extraBits);
      const distance = distanceCode(stream.distances[index] ?? 0, distanceCodes);
      writeHuffmanSymbol(writer, tables.distance, distance.prefix);
      writer.writeBits(distance.extra, distance.extraBits);
      continue;
    }
    if (kind === TOKEN_CACHE) {
      writeHuffmanSymbol(writer, tables.green, 280 + (stream.values[index] ?? 0));
      continue;
    }
    const color = stream.values[index] ?? 0;
    writeHuffmanSymbol(writer, tables.green, channel2(color, 8));
    writeHuffmanSymbol(writer, tables.red, channel2(color, 16));
    writeHuffmanSymbol(writer, tables.blue, channel2(color, 0));
    writeHuffmanSymbol(writer, tables.alpha, channel2(color, 24));
  }
};
var singleSymbolTable = (alphabetSize, symbol) => {
  const frequencies = new Uint32Array(alphabetSize);
  frequencies[symbol] = 1;
  return buildHuffmanTable(frequencies);
};
var writePredictorImage = (writer, modes, modeWidth) => {
  writer.writeBits(0, 1);
  let singleMode = channel2(modes[0] ?? 0, 8);
  for (let index = 1; index < modes.length; index += 1) {
    if (channel2(modes[index] ?? 0, 8) !== singleMode) {
      singleMode = -1;
      break;
    }
  }
  if (singleMode >= 0) {
    writeHuffmanTree(writer, singleSymbolTable(280, singleMode));
    writeHuffmanTree(writer, singleSymbolTable(256, 0));
    writeHuffmanTree(writer, singleSymbolTable(256, 0));
    writeHuffmanTree(writer, singleSymbolTable(256, 0));
    writeHuffmanTree(writer, singleSymbolTable(40, 0));
    return;
  }
  const matches = createMatchTable(modes.length, false);
  const collected = collectLz77(modes, modeWidth, 0, matches);
  const tables = buildPrefixTables(collected.histograms);
  writeHuffmanTree(writer, tables.green);
  writeHuffmanTree(writer, tables.red);
  writeHuffmanTree(writer, tables.blue);
  writeHuffmanTree(writer, tables.alpha);
  writeHuffmanTree(writer, tables.distance);
  writeStreamTokens(writer, collected.stream, modeWidth, () => tables);
};
var writeAuxiliaryImage = (writer, pixels, width) => {
  writer.writeBits(0, 1);
  const matches = createMatchTable(pixels.length, false);
  const collected = collectLz77(pixels, width, 0, matches);
  const tables = buildPrefixTables(collected.histograms);
  writeHuffmanTree(writer, tables.green);
  writeHuffmanTree(writer, tables.red);
  writeHuffmanTree(writer, tables.blue);
  writeHuffmanTree(writer, tables.alpha);
  writeHuffmanTree(writer, tables.distance);
  writeStreamTokens(writer, collected.stream, width, () => tables);
};
var createPaletteEncoding = (pixels, width, height) => {
  const indices = /* @__PURE__ */ new Map();
  const palette = [];
  for (const color of pixels) {
    if (indices.has(color))
      continue;
    if (palette.length === 256)
      return void 0;
    indices.set(color, palette.length);
    palette.push(color);
  }
  if (palette.length < 2)
    return void 0;
  const widthBits = palette.length <= 2 ? 3 : palette.length <= 4 ? 2 : palette.length <= 16 ? 1 : 0;
  const packedWidth = Math.ceil(width / 2 ** widthBits);
  for (let y = 0; y < height; y += 1) {
    const inputStart = y * width;
    const outputStart = y * packedWidth;
    for (let packedX = 0; packedX < packedWidth; packedX += 1) {
      let packedIndex = 0;
      const count = 1 << widthBits;
      const indexBits = 8 >> widthBits;
      for (let index = 0; index < count; index += 1) {
        const x = packedX * count + index;
        if (x >= width)
          break;
        const color = pixels[inputStart + x] ?? 0;
        packedIndex |= (indices.get(color) ?? 0) << index * indexBits;
      }
      pixels[outputStart + packedX] = pack2(255, 0, packedIndex, 0);
    }
  }
  const deltas = new Uint32Array(palette.length);
  let previous = 0;
  for (let index = 0; index < palette.length; index += 1) {
    const color = palette[index] ?? 0;
    deltas[index] = pixelResidual(color, previous);
    previous = color;
  }
  return {
    deltas,
    height,
    palette: Uint32Array.from(palette),
    pixels: pixels.subarray(0, packedWidth * height),
    size: palette.length,
    sourceWidth: width,
    width: packedWidth,
    widthBits
  };
};
var restorePaletteEncoding = (pixels, encoding) => {
  const indexBits = 8 >>> encoding.widthBits;
  const mask = (1 << indexBits) - 1;
  for (let y = encoding.height - 1; y >= 0; y -= 1) {
    for (let x = encoding.sourceWidth - 1; x >= 0; x -= 1) {
      const packed = encoding.pixels[y * encoding.width + (x >>> encoding.widthBits)] ?? 0;
      const index = channel2(packed, 8) >>> (x & (1 << encoding.widthBits) - 1) * indexBits & mask;
      pixels[y * encoding.sourceWidth + x] = encoding.palette[index] ?? 0;
    }
  }
};
var applySubtractGreen = (pixels, kernel) => {
  const batchPixels = 16384;
  for (let offset = 0; offset < pixels.length; offset += batchPixels) {
    const batch = pixels.subarray(offset, Math.min(pixels.length, offset + batchPixels));
    if (kernel?.vp8lForwardSubtractGreen(batch))
      continue;
    for (let index = 0; index < batch.length; index += 1) {
      batch[index] = subtractGreen(batch[index] ?? 0);
    }
  }
};
var signedByte2 = (value) => value < 128 ? value : value - 256;
var colorDelta2 = (transform, color) => signedByte2(transform) * signedByte2(color) >> 5;
var colorTransformSizeBits = 4;
var colorTransformBlockSize = 1 << colorTransformSizeBits;
var transformedColor = (color, element) => {
  const green = channel2(color, 8);
  const red = channel2(color, 16);
  return pack2(channel2(color, 24), red - colorDelta2(channel2(element, 0), green), green, channel2(color, 0) - colorDelta2(channel2(element, 8), green) - colorDelta2(channel2(element, 16), red));
};
var selectColorTransform = (pixels, width, height) => {
  const transformWidth = Math.ceil(width / colorTransformBlockSize);
  const transformHeight = Math.ceil(height / colorTransformBlockSize);
  const elements = new Uint32Array(transformWidth * transformHeight);
  let transformedCost = 0;
  let subtractGreenCost = 0;
  for (let blockY = 0; blockY < transformHeight; blockY += 1) {
    const startY = blockY * colorTransformBlockSize;
    const endY = Math.min(height, startY + colorTransformBlockSize);
    for (let blockX = 0; blockX < transformWidth; blockX += 1) {
      const startX = blockX * colorTransformBlockSize;
      const endX = Math.min(width, startX + colorTransformBlockSize);
      let greenGreen = 0;
      let redRed = 0;
      let greenRed = 0;
      let greenBlue = 0;
      let redBlue = 0;
      for (let y = startY; y < endY; y += 1) {
        for (let x = startX; x < endX; x += 1) {
          const color = pixels[y * width + x] ?? 0;
          const green = signedByte2(channel2(color, 8));
          const red = signedByte2(channel2(color, 16));
          const blue = signedByte2(channel2(color, 0));
          greenGreen += green * green;
          redRed += red * red;
          greenRed += green * red;
          greenBlue += green * blue;
          redBlue += red * blue;
          subtractGreenCost += residualCost(subtractGreen(color));
        }
      }
      const greenToRed = greenGreen === 0 ? 0 : Math.max(-128, Math.min(127, Math.round(32 * greenRed / greenGreen)));
      const determinant = greenGreen * redRed - greenRed * greenRed;
      const greenToBlue = determinant === 0 ? greenGreen === 0 ? 0 : Math.max(-128, Math.min(127, Math.round(32 * greenBlue / greenGreen))) : Math.max(-128, Math.min(127, Math.round(32 * (greenBlue * redRed - redBlue * greenRed) / determinant)));
      const redToBlue = determinant === 0 ? 0 : Math.max(-128, Math.min(127, Math.round(32 * (redBlue * greenGreen - greenBlue * greenRed) / determinant)));
      const element = pack2(255, redToBlue, greenToBlue, greenToRed);
      elements[blockY * transformWidth + blockX] = element;
      for (let y = startY; y < endY; y += 1) {
        for (let x = startX; x < endX; x += 1) {
          transformedCost += residualCost(transformedColor(pixels[y * width + x] ?? 0, element));
        }
      }
    }
  }
  return transformedCost * 5 + elements.length * 60 < subtractGreenCost * 4 ? { elements, width: transformWidth } : void 0;
};
var applyColorTransform = (pixels, width, plan, kernel) => {
  const height = pixels.length / width;
  for (let y = 0; y < height; y += 1) {
    const row = pixels.subarray(y * width, (y + 1) * width);
    if (kernel?.vp8lForwardColor(row, plan.elements, (y >>> colorTransformSizeBits) * plan.width, plan.width, colorTransformSizeBits)) {
      continue;
    }
    for (let x = 0; x < width; x += 1) {
      const element = plan.elements[(y >>> colorTransformSizeBits) * plan.width + (x >>> colorTransformSizeBits)] ?? 0;
      row[x] = transformedColor(row[x] ?? 0, element);
    }
  }
};
var applyNearLossless = (pixels, quality) => {
  if (quality >= 100)
    return;
  const shift = Math.min(5, Math.max(1, Math.ceil((100 - quality) / 20)));
  const step = 1 << shift;
  const half = step >> 1;
  const quantize3 = (value) => Math.min(255, value + half >>> shift << shift);
  for (let index = 0; index < pixels.length; index += 1) {
    const color = pixels[index] ?? 0;
    pixels[index] = pack2(channel2(color, 24), quantize3(channel2(color, 16)), quantize3(channel2(color, 8)), quantize3(channel2(color, 0)));
  }
};
var chooseColorCacheBits = (pixels) => {
  if (pixels.length < 4096)
    return 0;
  const cache8 = new Uint32Array(256);
  const cache9 = new Uint32Array(512);
  const cache10 = new Uint32Array(1024);
  let hits8 = 0;
  let hits9 = 0;
  let hits10 = 0;
  for (let position = 0; position < pixels.length; position += 1) {
    const color = pixels[position] ?? 0;
    const index8 = colorCacheIndex(color, 8);
    const index9 = colorCacheIndex(color, 9);
    const index10 = colorCacheIndex(color, 10);
    if ((cache8[index8] ?? 0) === color)
      hits8 += 1;
    if ((cache9[index9] ?? 0) === color)
      hits9 += 1;
    if ((cache10[index10] ?? 0) === color)
      hits10 += 1;
    cache8[index8] = color;
    cache9[index9] = color;
    cache10[index10] = color;
  }
  let bestBits = 0;
  let bestScore = 0;
  const scores = [hits8 * 16 - 1024, hits9 * 15 - 2048, hits10 * 14 - 4096];
  const bits = [8, 9, 10];
  for (let index = 0; index < 3; index += 1) {
    const score = scores[index] ?? 0;
    if (score > bestScore) {
      bestScore = score;
      bestBits = bits[index] ?? 0;
    }
  }
  return bestBits;
};
var writePrefixTrees = (writer, tables) => {
  writeHuffmanTree(writer, tables.green);
  writeHuffmanTree(writer, tables.red);
  writeHuffmanTree(writer, tables.blue);
  writeHuffmanTree(writer, tables.alpha);
  writeHuffmanTree(writer, tables.distance);
};
var writeMainImage = (writer, pixels, width, deepSearch, spatialBits) => {
  const cacheBits = deepSearch ? chooseColorCacheBits(pixels) : 0;
  writer.writeBits(cacheBits === 0 ? 0 : 1, 1);
  if (cacheBits !== 0)
    writer.writeBits(cacheBits, 4);
  const matches = createMatchTable(pixels.length, deepSearch);
  const collected = collectLz77(pixels, width, cacheBits, matches);
  const histograms = collected.histograms;
  const tables = buildPrefixTables(histograms);
  const map = spatialBits === void 0 ? void 0 : createEntropyMap(pixels, width, pixels.length / width, spatialBits);
  const cacheSize = cacheBits === 0 ? 0 : 1 << cacheBits;
  const spatialHistograms = map ? collectSpatialHistograms(collected.stream, width, cacheSize, map) : void 0;
  const spatialTables = spatialHistograms?.map(buildPrefixTables);
  let useSpatial = false;
  if (map && spatialHistograms && spatialTables) {
    const metadataBits = new BitCounter();
    metadataBits.writeBits(map.bits - 2, 3);
    writeAuxiliaryImage(metadataBits, map.image, map.width);
    let groupedBits = metadataBits.bits;
    for (let index = 0; index < spatialTables.length; index += 1) {
      const groupHistograms = spatialHistograms[index];
      const groupTables = spatialTables[index];
      if (groupHistograms && groupTables) {
        groupedBits += prefixGroupBits(groupHistograms, groupTables);
      }
    }
    useSpatial = groupedBits < prefixGroupBits(histograms, tables);
  }
  writer.writeBits(useSpatial ? 1 : 0, 1);
  if (useSpatial && map && spatialTables) {
    writer.writeBits(map.bits - 2, 3);
    writeAuxiliaryImage(writer, map.image, map.width);
    for (const groupTables of spatialTables)
      writePrefixTrees(writer, groupTables);
    writeStreamTokens(writer, collected.stream, width, (index) => {
      const group = spatialTables[entropyGroup(map, collected.stream.positions[index] ?? 0, width)];
      if (!group)
        throw invalidInput("WebP entropy group is missing");
      return group;
    });
  } else {
    writePrefixTrees(writer, tables);
    writeStreamTokens(writer, collected.stream, width, () => tables);
  }
};
var writeImageBits = (writer, pixels, width, modes, modeWidth, colorTransform2, deepSearch, spatialBits) => {
  writer.writeBits(1, 1);
  writer.writeBits(0, 2);
  writer.writeBits(predictorSizeBits - 2, 3);
  writePredictorImage(writer, modes, modeWidth);
  if (colorTransform2) {
    writer.writeBits(1, 1);
    writer.writeBits(1, 2);
    writer.writeBits(colorTransformSizeBits - 2, 3);
    writeAuxiliaryImage(writer, colorTransform2.elements, colorTransform2.width);
  } else {
    writer.writeBits(1, 1);
    writer.writeBits(2, 2);
  }
  writer.writeBits(0, 1);
  writeMainImage(writer, pixels, width, deepSearch, spatialBits);
};
var encodeImageBits = (pixels, width, modes, modeWidth, colorTransform2, deepSearch, spatialBits) => {
  const writer = new BitWriter();
  writeImageBits(writer, pixels, width, modes, modeWidth, colorTransform2, deepSearch, spatialBits);
  return writer.finish();
};
var encodePaletteImageBits = (encoding, deepSearch, spatialBits) => {
  const writer = new BitWriter();
  writer.writeBits(1, 1);
  writer.writeBits(3, 2);
  writer.writeBits(encoding.size - 1, 8);
  writeAuxiliaryImage(writer, encoding.deltas, encoding.size);
  writer.writeBits(0, 1);
  writeMainImage(writer, encoding.pixels, encoding.width, deepSearch, spatialBits);
  return writer.finish();
};
var uint322 = (data, offset, value) => {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  view.setUint32(offset, value, true);
};
var uint24 = (data, offset, value) => {
  data[offset] = value & 255;
  data[offset + 1] = value >>> 8 & 255;
  data[offset + 2] = value >>> 16 & 255;
};
var channels6 = (format) => {
  if (format === "gray8")
    return 1;
  if (format === "rgb8")
    return 3;
  if (format === "rgba8")
    return 4;
  throw invalidInput(`WebP encoder does not support ${format} pixels`);
};
var writeChunk2 = async (sink, type, data) => {
  const output = new Uint8Array(8 + data.byteLength + (data.byteLength & 1));
  output.set(type);
  uint322(output, 4, data.byteLength);
  output.set(data, 8);
  await sink.write(output);
};
var LosslessWebpEncoder = class {
  #sink;
  #width;
  #height;
  #format;
  #channels;
  #icc;
  #exif;
  #effort;
  #nearLossless;
  #kernel;
  #pixels;
  #previousRow;
  #currentRow;
  #expectedY = 0;
  #finished = false;
  constructor(sink, request, effort, nearLossless, kernel) {
    this.#sink = sink;
    this.#width = request.width;
    this.#height = request.height;
    this.#format = request.pixelFormat;
    this.#channels = channels6(request.pixelFormat);
    this.#icc = request.metadata?.icc;
    this.#exif = request.metadata?.exif;
    this.#effort = effort;
    this.#nearLossless = nearLossless;
    this.#kernel = kernel;
    this.#pixels = new Uint32Array(request.width * request.height);
    this.#previousRow = new Uint32Array(request.width);
    this.#currentRow = new Uint32Array(request.width);
  }
  async write(block) {
    if (this.#finished)
      throw new Error("Cannot write to a finished WebP encoder");
    const pixels = this.#pixels;
    if (!pixels)
      throw new Error("WebP encoder pixel storage was released");
    const rowBytes = this.#width * this.#channels;
    if (block.x !== 0 || block.y !== this.#expectedY || block.width !== this.#width || block.height < 1 || block.y + block.height > this.#height || block.format !== this.#format || block.stride < rowBytes || block.data.byteLength < block.stride * (block.height - 1) + rowBytes) {
      throw invalidInput("WebP encoder requires ordered, full-width pixel blocks");
    }
    for (let row = 0; row < block.height; row += 1) {
      const y = this.#expectedY + row;
      for (let x = 0; x < this.#width; x += 1) {
        const offset = row * block.stride + x * this.#channels;
        const red = block.data[offset] ?? 0;
        const green = this.#channels === 1 ? red : block.data[offset + 1] ?? 0;
        const blue = this.#channels === 1 ? red : block.data[offset + 2] ?? 0;
        const alpha = this.#channels === 4 ? block.data[offset + 3] ?? 0 : 255;
        const color = pack2(alpha, red, green, blue);
        pixels[y * this.#width + x] = color;
      }
    }
    this.#expectedY += block.height;
  }
  async finish() {
    if (this.#finished)
      throw new Error("WebP encoder is already finished");
    this.#finished = true;
    if (this.#expectedY !== this.#height) {
      throw invalidInput(`WebP encoder received ${this.#expectedY} of ${this.#height} rows`);
    }
    const pixels = this.#pixels;
    if (!pixels)
      throw new Error("WebP encoder pixel storage was released");
    applyNearLossless(pixels, this.#nearLossless);
    const spatialBits = this.#effort >= 4 ? this.#effort === 6 ? 4 : 5 : void 0;
    const palette = this.#effort >= 1 ? createPaletteEncoding(pixels, this.#width, this.#height) : void 0;
    const paletteBits = palette ? encodePaletteImageBits(palette, this.#effort >= 3, spatialBits) : void 0;
    if (palette)
      restorePaletteEncoding(pixels, palette);
    const simpleEncoding = this.#effort < 2 || this.#nearLossless === 100 && prefersSimpleEncoding(pixels, this.#width);
    const predictor2 = simpleEncoding ? leftPredictorModes(this.#width, this.#height) : selectPredictorModes(pixels, this.#width, this.#height);
    applyPredictorTransform(pixels, this.#width, predictor2.modes, predictor2.width, this.#previousRow, this.#currentRow, this.#kernel);
    const colorTransform2 = this.#effort >= 3 ? selectColorTransform(pixels, this.#width, this.#height) : void 0;
    const deepSearch = this.#effort >= 2 && !simpleEncoding;
    if (colorTransform2)
      applyColorTransform(pixels, this.#width, colorTransform2, this.#kernel);
    else
      applySubtractGreen(pixels, this.#kernel);
    const predictiveBits = encodeImageBits(pixels, this.#width, predictor2.modes, predictor2.width, colorTransform2, deepSearch, spatialBits);
    const bits = paletteBits && paletteBits.byteLength < predictiveBits.byteLength ? paletteBits : predictiveBits;
    this.#pixels = void 0;
    this.#previousRow = new Uint32Array(0);
    this.#currentRow = new Uint32Array(0);
    const payload = new Uint8Array(5 + bits.byteLength);
    payload[0] = 47;
    uint322(payload, 1, this.#width - 1 | this.#height - 1 << 14 | (this.#format === "rgba8" ? 1 << 28 : 0));
    payload.set(bits, 5);
    const iccBytes = this.#icc ? 8 + this.#icc.byteLength + (this.#icc.byteLength & 1) : 0;
    const exifBytes = this.#exif ? 8 + this.#exif.byteLength + (this.#exif.byteLength & 1) : 0;
    const extended = this.#icc !== void 0 || this.#exif !== void 0;
    const bodyLength = 4 + (extended ? 18 + iccBytes : 0) + 8 + payload.byteLength + (payload.byteLength & 1) + exifBytes;
    const header = new Uint8Array(12 + (extended ? 18 : 0));
    header.set([82, 73, 70, 70], 0);
    uint322(header, 4, bodyLength);
    header.set([87, 69, 66, 80], 8);
    if (extended) {
      header.set([86, 80, 56, 88], 12);
      uint322(header, 16, 10);
      header[20] = (this.#icc ? 32 : 0) | (this.#format === "rgba8" ? 16 : 0) | (this.#exif ? 8 : 0);
      uint24(header, 24, this.#width - 1);
      uint24(header, 27, this.#height - 1);
    }
    await this.#sink.write(header);
    if (this.#icc)
      await writeChunk2(this.#sink, Uint8Array.of(73, 67, 67, 80), this.#icc);
    await writeChunk2(this.#sink, Uint8Array.of(86, 80, 56, 76), payload);
    if (this.#exif)
      await writeChunk2(this.#sink, Uint8Array.of(69, 88, 73, 70), this.#exif);
  }
  async abort() {
    this.#finished = true;
    this.#pixels = void 0;
    this.#previousRow = new Uint32Array(0);
    this.#currentRow = new Uint32Array(0);
  }
};
var isRecord3 = (value) => typeof value === "object" && value !== null;
var createLosslessWebpEncoder = async (sink, request, kernel) => {
  if (!Number.isSafeInteger(request.width) || !Number.isSafeInteger(request.height) || request.width < 1 || request.height < 1 || request.width > 16384 || request.height > 16384) {
    throw invalidInput(`Invalid lossless WebP output dimensions: ${request.width}x${request.height}`);
  }
  if (!isRecord3(request.options) || request.options.lossless !== true) {
    throw invalidInput("Lossless WebP encoding requires lossless: true");
  }
  const effort = request.options.effort ?? 4;
  if (typeof effort !== "number" || !Number.isInteger(effort) || effort < 0 || effort > 6) {
    throw invalidInput("WebP effort must be an integer from 0 to 6");
  }
  const nearLossless = request.options.nearLossless ?? 100;
  if (typeof nearLossless !== "number" || !Number.isInteger(nearLossless) || nearLossless < 0 || nearLossless > 100) {
    throw invalidInput("WebP nearLossless must be an integer from 0 to 100");
  }
  channels6(request.pixelFormat);
  const icc = request.metadata?.icc;
  if (icc && iccColorSpace(icc) !== "rgb") {
    throw invalidInput("Preserved ICC profile does not match WebP RGB output pixels");
  }
  return new LosslessWebpEncoder(sink, request, effort, nearLossless, kernel);
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/vp8-tables.js
var base64Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
var decodeBase642 = (encoded) => {
  const output = new Uint8Array(Math.floor(encoded.length * 3 / 4));
  let accumulator = 0;
  let bits = 0;
  let offset = 0;
  for (const character of encoded) {
    if (character === "=")
      break;
    const value = base64Alphabet.indexOf(character);
    if (value < 0)
      continue;
    accumulator = accumulator * 64 + value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output[offset] = accumulator >>> bits & 255;
      offset += 1;
      accumulator &= (1 << bits) - 1;
    }
  }
  return output.subarray(0, offset);
};
var keyframeBlockModeProbabilities = decodeBase642("53gwWXNxeJhwmLNAfqp2LkZfr0WPUFVSSJtnODoKq9q9EQ2YkEcKJqvVkCIachoRoyzDFQqteRhQwxo+LEBVqi43E4igIc5HPxQIcnLQDAniUSgLYLZUHRAkhrdZiWJlaqWUSLtkgp1vIEtQQmanY0o+KOqAKTUJsvGNGghraE8MG9n/VxEHSisakkmmMRedQSZpoDM0H3OAV0RHLHIzD7oXLykObra3FRHCQi0ZZsW9FxIWWFiTliouLcTNK2G3dVUmI7M9JzXIVxoVK+irOCIzaHJmHV1NazYgGjMBUSsfJxxVqzqlWmJAIhZ0zhciK6ZJRBlqFkCrJOFyIhMVZoS8EEx8PhJOX1U5MjAzwWUjn9dvWS5vPJQfrNvkFRJvcHFNVbP/JnhyKCoBxPXRChltZFAIK5oBMxpHWCsdjKbVJSuaPT8em0MtRAHRjk5OEP+AIsWrKSgFZtO3BAHdMzIRqNHAFxlSfWIqWGhVda9SX1Q1WYBkcWUtS097LzOAUasBOREFR2Y5NSkxcxUCCmb/phcGJiENeTlJGgFVKQpDik1uWi9yZR0QClWAZcQaORIKZmbVIhQrdRQPJKOARAEaih8kqxumJizlQ1c6qVJzGjuzPztatDumXUmaKCgVdI/RIievOS4WGIABNhElLw8QtyLfMS23LhEhtwZiDyC3QSBJcxyAF4DNKAMJczPAEgbfVyUJcztNQBUvaDcs2gk2NYLiQFpGzSgpFxo5NjlwuAUpJqbVHiIahZh0CiCGSyAMM8D/oCszJxM13RpyIEn/HwlB6gIPAXZJWB8jQ2ZVN7pVOBUXbzvNLSXANyZGfElmASJiZj1HJSI1H/PARTxHJkl3HN4lRC2AIgEvC/WrPhETRpJVNz5GSw8JCUD/uHcQJSslmmSjVaABPwlciBxAIMlVVgYcBUD/GfgBOAgRhIn/N3SAOg8UUoc5GnkopDIfiZqFGSPaM2csg4N7HwaeVihAh5TgLbeAFhoRg/CaDgHRUwwNNsD/RC8cLRAVW0DeBwHFOBUnmzyKF2bVVRpVVYCAIJKrEgsHP5CrBAT2IxsKkq6rDBqAvlAjY7RQfjYtVX4vV7AzKRQgZUuAi3aSdIBVOCkPsOxVJQk+kiQTHqv/YRsURx4Rd3b/ERKKZSY8ijdGKxqOii09PtsBUbxAICkUdZeOFBWjcBMMPcOAMAQY");
var coefficientUpdateProbabilities = decodeBase642("////////////////////////////////////////////sPb////////////f8fz///////////n9/f////////////T8///////////q/v7///////////3///////////////b+///////////v/f7///////////7//v////////////j+///////////7//7///////////////////////////3+///////////7/v7///////////7//v////////////79//7////////6//7//v////////7/////////////////////////////////////////////////////////2f/////////////h/PH9///+/////+r68fr9//3+//////7////////////f/v7//////////+79/v7///////////j+///////////5/v////////////////////////////3////////////3/v////////////////////////////3+///////////8//////////////////////////////7+///////////9//////////////////////////////79///////////6//////////////7/////////////////////////////////////////////////////////uvv6///////////q+/T+//////////v78/3+//7///////3+///////////s/f7///////////v9/f7+//////////7+///////////+/v7///////////////////////////7////////////+/v////////////7////////////////////////////+////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////+P/////////////6/vz+//////////j++f3///////////39///////////2/f3///////////z++/7+//////////78///////////4/v3///////////3//v7///////////v+///////////1+/7///////////39/v////////////v9///////////8/f7////////////+//////////////z////////////5//7//////////////v/////////////9///////////6///////////////////////////////////////////+////////////////////////////");
var defaultCoefficientProbabilities = decodeBase642("gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA/Yj+/+TbgICAgIC9gfL/49X/24CAgGp+4/zW0f//gICAAWL4/+zi//+AgIC1he7+3er/moCAgE6GyvfGtP/bgICAAbn5//P/gICAgIC4lvf/7OCAgICAgE1u2P/s5oCAgICAAWX7//H/gICAgICqi/H87NH//4CAgCV0xPPk////gICAAcz+//X/gICAgIDPoPr/7oCAgICAgGZn5//Tq4CAgICAAZj8//D/gICAgICxh/P/6uGAgICAgFCB0//C4ICAgICAAQH/gICAgICAgID2Af+AgICAgICAgP+AgICAgICAgICAxiPt38G7oqCRmz6DLcbdrLDcnfzdAUQvktCVp92i/9+AAZXx/93g//+AgIC4jer93tz/x4CAgFFjtfKwvvnK//+AAYHo/dbF8sT//4BjedL6ycb/yoCAgBdbo/Kqu/fS//+AAcj2/+r/gICAgIBtsvH/5/X//4CAgCyCyf3NwP//gICAAYTv+9vR/6WAgIBeiOH72r7//4CAgBZkrvW6of/HgICAAbb5/+jrgICAgIB8j/H/4+qAgICAgCNNtfvB0//NgICAAZ33/+zn//+AgIB5jev/4eP//4CAgC1jvPvD2f/ggICAAQH7/9X/gICAgIDLAfj//4CAgICAgIkBsf/g/4CAgICA/Qn4+8/Q/8CAgICvDeDzwbn5xv//gEkRq92hs+yn/+qAAV/3/dS3//+AgIDvWvT609H//4CAgJtNw/i8w///gICAARjv+9rb/82AgIDJM9v/xLqAgICAgEUuvu/J2v/kgICAAb/7//+AgICAgIDfpfn/1f+AgICAgI18+P//gICAgICAARD4//+AgICAgIC+JOb/7P+AgICAgJUB/4CAgICAgICAAeL/gICAgICAgID3wP+AgICAgICAgPCA/4CAgICAgICAAYb8//+AgICAgIDVPvr//4CAgICAgDdd/4CAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAyhjV67q/3KDwr/9+Jrboqbjkrv+7gD0uituXsvCq/9iAAXDm+se/95///4CmbeT809f/roCAgCdNouistPWy//+AATTc9sbH+dz//4B8Sr/zt8H63f//gBhHgtuaqvO2//+AAbbh+dvw/+CAgICVluL82M3/q4CAgBxsqvK3wv7f//+AAVHm/MzL/8CAgIB7ZtH3vMT/6YCAgBRfmfOkrf/LgICAAd74/9jVgICAgICor/b8683//4CAgC901//T1P//gICAAXns/dTW//+AgICNVNX8ycr/24CAgCpQoPCiuf/NgICAAQH/gICAgICAgID0Af+AgICAgICAgO4B/4CAgICAgICA");

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/vp8.js
var DC = 0;
var VERTICAL = 1;
var HORIZONTAL = 2;
var TRUE_MOTION = 3;
var BLOCK = 4;
var keyframeYModeTree = Int8Array.of(-BLOCK, 2, 4, 6, -DC, -VERTICAL, -HORIZONTAL, -TRUE_MOTION);
var uvModeTree = Int8Array.of(-DC, 2, -VERTICAL, 4, -HORIZONTAL, -TRUE_MOTION);
var blockModeTree = Int8Array.of(-0, 2, -1, 4, -2, 6, 8, 12, -3, 10, -5, -6, -4, 14, -7, 16, -8, -9);
var keyframeYModeProbabilities = Uint8Array.of(145, 156, 163, 128);
var keyframeUvModeProbabilities = Uint8Array.of(142, 114, 183);
var coefficientBands = Uint8Array.of(0, 1, 2, 3, 6, 4, 5, 6, 6, 6, 6, 6, 6, 6, 6, 7);
var zigzag = Uint8Array.of(0, 1, 4, 8, 5, 2, 3, 6, 9, 12, 13, 10, 7, 11, 14, 15);
var leftContextIndex = Uint8Array.of(0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8);
var aboveContextIndex = Uint8Array.of(0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 4, 5, 4, 5, 6, 7, 6, 7, 8);
var vp8DcQuantizers = new Uint16Array([
  4,
  5,
  6,
  7,
  8,
  9,
  10,
  10,
  11,
  12,
  13,
  14,
  15,
  16,
  17,
  17,
  18,
  19,
  20,
  20,
  21,
  21,
  22,
  22,
  23,
  23,
  24,
  25,
  25,
  26,
  27,
  28,
  29,
  30,
  31,
  32,
  33,
  34,
  35,
  36,
  37,
  37,
  38,
  39,
  40,
  41,
  42,
  43,
  44,
  45,
  46,
  46,
  47,
  48,
  49,
  50,
  51,
  52,
  53,
  54,
  55,
  56,
  57,
  58,
  59,
  60,
  61,
  62,
  63,
  64,
  65,
  66,
  67,
  68,
  69,
  70,
  71,
  72,
  73,
  74,
  75,
  76,
  76,
  77,
  78,
  79,
  80,
  81,
  82,
  83,
  84,
  85,
  86,
  87,
  88,
  89,
  91,
  93,
  95,
  96,
  98,
  100,
  101,
  102,
  104,
  106,
  108,
  110,
  112,
  114,
  116,
  118,
  122,
  124,
  126,
  128,
  130,
  132,
  134,
  136,
  138,
  140,
  143,
  145,
  148,
  151,
  154,
  157
]);
var vp8AcQuantizers = new Uint16Array([
  4,
  5,
  6,
  7,
  8,
  9,
  10,
  11,
  12,
  13,
  14,
  15,
  16,
  17,
  18,
  19,
  20,
  21,
  22,
  23,
  24,
  25,
  26,
  27,
  28,
  29,
  30,
  31,
  32,
  33,
  34,
  35,
  36,
  37,
  38,
  39,
  40,
  41,
  42,
  43,
  44,
  45,
  46,
  47,
  48,
  49,
  50,
  51,
  52,
  53,
  54,
  55,
  56,
  57,
  58,
  60,
  62,
  64,
  66,
  68,
  70,
  72,
  74,
  76,
  78,
  80,
  82,
  84,
  86,
  88,
  90,
  92,
  94,
  96,
  98,
  100,
  102,
  104,
  106,
  108,
  110,
  112,
  114,
  116,
  119,
  122,
  125,
  128,
  131,
  134,
  137,
  140,
  143,
  146,
  149,
  152,
  155,
  158,
  161,
  164,
  167,
  170,
  173,
  177,
  181,
  185,
  189,
  193,
  197,
  201,
  205,
  209,
  213,
  217,
  221,
  225,
  229,
  234,
  239,
  245,
  249,
  254,
  259,
  264,
  269,
  274,
  279,
  284
]);
var BooleanDecoder = class {
  #data;
  #end;
  #offset;
  #range = 255;
  #value;
  #bitCount = 0;
  constructor(data, offset, length) {
    if (length < 0 || offset < 0 || offset + length > data.byteLength) {
      throw truncatedInput("VP8 boolean partition is truncated");
    }
    this.#data = data;
    this.#offset = offset + 2;
    this.#end = offset + length;
    this.#value = (data[offset] ?? 0) << 8 | (data[offset + 1] ?? 0);
  }
  bit(probability = 128) {
    const split = 1 + ((this.#range - 1) * probability >> 8);
    const boundary = split << 8;
    let result = 0;
    if (this.#value >= boundary) {
      result = 1;
      this.#range -= split;
      this.#value -= boundary;
    } else
      this.#range = split;
    while (this.#range < 128) {
      this.#value <<= 1;
      this.#range <<= 1;
      this.#bitCount += 1;
      if (this.#bitCount === 8) {
        this.#bitCount = 0;
        this.#value |= this.#offset < this.#end ? this.#data[this.#offset] ?? 0 : 0;
        this.#offset += 1;
      }
    }
    return result;
  }
  uint(bits) {
    let value = 0;
    for (let bit = bits - 1; bit >= 0; bit -= 1)
      value |= this.bit() << bit;
    return value;
  }
  signed(bits) {
    const value = this.uint(bits);
    return this.bit() === 1 ? -value : value;
  }
};
var readTree = (decoder, tree, probabilities, probabilityOffset2 = 0) => {
  let index = 0;
  while (true) {
    const next = tree[index + decoder.bit(probabilities[probabilityOffset2 + (index >> 1)] ?? 128)];
    if (next === void 0)
      throw invalidInput("VP8 probability tree is invalid");
    if (next <= 0)
      return -next;
    index = next;
  }
};
var maybeSigned = (decoder, bits) => decoder.bit() === 1 ? decoder.signed(bits) : 0;
var parseSegmentation = (decoder) => {
  const enabled = decoder.bit() === 1;
  const quantizers = new Int16Array(4);
  const filterLevels = new Int16Array(4);
  const treeProbabilities = new Uint8Array([255, 255, 255]);
  if (!enabled) {
    return {
      enabled,
      updateMap: false,
      absolute: false,
      quantizers,
      filterLevels,
      treeProbabilities
    };
  }
  const updateMap = decoder.bit() === 1;
  const updateData = decoder.bit() === 1;
  let absolute = false;
  if (updateData) {
    absolute = decoder.bit() === 1;
    for (let index = 0; index < 4; index += 1)
      quantizers[index] = maybeSigned(decoder, 7);
    for (let index = 0; index < 4; index += 1)
      filterLevels[index] = maybeSigned(decoder, 6);
  }
  if (updateMap) {
    for (let index = 0; index < 3; index += 1) {
      treeProbabilities[index] = decoder.bit() === 1 ? decoder.uint(8) : 255;
    }
  }
  return { enabled, updateMap, absolute, quantizers, filterLevels, treeProbabilities };
};
var parseLoopFilter = (decoder) => {
  const simple = decoder.bit() === 1;
  const level = decoder.uint(6);
  const sharpness = decoder.uint(3);
  const deltaEnabled = decoder.bit() === 1;
  const referenceDeltas = new Int16Array(4);
  const modeDeltas = new Int16Array(4);
  if (deltaEnabled && decoder.bit() === 1) {
    for (let index = 0; index < 4; index += 1)
      referenceDeltas[index] = maybeSigned(decoder, 6);
    for (let index = 0; index < 4; index += 1)
      modeDeltas[index] = maybeSigned(decoder, 6);
  }
  return { simple, level, sharpness, deltaEnabled, referenceDeltas, modeDeltas };
};
var parseQuantization = (decoder) => ({
  index: decoder.uint(7),
  y1Dc: maybeSigned(decoder, 4),
  y2Dc: maybeSigned(decoder, 4),
  y2Ac: maybeSigned(decoder, 4),
  uvDc: maybeSigned(decoder, 4),
  uvAc: maybeSigned(decoder, 4)
});
var clampQuantizer = (value) => Math.max(0, Math.min(127, value));
var factorSet = (segment, segmentation, quant) => {
  const segmentValue = segmentation.quantizers[segment] ?? 0;
  const index = segmentation.enabled ? segmentation.absolute ? segmentValue : quant.index + segmentValue : quant.index;
  const dc = (delta) => vp8DcQuantizers[clampQuantizer(index + delta)] ?? 4;
  const ac = (delta = 0) => vp8AcQuantizers[clampQuantizer(index + delta)] ?? 4;
  return {
    y1: [dc(quant.y1Dc), ac()],
    y2: [dc(quant.y2Dc) * 2, Math.max(8, Math.trunc(ac(quant.y2Ac) * 155 / 100))],
    uv: [Math.min(132, dc(quant.uvDc)), ac(quant.uvAc)]
  };
};
var macroblock = () => ({
  yMode: DC,
  uvMode: DC,
  modes: new Int8Array(16),
  segment: 0,
  skip: false,
  hasCoefficients: false
});
var macroToBlockMode = (block, position) => {
  if (block.yMode === BLOCK)
    return block.modes[position] ?? 0;
  if (block.yMode === TRUE_MOTION)
    return 1;
  if (block.yMode === VERTICAL)
    return 2;
  if (block.yMode === HORIZONTAL)
    return 3;
  return 0;
};
var decodeModeRow = (decoder, columns, above, segmentation, skipEnabled, skipProbability) => {
  const currentRow = [];
  let left = macroblock();
  for (let column = 0; column < columns; column += 1) {
    const current = macroblock();
    if (segmentation.updateMap) {
      current.segment = decoder.bit(segmentation.treeProbabilities[0]) === 1 ? 2 + decoder.bit(segmentation.treeProbabilities[2]) : decoder.bit(segmentation.treeProbabilities[1]);
    }
    if (skipEnabled)
      current.skip = decoder.bit(skipProbability) === 1;
    current.yMode = readTree(decoder, keyframeYModeTree, keyframeYModeProbabilities);
    const aboveMacroblock = above[column] ?? macroblock();
    if (current.yMode === BLOCK) {
      for (let block = 0; block < 16; block += 1) {
        const aboveMode = block < 4 ? macroToBlockMode(aboveMacroblock, block + 12) : current.modes[block - 4] ?? 0;
        const leftMode = (block & 3) === 0 ? macroToBlockMode(left, block + 3) : current.modes[block - 1] ?? 0;
        current.modes[block] = readTree(decoder, blockModeTree, keyframeBlockModeProbabilities, (aboveMode * 10 + leftMode) * 9);
      }
    }
    current.uvMode = readTree(decoder, uvModeTree, keyframeUvModeProbabilities);
    currentRow.push(current);
    above[column] = current;
    left = current;
  }
  return currentRow;
};
var probabilityIndex = (type, coefficient, context) => ((type * 8 + (coefficientBands[coefficient] ?? 0)) * 3 + context) * 11;
var extraBits = [
  { base: 5, probabilities: [159] },
  { base: 7, probabilities: [145, 165] },
  { base: 11, probabilities: [140, 148, 173] },
  { base: 19, probabilities: [135, 140, 155, 176] },
  { base: 35, probabilities: [130, 134, 141, 157, 180] },
  { base: 67, probabilities: [129, 130, 133, 140, 153, 177, 196, 230, 243, 254, 254] }
];
var readMagnitude = (decoder, probabilities, offset) => {
  if (decoder.bit(probabilities[offset + 3]) === 0) {
    if (decoder.bit(probabilities[offset + 4]) === 0)
      return 2;
    return decoder.bit(probabilities[offset + 5]) === 0 ? 3 : 4;
  }
  let category = 0;
  if (decoder.bit(probabilities[offset + 6]) === 0) {
    category = decoder.bit(probabilities[offset + 7]) === 0 ? 0 : 1;
  } else if (decoder.bit(probabilities[offset + 8]) === 0) {
    category = decoder.bit(probabilities[offset + 9]) === 0 ? 2 : 3;
  } else
    category = decoder.bit(probabilities[offset + 10]) === 0 ? 4 : 5;
  const extra = extraBits[category];
  if (!extra)
    throw invalidInput("VP8 coefficient category is invalid");
  let value = extra.base;
  for (let bit = extra.probabilities.length - 1; bit >= 0; bit -= 1) {
    value += decoder.bit(extra.probabilities[bit]) << bit;
  }
  return value;
};
var decodeCoefficientBlock = (decoder, probabilities, type, context, factors, output, outputOffset) => {
  const first = type === 0 ? 1 : 0;
  let coefficient = first;
  let nextContext = context;
  let nonzero = false;
  let checkEnd = true;
  while (coefficient < 16) {
    const offset = probabilityIndex(type, coefficient, nextContext);
    if (checkEnd && decoder.bit(probabilities[offset]) === 0)
      break;
    if (decoder.bit(probabilities[offset + 1]) === 0) {
      coefficient += 1;
      nextContext = 0;
      checkEnd = false;
      continue;
    }
    const magnitude = decoder.bit(probabilities[offset + 2]) === 0 ? 1 : readMagnitude(decoder, probabilities, offset);
    const signed = decoder.bit() === 1 ? -magnitude : magnitude;
    output[outputOffset + (zigzag[coefficient] ?? 0)] = signed * factors[coefficient === 0 ? 0 : 1];
    nonzero = true;
    nextContext = magnitude === 1 ? 1 : 2;
    checkEnd = true;
    coefficient += 1;
  }
  return nonzero;
};
var decodeMacroblockCoefficients = (decoder, probabilities, block, factors, left, above, coefficients2) => {
  coefficients2.fill(0);
  const blockMode = block.yMode === BLOCK;
  const count = blockMode ? 24 : 25;
  for (let iteration = 0; iteration < count; iteration += 1) {
    const index = blockMode ? iteration : iteration === 0 ? 24 : iteration - 1;
    const type = index === 24 ? 1 : index >= 16 ? 2 : block.yMode === BLOCK ? 3 : 0;
    const factor = type === 1 ? factors.y2 : type === 2 ? factors.uv : factors.y1;
    const leftIndex = leftContextIndex[index] ?? 0;
    const aboveIndex = aboveContextIndex[index] ?? 0;
    const nonzero = decodeCoefficientBlock(decoder, probabilities, type, (left[leftIndex] ?? 0) + (above[aboveIndex] ?? 0), factor, coefficients2, index * 16);
    left[leftIndex] = nonzero ? 1 : 0;
    above[aboveIndex] = nonzero ? 1 : 0;
    block.hasCoefficients ||= nonzero;
  }
};
var createPlane = (width, height) => {
  const stride = width + 6;
  return { data: new Uint8Array((height + 2) * stride), stride, origin: stride + 1 };
};
var fixLeft = (plane, offset, size, row, mode) => {
  if (mode === DC && row > 0) {
    for (let index = 0; index < size; index += 1) {
      plane.data[offset - 1 + index * plane.stride] = plane.data[offset - plane.stride + index] ?? 0;
    }
    return;
  }
  for (let index = -1; index < size; index += 1) {
    plane.data[offset - 1 + index * plane.stride] = 129;
  }
};
var fixAbove = (plane, offset, size, column, mode) => {
  if (mode === DC && column > 0) {
    for (let index = 0; index < size; index += 1) {
      plane.data[offset - plane.stride + index] = plane.data[offset - 1 + index * plane.stride] ?? 0;
    }
  } else
    plane.data.fill(127, offset - plane.stride - 1, offset - plane.stride + size);
  plane.data.fill(127, offset - plane.stride + size, offset - plane.stride + size + 4);
};
var clampByte2 = (value) => value < 0 ? 0 : value > 255 ? 255 : value;
var average2 = (a, b) => a + b + 1 >> 1;
var average3 = (a, b, c) => a + 2 * b + c + 2 >> 2;
var predictSquare = (plane, offset, size, mode) => {
  let dc = 0;
  if (mode === DC) {
    for (let index = 0; index < size; index += 1) {
      dc += plane.data[offset - plane.stride + index] ?? 0;
      dc += plane.data[offset - 1 + index * plane.stride] ?? 0;
    }
    dc = dc + size >> (size === 16 ? 5 : size === 8 ? 4 : 3);
  }
  const topLeft = plane.data[offset - plane.stride - 1] ?? 0;
  for (let y = 0; y < size; y += 1) {
    const left = plane.data[offset - 1 + y * plane.stride] ?? 0;
    for (let x = 0; x < size; x += 1) {
      const above = plane.data[offset - plane.stride + x] ?? 0;
      plane.data[offset + y * plane.stride + x] = mode === VERTICAL ? above : mode === HORIZONTAL ? left : mode === TRUE_MOTION ? clampByte2(left + above - topLeft) : dc;
    }
  }
};
var writePredictRow = (data, row, a, b, c, d) => {
  data[row] = a;
  data[row + 1] = b;
  data[row + 2] = c;
  data[row + 3] = d;
};
var predictBlock = (plane, offset, mode) => {
  if (mode <= 1) {
    predictSquare(plane, offset, 4, mode === 1 ? TRUE_MOTION : DC);
    return;
  }
  const data = plane.data;
  const stride = plane.stride;
  const above = offset - stride;
  const t0 = data[above] ?? 0;
  const t1 = data[above + 1] ?? 0;
  const t2 = data[above + 2] ?? 0;
  const t3 = data[above + 3] ?? 0;
  const t4 = data[above + 4] ?? 0;
  const t5 = data[above + 5] ?? 0;
  const t6 = data[above + 6] ?? 0;
  const t7 = data[above + 7] ?? 0;
  const l0 = data[offset - 1] ?? 0;
  const l1 = data[offset - 1 + stride] ?? 0;
  const l2 = data[offset - 1 + stride * 2] ?? 0;
  const l3 = data[offset - 1 + stride * 3] ?? 0;
  const corner = data[above - 1] ?? 0;
  const row0 = offset;
  const row1 = offset + stride;
  const row2 = offset + stride * 2;
  const row3 = offset + stride * 3;
  if (mode === 2) {
    const c0 = average3(corner, t0, t1);
    const c1 = average3(t0, t1, t2);
    const c2 = average3(t1, t2, t3);
    const c3 = average3(t2, t3, t4);
    writePredictRow(data, row0, c0, c1, c2, c3);
    writePredictRow(data, row1, c0, c1, c2, c3);
    writePredictRow(data, row2, c0, c1, c2, c3);
    writePredictRow(data, row3, c0, c1, c2, c3);
    return;
  }
  if (mode === 3) {
    const c0 = average3(corner, l0, l1);
    const c1 = average3(l0, l1, l2);
    const c2 = average3(l1, l2, l3);
    const c3 = average3(l2, l3, l3);
    writePredictRow(data, row0, c0, c0, c0, c0);
    writePredictRow(data, row1, c1, c1, c1, c1);
    writePredictRow(data, row2, c2, c2, c2, c2);
    writePredictRow(data, row3, c3, c3, c3, c3);
    return;
  }
  if (mode === 4) {
    const a01 = average3(t0, t1, t2);
    const a12 = average3(t1, t2, t3);
    const a23 = average3(t2, t3, t4);
    const a34 = average3(t3, t4, t5);
    const a45 = average3(t4, t5, t6);
    const a56 = average3(t5, t6, t7);
    const a67 = average3(t6, t7, t7);
    writePredictRow(data, row0, a01, a12, a23, a34);
    writePredictRow(data, row1, a12, a23, a34, a45);
    writePredictRow(data, row2, a23, a34, a45, a56);
    writePredictRow(data, row3, a34, a45, a56, a67);
    return;
  }
  if (mode === 7) {
    writePredictRow(data, row0, average2(t0, t1), average2(t1, t2), average2(t2, t3), average2(t3, t4));
    writePredictRow(data, row1, average3(t0, t1, t2), average3(t1, t2, t3), average3(t2, t3, t4), average3(t3, t4, t5));
    writePredictRow(data, row2, average2(t1, t2), average2(t2, t3), average2(t3, t4), average3(t4, t5, t6));
    writePredictRow(data, row3, average3(t1, t2, t3), average3(t2, t3, t4), average3(t3, t4, t5), average3(t5, t6, t7));
    return;
  }
  if (mode === 5) {
    writePredictRow(data, row0, average3(l0, corner, t0), average3(corner, t0, t1), average3(t0, t1, t2), average3(t1, t2, t3));
    writePredictRow(data, row1, average3(l1, l0, corner), average3(l0, corner, t0), average3(corner, t0, t1), average3(t0, t1, t2));
    writePredictRow(data, row2, average3(l2, l1, l0), average3(l1, l0, corner), average3(l0, corner, t0), average3(corner, t0, t1));
    writePredictRow(data, row3, average3(l3, l2, l1), average3(l2, l1, l0), average3(l1, l0, corner), average3(l0, corner, t0));
    return;
  }
  if (mode === 6) {
    const a0 = average2(corner, t0);
    const a1 = average2(t0, t1);
    const a2 = average2(t1, t2);
    const a3 = average2(t2, t3);
    const b0 = average3(l0, corner, t0);
    const b1 = average3(corner, t0, t1);
    const b2 = average3(t0, t1, t2);
    writePredictRow(data, row0, a0, a1, a2, a3);
    writePredictRow(data, row1, b0, b1, b2, average3(t1, t2, t3));
    writePredictRow(data, row2, average3(l1, l0, corner), a0, a1, a2);
    writePredictRow(data, row3, average3(l2, l1, l0), b0, b1, b2);
    return;
  }
  if (mode === 8) {
    const a0 = average2(l0, corner);
    const a1 = average3(l0, corner, t0);
    const b0 = average2(l1, l0);
    const b1 = average3(l1, l0, corner);
    const c0 = average2(l2, l1);
    const c1 = average3(l2, l1, l0);
    writePredictRow(data, row0, a0, a1, average3(corner, t0, t1), average3(t0, t1, t2));
    writePredictRow(data, row1, b0, b1, a0, a1);
    writePredictRow(data, row2, c0, c1, b0, b1);
    writePredictRow(data, row3, average2(l3, l2), average3(l3, l2, l1), c0, c1);
    return;
  }
  writePredictRow(data, row0, average2(l0, l1), average3(l0, l1, l2), average2(l1, l2), average3(l1, l2, l3));
  writePredictRow(data, row1, average2(l1, l2), average3(l1, l2, l3), average2(l2, l3), average3(l2, l3, l3));
  writePredictRow(data, row2, average2(l2, l3), average3(l2, l3, l3), average2(l3, l3), average3(l3, l3, l3));
  writePredictRow(data, row3, average2(l3, l3), average3(l3, l3, l3), average2(l3, l3), average3(l3, l3, l3));
};
var walsh = (input2, offset, temporary, output) => {
  for (let x = 0; x < 4; x += 1) {
    const a = (input2[offset + x] ?? 0) + (input2[offset + 12 + x] ?? 0);
    const b = (input2[offset + 4 + x] ?? 0) + (input2[offset + 8 + x] ?? 0);
    const c = (input2[offset + 4 + x] ?? 0) - (input2[offset + 8 + x] ?? 0);
    const d = (input2[offset + x] ?? 0) - (input2[offset + 12 + x] ?? 0);
    temporary[x] = a + b;
    temporary[4 + x] = c + d;
    temporary[8 + x] = a - b;
    temporary[12 + x] = d - c;
  }
  for (let y = 0; y < 4; y += 1) {
    const offsetY = y * 4;
    const a = (temporary[offsetY] ?? 0) + (temporary[offsetY + 3] ?? 0);
    const b = (temporary[offsetY + 1] ?? 0) + (temporary[offsetY + 2] ?? 0);
    const c = (temporary[offsetY + 1] ?? 0) - (temporary[offsetY + 2] ?? 0);
    const d = (temporary[offsetY] ?? 0) - (temporary[offsetY + 3] ?? 0);
    output[offsetY] = a + b + 3 >> 3;
    output[offsetY + 1] = c + d + 3 >> 3;
    output[offsetY + 2] = a - b + 3 >> 3;
    output[offsetY + 3] = d - c + 3 >> 3;
  }
};
var inverseDctAdd = (plane, offset, coefficients2, coefficientOffset2, temporary) => {
  for (let x = 0; x < 4; x += 1) {
    const a = (coefficients2[coefficientOffset2 + x] ?? 0) + (coefficients2[coefficientOffset2 + 8 + x] ?? 0);
    const b = (coefficients2[coefficientOffset2 + x] ?? 0) - (coefficients2[coefficientOffset2 + 8 + x] ?? 0);
    const one = coefficients2[coefficientOffset2 + 4 + x] ?? 0;
    const three = coefficients2[coefficientOffset2 + 12 + x] ?? 0;
    const c = (one * 35468 >> 16) - three - (three * 20091 >> 16);
    const d = one + (one * 20091 >> 16) + (three * 35468 >> 16);
    temporary[x] = a + d;
    temporary[12 + x] = a - d;
    temporary[4 + x] = b + c;
    temporary[8 + x] = b - c;
  }
  for (let y = 0; y < 4; y += 1) {
    const row = y * 4;
    const a = (temporary[row] ?? 0) + (temporary[row + 2] ?? 0);
    const b = (temporary[row] ?? 0) - (temporary[row + 2] ?? 0);
    const one = temporary[row + 1] ?? 0;
    const three = temporary[row + 3] ?? 0;
    const c = (one * 35468 >> 16) - three - (three * 20091 >> 16);
    const d = one + (one * 20091 >> 16) + (three * 35468 >> 16);
    const pixel = offset + y * plane.stride;
    plane.data[pixel] = clampByte2((plane.data[pixel] ?? 0) + (a + d + 4 >> 3));
    plane.data[pixel + 1] = clampByte2((plane.data[pixel + 1] ?? 0) + (b + c + 4 >> 3));
    plane.data[pixel + 2] = clampByte2((plane.data[pixel + 2] ?? 0) + (b - c + 4 >> 3));
    plane.data[pixel + 3] = clampByte2((plane.data[pixel + 3] ?? 0) + (a - d + 4 >> 3));
  }
};
var reconstruct = (yPlane, uPlane, vPlane, row, column, block, coefficients2, rightEdge, inverseDctTemporary, walshTemporary, walshOutput) => {
  const yOffset = yPlane.origin + row * 16 * yPlane.stride + column * 16;
  const uOffset = uPlane.origin + row * 8 * uPlane.stride + column * 8;
  const vOffset = vPlane.origin + row * 8 * vPlane.stride + column * 8;
  if (column === 0) {
    fixLeft(yPlane, yOffset, 16, row, block.yMode);
    fixLeft(uPlane, uOffset, 8, row, block.uvMode);
    fixLeft(vPlane, vOffset, 8, row, block.uvMode);
  }
  if (row === 0) {
    fixAbove(yPlane, yOffset, 16, column, block.yMode);
    fixAbove(uPlane, uOffset, 8, column, block.uvMode);
    fixAbove(vPlane, vOffset, 8, column, block.uvMode);
  }
  if (block.yMode === BLOCK) {
    const aboveRight = yOffset - yPlane.stride + 16;
    if (rightEdge) {
      yPlane.data.fill(yPlane.data[aboveRight - 1] ?? 127, aboveRight, aboveRight + 4);
    }
    for (const y of [3, 7, 11]) {
      yPlane.data.copyWithin(yOffset + y * yPlane.stride + 16, aboveRight, aboveRight + 4);
    }
    for (let index = 0; index < 16; index += 1) {
      const offset = yOffset + (index >> 2) * 4 * yPlane.stride + (index & 3) * 4;
      predictBlock(yPlane, offset, block.modes[index] ?? 0);
      inverseDctAdd(yPlane, offset, coefficients2, index * 16, inverseDctTemporary);
    }
  } else {
    walsh(coefficients2, 24 * 16, walshTemporary, walshOutput);
    predictSquare(yPlane, yOffset, 16, block.yMode);
    for (let index = 0; index < 16; index += 1) {
      coefficients2[index * 16] = walshOutput[index] ?? 0;
      inverseDctAdd(yPlane, yOffset + (index >> 2) * 4 * yPlane.stride + (index & 3) * 4, coefficients2, index * 16, inverseDctTemporary);
    }
  }
  predictSquare(uPlane, uOffset, 8, block.uvMode);
  predictSquare(vPlane, vOffset, 8, block.uvMode);
  for (let index = 0; index < 4; index += 1) {
    const local = (index >> 1) * 4 * uPlane.stride + (index & 1) * 4;
    inverseDctAdd(uPlane, uOffset + local, coefficients2, (16 + index) * 16, inverseDctTemporary);
    inverseDctAdd(vPlane, vOffset + local, coefficients2, (20 + index) * 16, inverseDctTemporary);
  }
};
var saturateInt8 = (value) => value < -128 ? -128 : value > 127 ? 127 : value;
var simpleFilterThreshold = (plane, offset, step, limit) => {
  const p1 = plane.data[offset - 2 * step] ?? 0;
  const p0 = plane.data[offset - step] ?? 0;
  const q0 = plane.data[offset] ?? 0;
  const q1 = plane.data[offset + step] ?? 0;
  return Math.abs(p0 - q0) * 2 + (Math.abs(p1 - q1) >> 1) <= limit;
};
var filterCommon = (plane, offset, step, outerTaps) => {
  const p1Offset = offset - 2 * step;
  const p0Offset = offset - step;
  const q0Offset = offset;
  const q1Offset = offset + step;
  const p1 = plane.data[p1Offset] ?? 0;
  const p0 = plane.data[p0Offset] ?? 0;
  const q0 = plane.data[q0Offset] ?? 0;
  const q1 = plane.data[q1Offset] ?? 0;
  let adjustment = 3 * (q0 - p0);
  if (outerTaps)
    adjustment += saturateInt8(p1 - q1);
  adjustment = saturateInt8(adjustment);
  const first = Math.min(127, adjustment + 4) >> 3;
  const second = Math.min(127, adjustment + 3) >> 3;
  plane.data[p0Offset] = clampByte2(p0 + second);
  plane.data[q0Offset] = clampByte2(q0 - first);
  if (!outerTaps) {
    const outer = first + 1 >> 1;
    plane.data[p1Offset] = clampByte2(p1 + outer);
    plane.data[q1Offset] = clampByte2(q1 - outer);
  }
};
var filterNormalEdge = (plane, offset, step, advance, length, edgeLimit, interiorLimit, varianceThreshold, macroblockEdge) => {
  const data = plane.data;
  const simpleLimit = edgeLimit * 2 + interiorLimit;
  for (let index = 0; index < length; index += 1) {
    const pixel = offset + index * advance;
    const p3 = data[pixel - 4 * step] ?? 0;
    const p2 = data[pixel - 3 * step] ?? 0;
    const p1 = data[pixel - 2 * step] ?? 0;
    const p0 = data[pixel - step] ?? 0;
    const q0 = data[pixel] ?? 0;
    const q1 = data[pixel + step] ?? 0;
    const q2 = data[pixel + 2 * step] ?? 0;
    const q3 = data[pixel + 3 * step] ?? 0;
    if (Math.abs(p0 - q0) * 2 + (Math.abs(p1 - q1) >> 1) > simpleLimit)
      continue;
    if (Math.abs(p3 - p2) > interiorLimit || Math.abs(p2 - p1) > interiorLimit || Math.abs(p1 - p0) > interiorLimit || Math.abs(q0 - q1) > interiorLimit || Math.abs(q1 - q2) > interiorLimit || Math.abs(q2 - q3) > interiorLimit) {
      continue;
    }
    const highVariance = Math.abs(p1 - p0) > varianceThreshold || Math.abs(q1 - q0) > varianceThreshold;
    if (macroblockEdge && !highVariance) {
      const weight = saturateInt8(saturateInt8(p1 - q1) + 3 * (q0 - p0));
      const adjust27 = 27 * weight + 63 >> 7;
      const adjust18 = 18 * weight + 63 >> 7;
      const adjust9 = 9 * weight + 63 >> 7;
      data[pixel - step] = clampByte2(p0 + adjust27);
      data[pixel] = clampByte2(q0 - adjust27);
      data[pixel - 2 * step] = clampByte2(p1 + adjust18);
      data[pixel + step] = clampByte2(q1 - adjust18);
      data[pixel - 3 * step] = clampByte2(p2 + adjust9);
      data[pixel + 2 * step] = clampByte2(q2 - adjust9);
      continue;
    }
    let adjustment = 3 * (q0 - p0);
    const outerTaps = highVariance || macroblockEdge;
    if (outerTaps)
      adjustment += saturateInt8(p1 - q1);
    adjustment = saturateInt8(adjustment);
    const first = Math.min(127, adjustment + 4) >> 3;
    const second = Math.min(127, adjustment + 3) >> 3;
    data[pixel - step] = clampByte2(p0 + second);
    data[pixel] = clampByte2(q0 - first);
    if (!outerTaps) {
      const outer = first + 1 >> 1;
      data[pixel - 2 * step] = clampByte2(p1 + outer);
      data[pixel + step] = clampByte2(q1 - outer);
    }
  }
};
var filterSimpleEdge = (plane, offset, step, advance, length, limit) => {
  for (let index = 0; index < length; index += 1) {
    const pixel = offset + index * advance;
    if (simpleFilterThreshold(plane, pixel, step, limit))
      filterCommon(plane, pixel, step, true);
  }
};
var loopFilterParameters = (block, segmentation, filter) => {
  let level = filter.level;
  if (segmentation.enabled) {
    const segmentLevel = segmentation.filterLevels[block.segment] ?? 0;
    level = segmentation.absolute ? segmentLevel : level + segmentLevel;
  }
  level = Math.max(0, Math.min(63, level));
  if (filter.deltaEnabled) {
    level += filter.referenceDeltas[0] ?? 0;
    if (block.yMode === BLOCK)
      level += filter.modeDeltas[0] ?? 0;
  }
  level = Math.max(0, Math.min(63, level));
  let interior = level;
  if (filter.sharpness > 0) {
    interior >>= filter.sharpness > 4 ? 2 : 1;
    interior = Math.min(interior, 9 - filter.sharpness);
  }
  interior = Math.max(1, interior);
  const variance = Number(level >= 15) + Number(level >= 40);
  return [level, interior, variance];
};
var applyLoopFilterRow = (yPlane, uPlane, vPlane, blocks, planeRow, imageRow, segmentation, filter) => {
  if (filter.level === 0 && !segmentation.enabled)
    return;
  for (let column = 0; column < blocks.length; column += 1) {
    const block = blocks[column];
    if (!block)
      continue;
    const [level, interior, variance] = loopFilterParameters(block, segmentation, filter);
    if (level === 0)
      continue;
    const y = yPlane.origin + planeRow * 16 * yPlane.stride + column * 16;
    const u = uPlane.origin + planeRow * 8 * uPlane.stride + column * 8;
    const v = vPlane.origin + planeRow * 8 * vPlane.stride + column * 8;
    const subblocks = block.hasCoefficients || block.yMode === BLOCK;
    if (filter.simple) {
      const macroblockLimit = (level + 2) * 2 + interior;
      const subblockLimit = level * 2 + interior;
      if (column > 0)
        filterSimpleEdge(yPlane, y, 1, yPlane.stride, 16, macroblockLimit);
      if (subblocks) {
        for (const edge of [4, 8, 12]) {
          filterSimpleEdge(yPlane, y + edge, 1, yPlane.stride, 16, subblockLimit);
        }
      }
      if (imageRow > 0)
        filterSimpleEdge(yPlane, y, yPlane.stride, 1, 16, macroblockLimit);
      if (subblocks) {
        for (const edge of [4, 8, 12]) {
          filterSimpleEdge(yPlane, y + edge * yPlane.stride, yPlane.stride, 1, 16, subblockLimit);
        }
      }
      continue;
    }
    if (column > 0) {
      filterNormalEdge(yPlane, y, 1, yPlane.stride, 16, level + 2, interior, variance, true);
      filterNormalEdge(uPlane, u, 1, uPlane.stride, 8, level + 2, interior, variance, true);
      filterNormalEdge(vPlane, v, 1, vPlane.stride, 8, level + 2, interior, variance, true);
    }
    if (subblocks) {
      for (const edge of [4, 8, 12]) {
        filterNormalEdge(yPlane, y + edge, 1, yPlane.stride, 16, level, interior, variance, false);
      }
      filterNormalEdge(uPlane, u + 4, 1, uPlane.stride, 8, level, interior, variance, false);
      filterNormalEdge(vPlane, v + 4, 1, vPlane.stride, 8, level, interior, variance, false);
    }
    if (imageRow > 0) {
      filterNormalEdge(yPlane, y, yPlane.stride, 1, 16, level + 2, interior, variance, true);
      filterNormalEdge(uPlane, u, uPlane.stride, 1, 8, level + 2, interior, variance, true);
      filterNormalEdge(vPlane, v, vPlane.stride, 1, 8, level + 2, interior, variance, true);
    }
    if (subblocks) {
      for (const edge of [4, 8, 12]) {
        filterNormalEdge(yPlane, y + edge * yPlane.stride, yPlane.stride, 1, 16, level, interior, variance, false);
      }
      filterNormalEdge(uPlane, u + 4 * uPlane.stride, uPlane.stride, 1, 8, level, interior, variance, false);
      filterNormalEdge(vPlane, v + 4 * vPlane.stride, vPlane.stride, 1, 8, level, interior, variance, false);
    }
  }
};
var yuvToArgb = (y, u, v) => {
  const luminance = 76283 * Math.max(0, y - 16);
  const blue = clampByte2(luminance + 132252 * (u - 128) + 32768 >> 16);
  const green = clampByte2(luminance - 25624 * (u - 128) - 53281 * (v - 128) + 32768 >> 16);
  const red = clampByte2(luminance + 104595 * (v - 128) + 32768 >> 16);
  return (4278190080 | red << 16 | green << 8 | blue) >>> 0;
};
var uint242 = (data, offset) => (data[offset] ?? 0) | (data[offset + 1] ?? 0) << 8 | (data[offset + 2] ?? 0) << 16;
var physicalRowOffset = (plane, pixelRow) => plane.origin - 1 + pixelRow * plane.stride;
var copyPlaneMacroblockRow = (plane, rowHeight) => {
  const target = physicalRowOffset(plane, 0);
  const source = physicalRowOffset(plane, rowHeight);
  plane.data.copyWithin(target, source, source + rowHeight * plane.stride);
};
var savePlaneRow = (plane, pixelRow) => {
  const offset = physicalRowOffset(plane, pixelRow);
  return plane.data.slice(offset, offset + plane.stride);
};
var restorePlaneRow = (plane, pixelRow, row) => {
  plane.data.set(row, physicalRowOffset(plane, pixelRow));
};
var convertVp8Rows = (yPlane, uPlane, vPlane, width, height, kernel) => {
  const chromaWidth = Math.ceil(width / 2);
  const chromaHeight = Math.ceil(height / 2);
  const accelerated = kernel?.vp8ToArgb(yPlane.data.subarray(yPlane.origin, yPlane.origin + (height - 1) * yPlane.stride + width), yPlane.stride, uPlane.data.subarray(uPlane.origin, uPlane.origin + (chromaHeight - 1) * uPlane.stride + chromaWidth), uPlane.stride, vPlane.data.subarray(vPlane.origin, vPlane.origin + (chromaHeight - 1) * vPlane.stride + chromaWidth), vPlane.stride, width, height);
  if (accelerated)
    return accelerated;
  const pixels = new Uint32Array(width * height);
  const yData = yPlane.data;
  const uData = uPlane.data;
  const vData = vPlane.data;
  let pixelOffset = 0;
  for (let y = 0; y < height; y += 1) {
    const yOffset = yPlane.origin + y * yPlane.stride;
    const uvOffset = uPlane.origin + (y >> 1) * uPlane.stride;
    const vvOffset = vPlane.origin + (y >> 1) * vPlane.stride;
    let x = 0;
    for (; x + 1 < width; x += 2) {
      const chromaOffset = x >> 1;
      const u = uData[uvOffset + chromaOffset] ?? 0;
      const v = vData[vvOffset + chromaOffset] ?? 0;
      pixels[pixelOffset + x] = yuvToArgb(yData[yOffset + x] ?? 0, u, v);
      pixels[pixelOffset + x + 1] = yuvToArgb(yData[yOffset + x + 1] ?? 0, u, v);
    }
    if (x < width) {
      const chromaOffset = x >> 1;
      pixels[pixelOffset + x] = yuvToArgb(yData[yOffset + x] ?? 0, uData[uvOffset + chromaOffset] ?? 0, vData[vvOffset + chromaOffset] ?? 0);
    }
    pixelOffset += width;
  }
  return pixels;
};
var decodeVp8 = (data, offset, length, validateDimensions, kernel) => {
  if (length < 10 || offset < 0 || offset + length > data.byteLength) {
    throw truncatedInput("VP8 key frame is truncated");
  }
  const tag = uint242(data, offset);
  if ((tag & 1) !== 0)
    throw unsupportedOperation("WebP VP8 interframes are unsupported");
  const version = tag >>> 1 & 7;
  if (version > 3)
    throw unsupportedOperation(`VP8 bitstream version ${version} is unsupported`);
  const firstPartitionLength = tag >>> 5;
  const firstPartitionOffset = offset + 10;
  if (firstPartitionOffset + firstPartitionLength > offset + length) {
    throw truncatedInput("VP8 first partition is truncated");
  }
  const width = ((data[offset + 6] ?? 0) | (data[offset + 7] ?? 0) << 8) & 16383;
  const height = ((data[offset + 8] ?? 0) | (data[offset + 9] ?? 0) << 8) & 16383;
  validateDimensions(width, height);
  return {
    width,
    height,
    *rows() {
      const header = new BooleanDecoder(data, firstPartitionOffset, firstPartitionLength);
      if (header.uint(2) !== 0)
        throw unsupportedOperation("VP8 reserved color-space bits are unsupported");
      const segmentation = parseSegmentation(header);
      const loopFilter = parseLoopFilter(header);
      const partitionCount = 1 << header.uint(2);
      const quantization = parseQuantization(header);
      header.bit();
      const probabilities = defaultCoefficientProbabilities.slice();
      for (let index = 0; index < probabilities.length; index += 1) {
        if (header.bit(coefficientUpdateProbabilities[index]) === 1)
          probabilities[index] = header.uint(8);
      }
      const skipEnabled = header.bit() === 1;
      const skipProbability = skipEnabled ? header.uint(8) : 0;
      const macroblockRows = Math.ceil(height / 16);
      const columns = Math.ceil(width / 16);
      const modeAbove = Array.from({ length: columns }, macroblock);
      const sizeTableOffset = firstPartitionOffset + firstPartitionLength;
      const tokenOffset = sizeTableOffset + 3 * (partitionCount - 1);
      if (tokenOffset > offset + length)
        throw truncatedInput("VP8 token partition table is truncated");
      const tokenDecoders = [];
      let currentOffset = tokenOffset;
      for (let index = 0; index < partitionCount; index += 1) {
        const partitionLength = index + 1 < partitionCount ? uint242(data, sizeTableOffset + index * 3) : offset + length - currentOffset;
        if (currentOffset + partitionLength > offset + length) {
          throw truncatedInput("VP8 token partition is truncated");
        }
        tokenDecoders.push(new BooleanDecoder(data, currentOffset, partitionLength));
        currentOffset += partitionLength;
      }
      const yPlane = createPlane(columns * 16, 32);
      const uPlane = createPlane(columns * 8, 16);
      const vPlane = createPlane(columns * 8, 16);
      const aboveContexts = Array.from({ length: columns }, () => new Int8Array(9));
      const inverseDctTemporary = new Int32Array(16);
      const walshTemporary = new Int32Array(16);
      const walshOutput = new Int32Array(16);
      const coefficients2 = new Int32Array(25 * 16);
      const factors = Array.from({ length: 4 }, (_, segment) => factorSet(segment, segmentation, quantization));
      let unfilteredYAbove;
      let unfilteredUAbove;
      let unfilteredVAbove;
      for (let row = 0; row < macroblockRows; row += 1) {
        const planeRow = row === 0 ? 0 : 1;
        let filteredYAbove;
        let filteredUAbove;
        let filteredVAbove;
        if (row > 0) {
          filteredYAbove = savePlaneRow(yPlane, 15);
          filteredUAbove = savePlaneRow(uPlane, 7);
          filteredVAbove = savePlaneRow(vPlane, 7);
          if (!unfilteredYAbove || !unfilteredUAbove || !unfilteredVAbove) {
            throw invalidInput("VP8 predictor row is missing");
          }
          restorePlaneRow(yPlane, 15, unfilteredYAbove);
          restorePlaneRow(uPlane, 7, unfilteredUAbove);
          restorePlaneRow(vPlane, 7, unfilteredVAbove);
        }
        const blocks = decodeModeRow(header, columns, modeAbove, segmentation, skipEnabled, skipProbability);
        const leftContext = new Int8Array(9);
        const tokenDecoder = tokenDecoders[row % partitionCount];
        if (!tokenDecoder)
          throw invalidInput("VP8 token partition is missing");
        for (let column = 0; column < columns; column += 1) {
          const block = blocks[column];
          const aboveContext = aboveContexts[column];
          if (!block || !aboveContext)
            throw invalidInput("VP8 macroblock state is missing");
          if (block.skip) {
            coefficients2.fill(0);
            leftContext.fill(0, 0, 8);
            aboveContext.fill(0, 0, 8);
            if (block.yMode !== BLOCK) {
              leftContext[8] = 0;
              aboveContext[8] = 0;
            }
          } else {
            decodeMacroblockCoefficients(tokenDecoder, probabilities, block, factors[block.segment] ?? factorSet(0, segmentation, quantization), leftContext, aboveContext, coefficients2);
          }
          reconstruct(yPlane, uPlane, vPlane, planeRow, column, block, coefficients2, column + 1 === columns, inverseDctTemporary, walshTemporary, walshOutput);
        }
        unfilteredYAbove = savePlaneRow(yPlane, planeRow * 16 + 15);
        unfilteredUAbove = savePlaneRow(uPlane, planeRow * 8 + 7);
        unfilteredVAbove = savePlaneRow(vPlane, planeRow * 8 + 7);
        if (row > 0) {
          if (!filteredYAbove || !filteredUAbove || !filteredVAbove) {
            throw invalidInput("VP8 filtered row is missing");
          }
          restorePlaneRow(yPlane, 15, filteredYAbove);
          restorePlaneRow(uPlane, 7, filteredUAbove);
          restorePlaneRow(vPlane, 7, filteredVAbove);
        }
        applyLoopFilterRow(yPlane, uPlane, vPlane, blocks, planeRow, row, segmentation, loopFilter);
        if (row > 0) {
          const outputY2 = (row - 1) * 16;
          const outputHeight2 = Math.min(16, height - outputY2);
          yield {
            y: outputY2,
            height: outputHeight2,
            pixels: convertVp8Rows(yPlane, uPlane, vPlane, width, outputHeight2, kernel)
          };
          copyPlaneMacroblockRow(yPlane, 16);
          copyPlaneMacroblockRow(uPlane, 8);
          copyPlaneMacroblockRow(vPlane, 8);
        }
      }
      const outputY = (macroblockRows - 1) * 16;
      const outputHeight = height - outputY;
      yield {
        y: outputY,
        height: outputHeight,
        pixels: convertVp8Rows(yPlane, uPlane, vPlane, width, outputHeight, kernel)
      };
    }
  };
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/webp-lossy-encode.js
var yModeProbabilities = Uint8Array.of(145, 156, 163, 128);
var uvModeProbabilities = Uint8Array.of(142, 114, 183);
var bands = Uint8Array.of(0, 1, 2, 3, 6, 4, 5, 6, 6, 6, 6, 6, 6, 6, 6, 7);
var zigzag2 = Uint8Array.of(0, 1, 4, 8, 5, 2, 3, 6, 9, 12, 13, 10, 7, 11, 14, 15);
var leftIndexes = Uint8Array.of(0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7);
var aboveIndexes = Uint8Array.of(0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 4, 5, 4, 5, 6, 7, 6, 7);
var BooleanEncoder = class {
  #bytes = new Uint8Array(4096);
  #length = 0;
  #range = 255;
  #bottom = 0;
  #bitCount = 24;
  bit(value, probability = 128) {
    const split = 1 + ((this.#range - 1) * probability >> 8);
    if (value !== 0) {
      this.#bottom = this.#bottom + split >>> 0;
      this.#range -= split;
    } else
      this.#range = split;
    while (this.#range < 128) {
      this.#range <<= 1;
      if ((this.#bottom & 2147483648) !== 0)
        this.#carry();
      this.#bottom = this.#bottom << 1 >>> 0;
      this.#bitCount -= 1;
      if (this.#bitCount === 0) {
        this.#append(this.#bottom >>> 24);
        this.#bottom &= 16777215;
        this.#bitCount = 8;
      }
    }
  }
  uint(value, bits) {
    for (let bit = bits - 1; bit >= 0; bit -= 1)
      this.bit(value >>> bit & 1);
  }
  finish() {
    let count = this.#bitCount;
    let value = this.#bottom;
    if ((value & 2 ** (32 - count)) !== 0)
      this.#carry();
    value = value << (count & 7) >>> 0;
    count >>= 3;
    while (--count >= 0)
      value = value << 8 >>> 0;
    for (let index = 0; index < 4; index += 1) {
      this.#append(value >>> 24);
      value = value << 8 >>> 0;
    }
    return this.#bytes.slice(0, this.#length);
  }
  #carry() {
    let index = this.#length - 1;
    while (index >= 0 && this.#bytes[index] === 255) {
      this.#bytes[index] = 0;
      index -= 1;
    }
    if (index < 0)
      throw invalidInput("VP8 boolean encoder carry underflow");
    this.#bytes[index] = (this.#bytes[index] ?? 0) + 1;
  }
  #append(value) {
    if (this.#length === this.#bytes.length) {
      const grown = new Uint8Array(this.#bytes.length * 2);
      grown.set(this.#bytes);
      this.#bytes = grown;
    }
    this.#bytes[this.#length] = value;
    this.#length += 1;
  }
};
var probabilityOffset = (type, coefficient, context) => ((type * 8 + (bands[coefficient] ?? 0)) * 3 + context) * 11;
var categories = [
  { base: 5, probabilities: [159] },
  { base: 7, probabilities: [145, 165] },
  { base: 11, probabilities: [140, 148, 173] },
  { base: 19, probabilities: [135, 140, 155, 176] },
  { base: 35, probabilities: [130, 134, 141, 157, 180] },
  { base: 67, probabilities: [129, 130, 133, 140, 153, 177, 196, 230, 243, 254, 254] }
];
var writeMagnitude = (encoder, probabilities, offset, magnitude) => {
  if (magnitude === 1) {
    encoder.bit(0, probabilities[offset + 2]);
    return;
  }
  encoder.bit(1, probabilities[offset + 2]);
  if (magnitude <= 4) {
    encoder.bit(0, probabilities[offset + 3]);
    encoder.bit(Number(magnitude !== 2), probabilities[offset + 4]);
    if (magnitude !== 2)
      encoder.bit(Number(magnitude === 4), probabilities[offset + 5]);
    return;
  }
  encoder.bit(1, probabilities[offset + 3]);
  const category = magnitude <= 6 ? 0 : magnitude <= 10 ? 1 : magnitude <= 18 ? 2 : magnitude <= 34 ? 3 : magnitude <= 66 ? 4 : 5;
  encoder.bit(Number(category >= 2), probabilities[offset + 6]);
  if (category < 2)
    encoder.bit(category, probabilities[offset + 7]);
  else {
    encoder.bit(Number(category >= 4), probabilities[offset + 8]);
    if (category < 4)
      encoder.bit(category - 2, probabilities[offset + 9]);
    else
      encoder.bit(category - 4, probabilities[offset + 10]);
  }
  const descriptor = categories[category];
  if (!descriptor)
    throw invalidInput("VP8 coefficient category is invalid");
  const extra = magnitude - descriptor.base;
  for (let bit = descriptor.probabilities.length - 1; bit >= 0; bit -= 1) {
    encoder.bit(extra >>> bit & 1, descriptor.probabilities[bit]);
  }
};
var writeCoefficientBlock = (encoder, probabilities, coefficients2, coefficientOffset2, type, context) => {
  let coefficient = 0;
  let nextContext = context;
  let checkEnd = true;
  let hasNonzero = false;
  while (coefficient < 16) {
    const offset = probabilityOffset(type, coefficient, nextContext);
    let nextNonzero = coefficient;
    while (nextNonzero < 16 && (coefficients2[coefficientOffset2 + (zigzag2[nextNonzero] ?? 0)] ?? 0) === 0) {
      nextNonzero += 1;
    }
    if (checkEnd) {
      encoder.bit(Number(nextNonzero < 16), probabilities[offset]);
      if (nextNonzero === 16)
        return hasNonzero;
    }
    const value = coefficients2[coefficientOffset2 + (zigzag2[coefficient] ?? 0)] ?? 0;
    if (value === 0) {
      encoder.bit(0, probabilities[offset + 1]);
      coefficient += 1;
      nextContext = 0;
      checkEnd = false;
      continue;
    }
    encoder.bit(1, probabilities[offset + 1]);
    hasNonzero = true;
    const magnitude = Math.abs(value);
    writeMagnitude(encoder, probabilities, offset, magnitude);
    encoder.bit(Number(value < 0));
    coefficient += 1;
    nextContext = magnitude === 1 ? 1 : 2;
    checkEnd = true;
  }
  return hasNonzero;
};
var clampByte3 = (value) => Math.max(0, Math.min(255, value));
var forwardDct = (residual, temporary, output) => {
  for (let row = 0; row < 4; row += 1) {
    const offset = row * 4;
    const a = (residual[offset] ?? 0) + (residual[offset + 3] ?? 0) << 3;
    const b = (residual[offset + 1] ?? 0) + (residual[offset + 2] ?? 0) << 3;
    const c = (residual[offset + 1] ?? 0) - (residual[offset + 2] ?? 0) << 3;
    const d = (residual[offset] ?? 0) - (residual[offset + 3] ?? 0) << 3;
    temporary[offset] = a + b;
    temporary[offset + 2] = a - b;
    temporary[offset + 1] = c * 2217 + d * 5352 + 14500 >> 12;
    temporary[offset + 3] = d * 2217 - c * 5352 + 7500 >> 12;
  }
  for (let column = 0; column < 4; column += 1) {
    const a = (temporary[column] ?? 0) + (temporary[12 + column] ?? 0);
    const b = (temporary[4 + column] ?? 0) + (temporary[8 + column] ?? 0);
    const c = (temporary[4 + column] ?? 0) - (temporary[8 + column] ?? 0);
    const d = (temporary[column] ?? 0) - (temporary[12 + column] ?? 0);
    output[column] = a + b + 7 >> 4;
    output[8 + column] = a - b + 7 >> 4;
    output[4 + column] = (c * 2217 + d * 5352 + 12e3 >> 16) + Number(d !== 0);
    output[12 + column] = d * 2217 - c * 5352 + 51e3 >> 16;
  }
};
var quantize2 = (input2, dc, ac, output, outputOffset) => {
  for (let index = 0; index < 16; index += 1) {
    const value = input2[index] ?? 0;
    const factor = index === 0 ? dc : ac;
    const magnitude = Math.min(2114, Math.floor((Math.abs(value) + factor / 2) / factor));
    output[outputOffset + index] = value < 0 ? -magnitude : magnitude;
  }
};
var createPlane2 = (width, height) => {
  const stride = width + 2;
  return { data: new Uint8Array((height + 2) * stride), stride, origin: stride + 1 };
};
var padPlane = (source, sourceWidth, sourceHeight, paddedWidth, paddedHeight) => {
  if (sourceWidth === paddedWidth && sourceHeight === paddedHeight)
    return source;
  const padded = new Uint8Array(paddedWidth * paddedHeight);
  for (let y = 0; y < paddedHeight; y += 1) {
    const sourceY = y < sourceHeight ? y : sourceHeight - 1;
    const sourceRow = sourceY * sourceWidth;
    const paddedRow = y * paddedWidth;
    padded.set(source.subarray(sourceRow, sourceRow + sourceWidth), paddedRow);
    if (paddedWidth > sourceWidth) {
      padded.fill(source[sourceRow + sourceWidth - 1] ?? 0, paddedRow + sourceWidth, paddedRow + paddedWidth);
    }
  }
  return padded;
};
var finalizeChroma = (source, width, height, chromaWidth, chromaHeight) => {
  const bytes = new Uint8Array(chromaWidth * chromaHeight);
  if ((width & 1) === 0 && (height & 1) === 0) {
    const pixels = chromaWidth * chromaHeight;
    for (let index = 0; index < pixels; index += 1) {
      bytes[index] = (source[index] ?? 0) + 2 >> 2;
    }
    return bytes;
  }
  for (let y = 0; y < chromaHeight; y += 1) {
    const row = y * chromaWidth;
    const yCount = y * 2 + 1 < height ? 2 : 1;
    for (let x = 0; x < chromaWidth; x += 1) {
      const count = (x * 2 + 1 < width ? 2 : 1) * yCount;
      bytes[row + x] = Math.round((source[row + x] ?? 0) / count);
    }
  }
  return bytes;
};
var prepareEdges = (plane, offset, size, row, column) => {
  if (column === 0) {
    for (let index = -1; index < size; index += 1)
      plane.data[offset - 1 + index * plane.stride] = 129;
  }
  if (row === 0)
    plane.data.fill(127, offset - plane.stride - 1, offset - plane.stride + size);
};
var predictDc4 = (plane, offset) => {
  const data = plane.data;
  const stride = plane.stride;
  const top = offset - stride;
  return (data[top] ?? 0) + (data[top + 1] ?? 0) + (data[top + 2] ?? 0) + (data[top + 3] ?? 0) + (data[offset - 1] ?? 0) + (data[offset - 1 + stride] ?? 0) + (data[offset - 1 + stride * 2] ?? 0) + (data[offset - 1 + stride * 3] ?? 0) + 4 >> 3;
};
var reconstructCoefficients = (coefficients2, coefficientOffset2, dc, ac, output) => {
  output[0] = (coefficients2[coefficientOffset2] ?? 0) * dc;
  for (let index = 1; index < 16; index += 1) {
    output[index] = (coefficients2[coefficientOffset2 + index] ?? 0) * ac;
  }
};
var addPredictedInverseVp8Block = (data, stride, offset, coefficients2, temporary, predictor2) => {
  for (let x = 0; x < 4; x += 1) {
    const top = coefficients2[x] ?? 0;
    const mid = coefficients2[8 + x] ?? 0;
    const one = coefficients2[4 + x] ?? 0;
    const three = coefficients2[12 + x] ?? 0;
    const c = (one * 35468 >> 16) - three - (three * 20091 >> 16);
    const d = one + (one * 20091 >> 16) + (three * 35468 >> 16);
    temporary[x] = top + mid + d;
    temporary[12 + x] = top + mid - d;
    temporary[4 + x] = top - mid + c;
    temporary[8 + x] = top - mid - c;
  }
  for (let y = 0; y < 4; y += 1) {
    const row = y * 4;
    const a = (temporary[row] ?? 0) + (temporary[row + 2] ?? 0);
    const b = (temporary[row] ?? 0) - (temporary[row + 2] ?? 0);
    const one = temporary[row + 1] ?? 0;
    const three = temporary[row + 3] ?? 0;
    const c = (one * 35468 >> 16) - three - (three * 20091 >> 16);
    const d = one + (one * 20091 >> 16) + (three * 35468 >> 16);
    const pixel = offset + y * stride;
    data[pixel] = clampByte3(predictor2 + (a + d + 4 >> 3));
    data[pixel + 1] = clampByte3(predictor2 + (b + c + 4 >> 3));
    data[pixel + 2] = clampByte3(predictor2 + (b - c + 4 >> 3));
    data[pixel + 3] = clampByte3(predictor2 + (a - d + 4 >> 3));
  }
};
var predictChromaDc = (plane, offset, row, column) => {
  const size = 8;
  let total = 0;
  if (row > 0) {
    for (let index = 0; index < size; index += 1) {
      total += plane.data[offset - plane.stride + index] ?? 0;
    }
  }
  if (column > 0) {
    for (let index = 0; index < size; index += 1) {
      total += plane.data[offset - 1 + index * plane.stride] ?? 0;
    }
  }
  return row === 0 && column === 0 ? 128 : total + (row > 0 && column > 0 ? size : size >> 1) >> (row > 0 && column > 0 ? 4 : 3);
};
var encodeVp8 = (width, height, ySource, uSource, vSource, quality) => {
  const columns = Math.ceil(width / 16);
  const rows2 = Math.ceil(height / 16);
  const chromaWidth = Math.ceil(width / 2);
  const chromaHeight = Math.ceil(height / 2);
  const q = Math.round((100 - quality) * 127 / 99);
  const yDc = vp8DcQuantizers[q] ?? 4;
  const yAc = vp8AcQuantizers[q] ?? 4;
  const uvDc = Math.min(132, yDc);
  const uvAc = yAc;
  const header = new BooleanEncoder();
  header.uint(0, 2);
  header.bit(0);
  header.bit(0);
  header.uint(0, 6);
  header.uint(0, 3);
  header.bit(0);
  header.uint(0, 2);
  header.uint(q, 7);
  for (let index = 0; index < 5; index += 1)
    header.bit(0);
  header.bit(0);
  for (let index = 0; index < coefficientUpdateProbabilities.length; index += 1) {
    header.bit(0, coefficientUpdateProbabilities[index]);
  }
  header.bit(0);
  for (let row = 0; row < rows2; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      header.bit(0, yModeProbabilities[0]);
      for (let block = 0; block < 16; block += 1) {
        header.bit(0, keyframeBlockModeProbabilities[0]);
      }
      header.bit(0, uvModeProbabilities[0]);
    }
  }
  const tokens = new BooleanEncoder();
  const probabilities = defaultCoefficientProbabilities;
  const yPlane = createPlane2(columns * 16, rows2 * 16);
  const uPlane = createPlane2(columns * 8, rows2 * 8);
  const vPlane = createPlane2(columns * 8, rows2 * 8);
  const above = Array.from({ length: columns }, () => new Int8Array(8));
  const coefficients2 = new Int32Array(24 * 16);
  const residual = new Int16Array(16);
  const dctTemporary = new Int32Array(16);
  const transformed = new Int32Array(16);
  const reconstructed = new Int32Array(16);
  const paddedYWidth = columns * 16;
  const paddedYHeight = rows2 * 16;
  const paddedCWidth = columns * 8;
  const paddedCHeight = rows2 * 8;
  const yPadded = padPlane(ySource, width, height, paddedYWidth, paddedYHeight);
  const uPadded = padPlane(uSource, chromaWidth, chromaHeight, paddedCWidth, paddedCHeight);
  const vPadded = padPlane(vSource, chromaWidth, chromaHeight, paddedCWidth, paddedCHeight);
  for (let row = 0; row < rows2; row += 1) {
    const left = new Int8Array(8);
    for (let column = 0; column < columns; column += 1) {
      const aboveContext = above[column] ?? new Int8Array(8);
      const yOffset = yPlane.origin + row * 16 * yPlane.stride + column * 16;
      prepareEdges(yPlane, yOffset, 16, row, column);
      for (let block = 0; block < 16; block += 1) {
        const blockX = column * 16 + (block & 3) * 4;
        const blockY = row * 16 + (block >> 2) * 4;
        const output2 = yOffset + (block >> 2) * 4 * yPlane.stride + (block & 3) * 4;
        const predictor2 = predictDc4(yPlane, output2);
        const sampleRow = blockY * paddedYWidth + blockX;
        residual[0] = (yPadded[sampleRow] ?? 0) - predictor2;
        residual[1] = (yPadded[sampleRow + 1] ?? 0) - predictor2;
        residual[2] = (yPadded[sampleRow + 2] ?? 0) - predictor2;
        residual[3] = (yPadded[sampleRow + 3] ?? 0) - predictor2;
        residual[4] = (yPadded[sampleRow + paddedYWidth] ?? 0) - predictor2;
        residual[5] = (yPadded[sampleRow + paddedYWidth + 1] ?? 0) - predictor2;
        residual[6] = (yPadded[sampleRow + paddedYWidth + 2] ?? 0) - predictor2;
        residual[7] = (yPadded[sampleRow + paddedYWidth + 3] ?? 0) - predictor2;
        residual[8] = (yPadded[sampleRow + paddedYWidth * 2] ?? 0) - predictor2;
        residual[9] = (yPadded[sampleRow + paddedYWidth * 2 + 1] ?? 0) - predictor2;
        residual[10] = (yPadded[sampleRow + paddedYWidth * 2 + 2] ?? 0) - predictor2;
        residual[11] = (yPadded[sampleRow + paddedYWidth * 2 + 3] ?? 0) - predictor2;
        residual[12] = (yPadded[sampleRow + paddedYWidth * 3] ?? 0) - predictor2;
        residual[13] = (yPadded[sampleRow + paddedYWidth * 3 + 1] ?? 0) - predictor2;
        residual[14] = (yPadded[sampleRow + paddedYWidth * 3 + 2] ?? 0) - predictor2;
        residual[15] = (yPadded[sampleRow + paddedYWidth * 3 + 3] ?? 0) - predictor2;
        forwardDct(residual, dctTemporary, transformed);
        const coefficientOffset2 = block * 16;
        quantize2(transformed, yDc, yAc, coefficients2, coefficientOffset2);
        reconstructCoefficients(coefficients2, coefficientOffset2, yDc, yAc, reconstructed);
        addPredictedInverseVp8Block(yPlane.data, yPlane.stride, output2, reconstructed, dctTemporary, predictor2);
      }
      for (let planeIndex = 0; planeIndex < 2; planeIndex += 1) {
        const plane = planeIndex === 0 ? uPlane : vPlane;
        const output2 = plane.origin + row * 8 * plane.stride + column * 8;
        prepareEdges(plane, output2, 8, row, column);
        const predictor2 = predictChromaDc(plane, output2, row, column);
        const chromaSource = planeIndex === 0 ? uPadded : vPadded;
        for (let block = 0; block < 4; block += 1) {
          const blockX = column * 8 + (block & 1) * 4;
          const blockY = row * 8 + (block >> 1) * 4;
          const sampleRow = blockY * paddedCWidth + blockX;
          residual[0] = (chromaSource[sampleRow] ?? 0) - predictor2;
          residual[1] = (chromaSource[sampleRow + 1] ?? 0) - predictor2;
          residual[2] = (chromaSource[sampleRow + 2] ?? 0) - predictor2;
          residual[3] = (chromaSource[sampleRow + 3] ?? 0) - predictor2;
          residual[4] = (chromaSource[sampleRow + paddedCWidth] ?? 0) - predictor2;
          residual[5] = (chromaSource[sampleRow + paddedCWidth + 1] ?? 0) - predictor2;
          residual[6] = (chromaSource[sampleRow + paddedCWidth + 2] ?? 0) - predictor2;
          residual[7] = (chromaSource[sampleRow + paddedCWidth + 3] ?? 0) - predictor2;
          residual[8] = (chromaSource[sampleRow + paddedCWidth * 2] ?? 0) - predictor2;
          residual[9] = (chromaSource[sampleRow + paddedCWidth * 2 + 1] ?? 0) - predictor2;
          residual[10] = (chromaSource[sampleRow + paddedCWidth * 2 + 2] ?? 0) - predictor2;
          residual[11] = (chromaSource[sampleRow + paddedCWidth * 2 + 3] ?? 0) - predictor2;
          residual[12] = (chromaSource[sampleRow + paddedCWidth * 3] ?? 0) - predictor2;
          residual[13] = (chromaSource[sampleRow + paddedCWidth * 3 + 1] ?? 0) - predictor2;
          residual[14] = (chromaSource[sampleRow + paddedCWidth * 3 + 2] ?? 0) - predictor2;
          residual[15] = (chromaSource[sampleRow + paddedCWidth * 3 + 3] ?? 0) - predictor2;
          forwardDct(residual, dctTemporary, transformed);
          const coefficientOffset2 = (16 + planeIndex * 4 + block) * 16;
          quantize2(transformed, uvDc, uvAc, coefficients2, coefficientOffset2);
          reconstructCoefficients(coefficients2, coefficientOffset2, uvDc, uvAc, reconstructed);
          addPredictedInverseVp8Block(plane.data, plane.stride, output2 + (block >> 1) * 4 * plane.stride + (block & 1) * 4, reconstructed, dctTemporary, predictor2);
        }
      }
      for (let block = 0; block < 24; block += 1) {
        const type = block < 16 ? 3 : 2;
        const leftIndex = leftIndexes[block] ?? 0;
        const aboveIndex = aboveIndexes[block] ?? 0;
        const nonzero = writeCoefficientBlock(tokens, probabilities, coefficients2, block * 16, type, (left[leftIndex] ?? 0) + (aboveContext[aboveIndex] ?? 0));
        left[leftIndex] = nonzero ? 1 : 0;
        aboveContext[aboveIndex] = nonzero ? 1 : 0;
      }
      above[column] = aboveContext;
    }
  }
  const firstPartition = header.finish();
  const tokenPartition = tokens.finish();
  const output = new Uint8Array(10 + firstPartition.length + tokenPartition.length);
  const tag = firstPartition.length << 5 | 16;
  output[0] = tag & 255;
  output[1] = tag >>> 8 & 255;
  output[2] = tag >>> 16;
  output.set([157, 1, 42], 3);
  output[6] = width & 255;
  output[7] = width >>> 8;
  output[8] = height & 255;
  output[9] = height >>> 8;
  output.set(firstPartition, 10);
  output.set(tokenPartition, 10 + firstPartition.length);
  return output;
};
var clampChannel = (value) => value < 0 ? 0 : value > 255 ? 255 : value;
var writeRgb8Pair = (top, topOffset, bottom, bottomOffset, width, y, yPlane, uPlane, vPlane) => {
  const chromaWidth = width + 1 >> 1;
  const yRow = y * width;
  const lowerRow = yRow + width;
  const chromaRow = (y >> 1) * chromaWidth;
  const evenWidth = width & ~1;
  for (let x = 0; x < evenWidth; x += 2) {
    const topSource = topOffset + x * 3;
    const red0 = top[topSource] ?? 0;
    const green0 = top[topSource + 1] ?? 0;
    const blue0 = top[topSource + 2] ?? 0;
    const red1 = top[topSource + 3] ?? 0;
    const green1 = top[topSource + 4] ?? 0;
    const blue1 = top[topSource + 5] ?? 0;
    const y00 = clampChannel((66 * red0 + 129 * green0 + 25 * blue0 + 128 >> 8) + 16);
    const y01 = clampChannel((66 * red1 + 129 * green1 + 25 * blue1 + 128 >> 8) + 16);
    yPlane[yRow + x] = y00;
    yPlane[yRow + x + 1] = y01;
    const u00 = clampChannel((-38 * red0 - 74 * green0 + 112 * blue0 + 128 >> 8) + 128);
    const u01 = clampChannel((-38 * red1 - 74 * green1 + 112 * blue1 + 128 >> 8) + 128);
    const v00 = clampChannel((112 * red0 - 94 * green0 - 18 * blue0 + 128 >> 8) + 128);
    const v01 = clampChannel((112 * red1 - 94 * green1 - 18 * blue1 + 128 >> 8) + 128);
    if (bottom) {
      const bottomSource = bottomOffset + x * 3;
      const red2 = bottom[bottomSource] ?? 0;
      const green2 = bottom[bottomSource + 1] ?? 0;
      const blue2 = bottom[bottomSource + 2] ?? 0;
      const red3 = bottom[bottomSource + 3] ?? 0;
      const green3 = bottom[bottomSource + 4] ?? 0;
      const blue3 = bottom[bottomSource + 5] ?? 0;
      yPlane[lowerRow + x] = clampChannel((66 * red2 + 129 * green2 + 25 * blue2 + 128 >> 8) + 16);
      yPlane[lowerRow + x + 1] = clampChannel((66 * red3 + 129 * green3 + 25 * blue3 + 128 >> 8) + 16);
      const u = u00 + u01 + clampChannel((-38 * red2 - 74 * green2 + 112 * blue2 + 128 >> 8) + 128) + clampChannel((-38 * red3 - 74 * green3 + 112 * blue3 + 128 >> 8) + 128);
      const v = v00 + v01 + clampChannel((112 * red2 - 94 * green2 - 18 * blue2 + 128 >> 8) + 128) + clampChannel((112 * red3 - 94 * green3 - 18 * blue3 + 128 >> 8) + 128);
      uPlane[chromaRow + (x >> 1)] = u + 2 >> 2;
      vPlane[chromaRow + (x >> 1)] = v + 2 >> 2;
    } else {
      uPlane[chromaRow + (x >> 1)] = u00 + u01 + 1 >> 1;
      vPlane[chromaRow + (x >> 1)] = v00 + v01 + 1 >> 1;
    }
  }
  if (evenWidth < width) {
    const topSource = topOffset + evenWidth * 3;
    const red0 = top[topSource] ?? 0;
    const green0 = top[topSource + 1] ?? 0;
    const blue0 = top[topSource + 2] ?? 0;
    yPlane[yRow + evenWidth] = clampChannel((66 * red0 + 129 * green0 + 25 * blue0 + 128 >> 8) + 16);
    const u0 = clampChannel((-38 * red0 - 74 * green0 + 112 * blue0 + 128 >> 8) + 128);
    const v0 = clampChannel((112 * red0 - 94 * green0 - 18 * blue0 + 128 >> 8) + 128);
    if (bottom) {
      const bottomSource = bottomOffset + evenWidth * 3;
      const red1 = bottom[bottomSource] ?? 0;
      const green1 = bottom[bottomSource + 1] ?? 0;
      const blue1 = bottom[bottomSource + 2] ?? 0;
      yPlane[lowerRow + evenWidth] = clampChannel((66 * red1 + 129 * green1 + 25 * blue1 + 128 >> 8) + 16);
      uPlane[chromaRow + (evenWidth >> 1)] = u0 + clampChannel((-38 * red1 - 74 * green1 + 112 * blue1 + 128 >> 8) + 128) + 1 >> 1;
      vPlane[chromaRow + (evenWidth >> 1)] = v0 + clampChannel((112 * red1 - 94 * green1 - 18 * blue1 + 128 >> 8) + 128) + 1 >> 1;
    } else {
      uPlane[chromaRow + (evenWidth >> 1)] = u0;
      vPlane[chromaRow + (evenWidth >> 1)] = v0;
    }
  }
};
var channels7 = (format) => format === "gray8" ? 1 : format === "rgb8" ? 3 : format === "rgba8" ? 4 : 0;
var uint243 = (data, offset, value) => {
  data[offset] = value & 255;
  data[offset + 1] = value >>> 8 & 255;
  data[offset + 2] = value >>> 16 & 255;
};
var uint323 = (data, offset, value) => new DataView(data.buffer, data.byteOffset, data.byteLength).setUint32(offset, value, true);
var LossyWebpEncoder = class {
  #sink;
  #width;
  #height;
  #format;
  #channels;
  #quality;
  #metadata;
  #y;
  #u;
  #v;
  #uAcc;
  #vAcc;
  #pendingRgb;
  #alpha;
  #kernel;
  #hasPendingRgb = false;
  #hasAlpha = false;
  #expectedY = 0;
  #finished = false;
  constructor(sink, width, height, format, quality, metadata, kernel) {
    this.#sink = sink;
    this.#width = width;
    this.#height = height;
    this.#format = format;
    this.#channels = channels7(format);
    if (this.#channels === 0)
      throw invalidInput(`WebP encoder does not support ${format} pixels`);
    this.#quality = quality;
    this.#metadata = metadata;
    this.#y = new Uint8Array(width * height);
    const chromaPixels = Math.ceil(width / 2) * Math.ceil(height / 2);
    const directRgb = this.#channels === 3 && kernel === void 0;
    this.#u = directRgb ? new Uint8Array(chromaPixels) : void 0;
    this.#v = directRgb ? new Uint8Array(chromaPixels) : void 0;
    this.#uAcc = directRgb ? void 0 : new Uint16Array(chromaPixels);
    this.#vAcc = directRgb ? void 0 : new Uint16Array(chromaPixels);
    this.#pendingRgb = directRgb ? new Uint8Array(width * 3) : void 0;
    this.#alpha = format === "rgba8" ? new Uint8Array(width * height) : void 0;
    this.#kernel = kernel;
  }
  async write(block) {
    const rowBytes = this.#width * this.#channels;
    if (this.#finished || block.x !== 0 || block.y !== this.#expectedY || block.width !== this.#width || block.format !== this.#format || block.height < 1 || block.y + block.height > this.#height || block.stride < rowBytes || block.data.byteLength < block.stride * (block.height - 1) + rowBytes)
      throw invalidInput("WebP encoder requires ordered, full-width pixel blocks");
    const chromaWidth = Math.ceil(this.#width / 2);
    if (this.#channels === 3 && this.#kernel === void 0) {
      const u = this.#u;
      const v = this.#v;
      const pending = this.#pendingRgb;
      if (!u || !v || !pending)
        throw invalidInput("WebP encoder is missing RGB planes");
      let row = 0;
      if (this.#hasPendingRgb) {
        writeRgb8Pair(pending, 0, block.data, 0, this.#width, this.#expectedY - 1, this.#y, u, v);
        this.#hasPendingRgb = false;
        row = 1;
      }
      while (row + 1 < block.height) {
        writeRgb8Pair(block.data, row * block.stride, block.data, (row + 1) * block.stride, this.#width, this.#expectedY + row, this.#y, u, v);
        row += 2;
      }
      if (row < block.height) {
        pending.set(block.data.subarray(row * block.stride, row * block.stride + this.#width * 3));
        this.#hasPendingRgb = true;
      }
      this.#expectedY += block.height;
      return;
    }
    const accelerated = this.#kernel?.vp8RgbToYuv420(block.data, block.stride, this.#width, block.height, this.#channels, this.#expectedY);
    if (accelerated) {
      const uAcc = this.#uAcc;
      const vAcc = this.#vAcc;
      if (!uAcc || !vAcc)
        throw invalidInput("WebP encoder is missing chroma accumulators");
      for (let row = 0; row < block.height; row += 1) {
        this.#y.set(accelerated.y.subarray(row * this.#width, (row + 1) * this.#width), (this.#expectedY + row) * this.#width);
        if (this.#alpha && accelerated.alpha) {
          const source = accelerated.alpha.subarray(row * this.#width, (row + 1) * this.#width);
          this.#alpha.set(source, (this.#expectedY + row) * this.#width);
          for (const alpha of source)
            this.#hasAlpha ||= alpha !== 255;
        }
      }
      const chromaOffset = accelerated.chromaStartY * chromaWidth;
      for (let index = 0; index < accelerated.u.length; index += 1) {
        uAcc[chromaOffset + index] = (uAcc[chromaOffset + index] ?? 0) + (accelerated.u[index] ?? 0);
        vAcc[chromaOffset + index] = (vAcc[chromaOffset + index] ?? 0) + (accelerated.v[index] ?? 0);
      }
    } else {
      const uAcc = this.#uAcc;
      const vAcc = this.#vAcc;
      if (!uAcc || !vAcc)
        throw invalidInput("WebP encoder is missing chroma accumulators");
      for (let row = 0; row < block.height; row += 1) {
        for (let x = 0; x < this.#width; x += 1) {
          const source = row * block.stride + x * this.#channels;
          const red = block.data[source] ?? 0;
          const green = this.#channels === 1 ? red : block.data[source + 1] ?? 0;
          const blue = this.#channels === 1 ? red : block.data[source + 2] ?? 0;
          const y = this.#expectedY + row;
          this.#y[y * this.#width + x] = clampByte3((66 * red + 129 * green + 25 * blue + 128 >> 8) + 16);
          const chroma = (y >> 1) * chromaWidth + (x >> 1);
          uAcc[chroma] = (uAcc[chroma] ?? 0) + clampByte3((-38 * red - 74 * green + 112 * blue + 128 >> 8) + 128);
          vAcc[chroma] = (vAcc[chroma] ?? 0) + clampByte3((112 * red - 94 * green - 18 * blue + 128 >> 8) + 128);
          if (this.#alpha) {
            const alpha = block.data[source + 3] ?? 0;
            this.#alpha[y * this.#width + x] = alpha;
            this.#hasAlpha ||= alpha !== 255;
          }
        }
      }
    }
    this.#expectedY += block.height;
  }
  async finish() {
    if (this.#finished || this.#expectedY !== this.#height)
      throw invalidInput("WebP encoder received incomplete pixels");
    this.#finished = true;
    if (this.#hasPendingRgb && this.#pendingRgb && this.#u && this.#v) {
      writeRgb8Pair(this.#pendingRgb, 0, void 0, 0, this.#width, this.#height - 1, this.#y, this.#u, this.#v);
      this.#hasPendingRgb = false;
    }
    const uAcc = this.#uAcc;
    const vAcc = this.#vAcc;
    const chromaWidth = Math.ceil(this.#width / 2);
    const chromaHeight = Math.ceil(this.#height / 2);
    const u = uAcc ? finalizeChroma(uAcc, this.#width, this.#height, chromaWidth, chromaHeight) : this.#u;
    const v = vAcc ? finalizeChroma(vAcc, this.#width, this.#height, chromaWidth, chromaHeight) : this.#v;
    if (!u || !v)
      throw invalidInput("WebP encoder is missing chroma planes");
    const vp8 = encodeVp8(this.#width, this.#height, this.#y, u, v, this.#quality);
    const alpha = this.#hasAlpha ? this.#alpha : void 0;
    const icc = this.#metadata?.icc;
    const exif = this.#metadata?.exif;
    if (icc && iccColorSpace(icc) !== "rgb")
      throw invalidInput("Preserved ICC profile does not match WebP RGB output pixels");
    const extended = alpha !== void 0 || icc !== void 0 || exif !== void 0;
    const vp8Padding = vp8.length & 1;
    const alphaLength = alpha ? 1 + alpha.length : 0;
    const alphaPadding = alphaLength & 1;
    const iccBytes = icc ? 8 + icc.byteLength + (icc.byteLength & 1) : 0;
    const exifBytes = exif ? 8 + exif.byteLength + (exif.byteLength & 1) : 0;
    const bodyLength = extended ? 4 + 18 + iccBytes + (alpha ? 8 + alphaLength + alphaPadding : 0) + 8 + vp8.length + vp8Padding + exifBytes : 4 + 8 + vp8.length + vp8Padding;
    const output = new Uint8Array(8 + bodyLength);
    output.set([82, 73, 70, 70], 0);
    uint323(output, 4, bodyLength);
    output.set([87, 69, 66, 80], 8);
    let offset = 12;
    if (extended) {
      output.set([86, 80, 56, 88], offset);
      uint323(output, offset + 4, 10);
      output[offset + 8] = (icc ? 32 : 0) | (alpha ? 16 : 0) | (exif ? 8 : 0);
      uint243(output, offset + 12, this.#width - 1);
      uint243(output, offset + 15, this.#height - 1);
      offset += 18;
      if (icc) {
        output.set([73, 67, 67, 80], offset);
        uint323(output, offset + 4, icc.byteLength);
        output.set(icc, offset + 8);
        offset += iccBytes;
      }
      if (alpha) {
        output.set([65, 76, 80, 72], offset);
        uint323(output, offset + 4, alphaLength);
        output[offset + 8] = 0;
        output.set(alpha, offset + 9);
        offset += 8 + alphaLength + alphaPadding;
      }
    }
    output.set([86, 80, 56, 32], offset);
    uint323(output, offset + 4, vp8.length);
    output.set(vp8, offset + 8);
    offset += 8 + vp8.length + vp8Padding;
    if (exif) {
      output.set([69, 88, 73, 70], offset);
      uint323(output, offset + 4, exif.byteLength);
      output.set(exif, offset + 8);
    }
    await this.#sink.write(output);
  }
  async abort() {
    this.#finished = true;
  }
};

// ../../../Users/leonseipp/Documents/Codex/2026-11-15/flux-person-compose-studio-sites-backend/work/site/.sites-checkout/node_modules/purejsimage/dist/codecs/webp.js
var byte5 = (data, offset) => data[offset] ?? 0;
var ascii2 = (data, offset) => String.fromCharCode(byte5(data, offset), byte5(data, offset + 1), byte5(data, offset + 2), byte5(data, offset + 3));
var uint244 = (data, offset) => byte5(data, offset) + byte5(data, offset + 1) * 256 + byte5(data, offset + 2) * 65536;
var uint324 = (data, offset) => uint244(data, offset) + byte5(data, offset + 3) * 16777216 >>> 0;
var isWebp2 = (header) => header.byteLength >= 12 && ascii2(header, 0) === "RIFF" && ascii2(header, 8) === "WEBP";
var losslessDimensions = (data, chunk) => {
  if (chunk.length < 5)
    throw truncatedInput("WebP lossless header is truncated");
  if (byte5(data, chunk.offset) !== 47)
    throw invalidInput("WebP lossless signature is invalid");
  const bits = uint324(data, chunk.offset + 1);
  if (bits >>> 29 !== 0)
    throw invalidInput("WebP lossless version is unsupported");
  return {
    width: (bits & 16383) + 1,
    height: (bits >>> 14 & 16383) + 1,
    hasAlpha: (bits >>> 28 & 1) === 1
  };
};
var lossyDimensions = (data, chunk) => {
  if (chunk.length < 10)
    throw truncatedInput("WebP VP8 frame header is truncated");
  if (byte5(data, chunk.offset + 3) !== 157 || byte5(data, chunk.offset + 4) !== 1 || byte5(data, chunk.offset + 5) !== 42) {
    throw invalidInput("WebP VP8 key-frame signature is invalid");
  }
  return {
    width: byte5(data, chunk.offset + 6) + byte5(data, chunk.offset + 7) * 256 & 16383,
    height: byte5(data, chunk.offset + 8) + byte5(data, chunk.offset + 9) * 256 & 16383
  };
};
var parseWebp = (data) => {
  if (!isWebp2(data))
    throw invalidInput("WebP RIFF header is invalid");
  const riffLength = uint324(data, 4);
  const end = riffLength + 8;
  if (riffLength < 4 || (riffLength & 1) !== 0)
    throw invalidInput("WebP RIFF size is invalid");
  if (end > data.byteLength)
    throw truncatedInput("WebP RIFF payload is truncated");
  let canvasWidth;
  let canvasHeight;
  let extended = false;
  let extendedAlpha = false;
  let extendedIcc = false;
  let extendedExif = false;
  let animated = false;
  let frames = 0;
  let image;
  let alpha;
  let icc;
  let exif;
  let imageDataStarted = false;
  let offset = 12;
  while (offset < end) {
    if (offset + 8 > end)
      throw truncatedInput("WebP chunk header is truncated");
    const type = ascii2(data, offset);
    const length = uint324(data, offset + 4);
    const payload = offset + 8;
    const next = payload + length + (length & 1);
    if (next > end)
      throw truncatedInput(`WebP ${type} chunk is truncated`);
    if ((length & 1) !== 0 && byte5(data, payload + length) !== 0) {
      throw invalidInput(`WebP ${type} chunk padding is invalid`);
    }
    const chunk = { type, offset: payload, length };
    if (type === "VP8X") {
      if (extended || offset !== 12)
        throw invalidInput("WebP extended header is duplicated or late");
      if (length !== 10)
        throw invalidInput("WebP extended header size is invalid");
      const flags = byte5(data, payload);
      if ((flags & 193) !== 0 || byte5(data, payload + 1) !== 0 || byte5(data, payload + 2) !== 0 || byte5(data, payload + 3) !== 0) {
        throw invalidInput("WebP extended header reserved bits are set");
      }
      extended = true;
      extendedIcc = (flags & 32) !== 0;
      extendedAlpha = (flags & 16) !== 0;
      extendedExif = (flags & 8) !== 0;
      animated = (flags & 2) !== 0;
      canvasWidth = uint244(data, payload + 4) + 1;
      canvasHeight = uint244(data, payload + 7) + 1;
    } else if (type === "ICCP") {
      if (!extended || imageDataStarted)
        throw invalidInput("WebP ICCP chunk is missing VP8X or appears late");
      if (icc)
        throw invalidInput("WebP contains multiple ICCP chunks");
      icc = chunk;
    } else if (type === "EXIF") {
      if (!extended)
        throw invalidInput("WebP EXIF chunk is missing VP8X");
      if (exif)
        throw invalidInput("WebP contains multiple EXIF chunks");
      exif = chunk;
    } else if (type === "ANIM")
      imageDataStarted = true;
    else if (type === "ANMF") {
      imageDataStarted = true;
      frames += 1;
    } else if (type === "ALPH") {
      imageDataStarted = true;
      if (alpha || image)
        throw invalidInput("WebP alpha chunk is duplicated or late");
      alpha = chunk;
    } else if (type === "VP8 " || type === "VP8L") {
      imageDataStarted = true;
      if (image)
        throw invalidInput("WebP contains multiple image bitstreams");
      image = chunk;
    }
    offset = next;
  }
  if (!image && (canvasWidth === void 0 || canvasHeight === void 0))
    throw invalidInput("WebP image bitstream is missing");
  const dimensions = image ? image.type === "VP8L" ? losslessDimensions(data, image) : lossyDimensions(data, image) : void 0;
  const width = canvasWidth ?? dimensions?.width;
  const height = canvasHeight ?? dimensions?.height;
  if (width === void 0 || height === void 0)
    throw invalidInput("WebP dimensions are missing");
  if (width < 1 || height < 1)
    throw invalidInput("WebP dimensions are invalid");
  if (width * height > 4294967295)
    throw invalidInput("WebP canvas area is invalid");
  if (dimensions && (dimensions.width !== width || dimensions.height !== height)) {
    throw invalidInput("WebP canvas and image bitstream dimensions do not match");
  }
  if (alpha && (!extended || !extendedAlpha || image?.type !== "VP8 ")) {
    throw invalidInput("WebP alpha chunk is inconsistent with the extended header");
  }
  if (extendedAlpha && image?.type === "VP8 " && !alpha) {
    throw invalidInput("WebP extended alpha chunk is missing");
  }
  if (extendedIcc !== (icc !== void 0)) {
    throw invalidInput("WebP ICCP chunk is inconsistent with the extended header");
  }
  if (extendedExif !== (exif !== void 0)) {
    throw invalidInput("WebP EXIF chunk is inconsistent with the extended header");
  }
  return {
    width,
    height,
    hasAlpha: extendedAlpha || image?.type === "VP8L" && losslessDimensions(data, image).hasAlpha === true,
    animated,
    frames: animated ? Math.max(1, frames) : 1,
    image,
    alpha,
    icc,
    exif,
    colorTransform: icc ? parseRgbIccTransform(data.subarray(icc.offset, icc.offset + icc.length)) : void 0
  };
};
var decodeAlpha = (data, chunk, width, height, kernel) => {
  if (chunk.length < 1)
    throw truncatedInput("WebP alpha chunk is truncated");
  const flags = byte5(data, chunk.offset);
  if ((flags & 192) !== 0)
    throw invalidInput("WebP alpha reserved bits are set");
  const compression = flags & 3;
  const filter = flags >>> 2 & 3;
  if (compression > 1)
    throw unsupportedOperation(`WebP alpha compression method ${compression} is unsupported`);
  const pixelCount = width * height;
  if (compression === 0 && chunk.length - 1 < pixelCount) {
    throw truncatedInput("WebP raw alpha payload is truncated");
  }
  const compressed = compression === 1 ? decodeLosslessWebpAlpha(data, chunk.offset + 1, chunk.length - 1, width, height, kernel) : void 0;
  return {
    *rows() {
      const sourceRows = compressed?.rows()[Symbol.iterator]();
      let previous;
      for (let y = 0; y < height; y += 1) {
        const source = compression === 0 ? data.subarray(chunk.offset + 1 + y * width, chunk.offset + 1 + (y + 1) * width) : sourceRows?.next().value?.pixels;
        if (!source || source.length !== width)
          throw truncatedInput("WebP alpha rows are truncated");
        const alpha = new Uint8Array(width);
        for (let x = 0; x < width; x += 1) {
          const left = x > 0 ? alpha[x - 1] ?? 0 : 0;
          const above = previous?.[x] ?? 0;
          const upperLeft = x > 0 ? previous?.[x - 1] ?? 0 : 0;
          const predictor2 = filter === 0 ? 0 : filter === 1 ? x > 0 ? left : above : filter === 2 ? y > 0 ? above : left : x === 0 ? above : y === 0 ? left : Math.max(0, Math.min(255, left + above - upperLeft));
          const residual = compression === 0 ? source[x] ?? 0 : (source[x] ?? 0) >>> 8 & 255;
          alpha[x] = residual + predictor2 & 255;
        }
        yield alpha;
        previous = alpha;
      }
    }
  };
};
var decodeRegion = (width, height, request) => {
  const x = request.x ?? 0;
  const y = request.y ?? 0;
  const outputWidth = request.width ?? width - x;
  const outputHeight = request.height ?? height - y;
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || !Number.isSafeInteger(outputWidth) || !Number.isSafeInteger(outputHeight) || x < 0 || y < 0 || outputWidth < 1 || outputHeight < 1 || x + outputWidth > width || y + outputHeight > height) {
    throw invalidInput("WebP decode region is invalid");
  }
  return { x, y, width: outputWidth, height: outputHeight };
};
var WebpPixelDecoder = class {
  width;
  height;
  pixelFormat = "rgba8";
  capabilities = Object.freeze({
    sequential: true,
    regionDecode: false,
    scaledDecode: false,
    progressive: false
  });
  #source;
  #alpha;
  constructor(source, alpha) {
    this.width = source.width;
    this.height = source.height;
    this.#source = source;
    this.#alpha = alpha;
  }
  async *decode(request = {}) {
    const region2 = decodeRegion(this.width, this.height, request);
    const alphaRows = this.#alpha?.rows()[Symbol.iterator]();
    for (const block of this.#source.rows()) {
      const alphaBlock = [];
      if (alphaRows) {
        for (let row = 0; row < block.height; row += 1) {
          const alpha = alphaRows.next().value;
          if (!alpha || alpha.length !== this.width)
            throw truncatedInput("WebP alpha rows are truncated");
          alphaBlock.push(alpha);
        }
      }
      const sourceStart = Math.max(block.y, region2.y);
      const sourceEnd = Math.min(block.y + block.height, region2.y + region2.height);
      if (sourceStart >= sourceEnd)
        continue;
      const blockHeight = sourceEnd - sourceStart;
      const stride = region2.width * 4;
      const data = new Uint8Array(stride * blockHeight);
      const pixels = block.pixels;
      if (!alphaRows) {
        for (let row = 0; row < blockHeight; row += 1) {
          let sourceIndex = (sourceStart + row - block.y) * this.width + region2.x;
          let target = row * stride;
          const sourceEndIndex = sourceIndex + region2.width;
          for (; sourceIndex < sourceEndIndex; sourceIndex += 1) {
            const color = pixels[sourceIndex] ?? 0;
            data[target] = color >>> 16 & 255;
            data[target + 1] = color >>> 8 & 255;
            data[target + 2] = color & 255;
            data[target + 3] = color >>> 24;
            target += 4;
          }
        }
      } else {
        for (let row = 0; row < blockHeight; row += 1) {
          const sourceY = sourceStart + row;
          const blockRow = sourceY - block.y;
          for (let x = 0; x < region2.width; x += 1) {
            const sourceX = region2.x + x;
            const color = pixels[blockRow * this.width + sourceX] ?? 0;
            const target = row * stride + x * 4;
            data[target] = color >>> 16 & 255;
            data[target + 1] = color >>> 8 & 255;
            data[target + 2] = color & 255;
            data[target + 3] = alphaBlock[blockRow]?.[sourceX] ?? 0;
          }
        }
      }
      yield {
        x: 0,
        y: sourceStart - region2.y,
        width: region2.width,
        height: blockHeight,
        stride,
        format: "rgba8",
        data
      };
    }
  }
};
var input = async (source) => readExactly(source, 0, source.size);
var createWebpEncoder = async (sink, request, accelerations = []) => {
  const lossless = typeof request.options === "object" && request.options !== null && "lossless" in request.options && request.options.lossless === true;
  const kernel = lossless || request.pixelFormat !== "rgb8" ? await prepareWebpKernel(accelerations, {
    width: request.width,
    height: request.height,
    operation: "encode"
  }) : void 0;
  if (lossless) {
    return createLosslessWebpEncoder(sink, request, kernel);
  }
  if (!Number.isSafeInteger(request.width) || !Number.isSafeInteger(request.height) || request.width < 1 || request.height < 1 || request.width > 16384 || request.height > 16384) {
    throw invalidInput(`Invalid lossy WebP output dimensions: ${request.width}x${request.height}`);
  }
  const quality = typeof request.options === "object" && request.options !== null && "quality" in request.options && typeof request.options.quality === "number" ? request.options.quality : 80;
  if (!Number.isInteger(quality) || quality < 1 || quality > 100) {
    throw invalidInput("WebP quality must be an integer from 1 to 100");
  }
  return new LossyWebpEncoder(sink, request.width, request.height, request.pixelFormat, quality, request.metadata, kernel);
};
var prepareWebpKernel = async (accelerations, request) => {
  for (const acceleration of accelerations) {
    try {
      const kernel = await acceleration.prepare(request);
      if (kernel)
        return kernel;
    } catch {
    }
  }
  return void 0;
};
var decodeWebp = async (source, limits2, options2 = {}, accelerations = []) => {
  const data = await input(source);
  const parsed = parseWebp(data);
  validateImageDimensions(parsed.width, parsed.height, parsed.frames, limits2);
  if (parsed.animated)
    throw unsupportedOperation("Animated WebP decoding is not implemented");
  if (!parsed.image)
    throw invalidInput("WebP image bitstream is missing");
  const kernel = await prepareWebpKernel(accelerations, {
    width: parsed.width,
    height: parsed.height,
    operation: "decode"
  });
  const decoded = parsed.image.type === "VP8L" ? (() => {
    const lossless = decodeLosslessWebp(data, parsed.image.offset, parsed.image.length, (width, height) => validateImageDimensions(width, height, 1, limits2), kernel);
    return {
      width: lossless.width,
      height: lossless.height,
      *rows() {
        for (const row of lossless.rows()) {
          yield { y: row.y, height: 1, pixels: row.pixels };
        }
      }
    };
  })() : decodeVp8(data, parsed.image.offset, parsed.image.length, (width, height) => validateImageDimensions(width, height, 1, limits2), kernel);
  const alpha = parsed.image.type === "VP8 " && parsed.hasAlpha ? parsed.alpha ? decodeAlpha(data, parsed.alpha, decoded.width, decoded.height, kernel) : (() => {
    throw invalidInput("WebP extended alpha chunk is missing");
  })() : void 0;
  if (decoded.width !== parsed.width || decoded.height !== parsed.height) {
    throw invalidInput("WebP canvas and image bitstream dimensions do not match");
  }
  const decoder = new WebpPixelDecoder(decoded, alpha);
  return parsed.colorTransform && options2.preserveIcc !== true ? new ColorManagedDecoder(decoder, parsed.colorTransform) : decoder;
};
var webpCodec = {
  format: "webp",
  mimeTypes: ["image/webp"],
  minimumBytes: 12,
  detect: isWebp2,
  async metadata(source, limits2) {
    const parsed = parseWebp(await input(source));
    validateImageDimensions(parsed.width, parsed.height, parsed.frames, limits2);
    return {
      width: parsed.width,
      height: parsed.height,
      format: "webp",
      mimeType: "image/webp",
      hasAlpha: parsed.hasAlpha,
      colorSpace: "srgb",
      bitDepth: 8,
      frames: parsed.frames
    };
  },
  async preservedMetadata(source, limits2) {
    const data = await input(source);
    const parsed = parseWebp(data);
    validateImageDimensions(parsed.width, parsed.height, parsed.frames, limits2);
    return {
      ...parsed.exif ? {
        exif: Uint8Array.from(data.subarray(parsed.exif.offset, parsed.exif.offset + parsed.exif.length))
      } : {},
      ...parsed.icc ? {
        icc: Uint8Array.from(data.subarray(parsed.icc.offset, parsed.icc.offset + parsed.icc.length))
      } : {}
    };
  },
  createDecoder: decodeWebp,
  createEncoder: createWebpEncoder
};

// worker/adapters/outbound/image-preview-renderer.js
var images = createImageLibrary({ codecs: [jpegCodec, pngCodec, webpCodec] });
var limits = {
  maxWidth: 8192,
  maxHeight: 8192,
  maxPixels: 2e7,
  maxInputBytes: 48 * 1024 * 1024,
  maxDecodedBytes: 96 * 1024 * 1024,
  maxFrames: 1
};
var imageWork = Promise.resolve();
function exclusive(operation) {
  const task = imageWork.then(operation);
  imageWork = task.then(
    () => {
    },
    () => {
    }
  );
  return task;
}
function bufferedSource(source) {
  const blockSize = 1024 * 1024;
  const cache = /* @__PURE__ */ new Map();
  return {
    size: source.size,
    async read(offset, length) {
      const amount = Math.min(length, source.size - offset);
      if (amount <= 0) return new Uint8Array();
      const start = Math.floor(offset / blockSize) * blockSize;
      if (amount > blockSize || offset + amount > start + blockSize)
        return source.read(offset, amount);
      if (!cache.has(start)) {
        const block = await source.read(
          start,
          Math.min(blockSize, source.size - start)
        );
        if (cache.size >= 2) cache.delete(cache.keys().next().value);
        cache.set(start, block);
      }
      return cache.get(start).subarray(offset - start, offset - start + amount);
    }
  };
}
function orientedDimensions(metadata) {
  const swapped = [5, 6, 7, 8].includes(metadata.orientation);
  return {
    width: swapped ? metadata.height : metadata.width,
    height: swapped ? metadata.width : metadata.height
  };
}
function failure(cause) {
  return new PreviewUnavailableError(
    "Preview unavailable. The original image can still be downloaded.",
    { cause }
  );
}
var ImagePreviewRenderer = class {
  async inspect(source) {
    try {
      const image = await images.open(bufferedSource(source), { limits });
      return orientedDimensions(await image.metadata());
    } catch (cause) {
      throw failure(cause);
    }
  }
  render(source, spec) {
    return exclusive(async () => {
      try {
        const input2 = await images.open(bufferedSource(source), { limits });
        const metadata = await input2.metadata();
        const size = orientedDimensions(metadata);
        let pipeline = input2.autoOrient();
        let availableWidth = size.width;
        if (spec.view === "gallery") {
          const width = Math.min(size.width, Math.floor(size.height * 4 / 5));
          const height = Math.min(size.height, Math.floor(width * 5 / 4));
          pipeline = pipeline.crop({
            x: Math.floor((size.width - width) / 2),
            y: Math.floor((size.height - height) / 2),
            width,
            height
          });
          availableWidth = width;
        }
        const resized = pipeline.resize({
          width: Math.min(spec.width, availableWidth),
          withoutEnlargement: true,
          kernel: "lanczos3"
        });
        const mime = metadata.hasAlpha ? "image/png" : "image/jpeg";
        const data = await (metadata.hasAlpha ? resized.png() : resized.jpeg({ quality: spec.quality, background: "#ffffff" })).toBuffer();
        const fits = size.width <= spec.width && (spec.view !== "gallery" || size.height <= spec.width * 5 / 4);
        if (fits && source.size <= data.length && source.size <= 256 * 1024)
          return { mime: metadata.mimeType, data: await source.read(0, source.size) };
        return { mime, data };
      } catch (cause) {
        throw failure(cause);
      }
    });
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
      previewRenderer: overrides.previewRenderer || new ImagePreviewRenderer(),
      pollingClock: overrides.pollingClock || new PollingClock(),
      chatImages: overrides.chatImages || new ChatImageSource(),
      ids: overrides.ids || (() => crypto.randomUUID()),
      now: overrides.now || (() => (/* @__PURE__ */ new Date()).toISOString())
    });
  };
  return createHttpHandler({ serviceFor, html: studio_default, resultHtml: result_default, galleryHtml: generations_default, batchHtml: batch_default });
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
