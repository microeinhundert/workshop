import { postJSON, callTool } from './api.js';

const status = document.getElementById('status');
const state = document.getElementById('connection-state');
const form = document.getElementById('connection-form');
const connectButton = document.getElementById('connect');
const disconnectButton = document.getElementById('disconnect');
const disconnectRow = document.getElementById('disconnect-row');
let busy = false;
let changed = false;

function connectionState(connected) {
  state.textContent = connected ? 'Connected' : 'Not connected';
  state.dataset.state = connected ? 'ready' : 'idle';
  disconnectRow.hidden = !connected;
  connectButton.textContent = connected ? 'Update connection' : 'Connect BFL';
}
function notice(message, error = false) {
  status.textContent = message;
  status.dataset.state = error ? 'error' : 'success';
}
function setBusy(value) {
  busy = value;
  connectButton.disabled = value;
  disconnectButton.disabled = value;
}
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  const field = document.getElementById('key');
  const key = field.value;
  field.value = '';
  changed = true;
  setBusy(true);
  notice('Verifying your connection…');
  try {
    await postJSON('/api/connect', { key }, 'Connection failed');
    connectionState(true);
    notice('You’re connected. Return to your ChatGPT conversation to continue.');
  } catch (error) {
    notice(error.message, true);
  } finally {
    setBusy(false);
  }
});
disconnectButton.addEventListener('click', async () => {
  if (busy) return;
  changed = true;
  setBusy(true);
  try {
    await postJSON('/api/disconnect', {}, 'Connection failed');
    connectionState(false);
    notice('Saved key removed. You can reconnect at any time.');
  } catch (error) {
    notice(error.message, true);
  } finally {
    setBusy(false);
  }
});
callTool('compose_status')
  .then((result) => {
    if (!changed) connectionState(result.connected);
  })
  .catch(() => {
    if (!changed) state.textContent = 'Status unavailable';
  });
