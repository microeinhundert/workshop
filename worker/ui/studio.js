import { postJSON } from './api.js';

const status = document.getElementById('status');
document.getElementById('connect').onclick = async () => {
  const field = document.getElementById('key');
  const key = field.value;
  field.value = '';
  const button = document.getElementById('connect');
  button.disabled = true;
  status.textContent = 'Verifying…';
  try {
    await postJSON('/api/connect', { key }, 'Connection failed');
    status.textContent =
      'BFL connected. Return to your ChatGPT conversation to continue.';
  } catch (e) {
    status.textContent = e.message;
  } finally {
    button.disabled = false;
  }
};
document.getElementById('disconnect').onclick = async () => {
  try {
    await postJSON('/api/disconnect', {}, 'Connection failed');
    status.textContent = 'Saved key removed.';
  } catch (e) {
    status.textContent = e.message;
  }
};
