/** Same-origin JSON transport shared by Studio's browser pages. */
export class StudioRequestError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'StudioRequestError';
  }
}

function requireSuccessfulResponse(response, body, fallback) {
  if (!response.ok)
    throw new StudioRequestError(
      typeof body?.error === 'string' ? body.error : fallback,
    );
  return body;
}

export async function postJSON(
  path,
  body,
  fallback = 'The request failed. Please try again.',
) {
  let response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (cause) {
    throw new StudioRequestError(
      'Could not reach Studio. Check your connection and try again.',
      { cause },
    );
  }
  let data;
  try {
    data = await response.json();
  } catch (cause) {
    throw new StudioRequestError(
      'Studio returned an unreadable response. Please try again.',
      { cause },
    );
  }
  return requireSuccessfulResponse(response, data, fallback);
}

export function callTool(name, args = {}) {
  return postJSON('/api/tool', { name, arguments: args });
}
