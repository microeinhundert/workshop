import { identifier, GenerationRef } from '../../domain/identity.js';
import { handleMcp } from './mcp.js';
import { invokeTool, present } from './tool-router.js';

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

function authenticatedUser(request) {
  const userId = request.headers.get('oai-authenticated-user-id');
  if (!userId) throw Error('Sign in to your private Studio to continue');
  return identifier(userId);
}

async function mcpRoute(request, context) {
  if (request.method !== 'POST')
    return new Response(request.method === 'GET' ? 'Method not allowed' : null, {
      status: 405,
    });
  const message = await request.json();
  if (message.method.startsWith('notifications/'))
    return new Response(null, { status: 202 });
  const result = await handleMcp(message, context);
  if (result === undefined)
    return json({
      jsonrpc: '2.0',
      id: message.id,
      error: { code: -32601, message: 'Method not found' },
    });
  return json({ jsonrpc: '2.0', id: message.id, result });
}

async function downloadRoute(request, url, service) {
  if (request.method !== 'GET') return new Response(null, { status: 405 });
  const parts = url.pathname.split('/');
  if (parts.length !== 4) return new Response('Not found', { status: 404 });
  const asset = await service().download(new GenerationRef(parts[2], parts[3]));
  if (!asset) return new Response('Result not stored', { status: 404 });
  const extension =
    asset.mime === 'image/png' ? 'png' : asset.mime === 'image/webp' ? 'webp' : 'jpg';
  return new Response(asset.body, {
    headers: {
      'content-type': asset.mime,
      'content-disposition': `attachment; filename="flux-composition.${extension}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

async function apiRoute(request, url, service) {
  const application = service();
  if (request.method !== 'POST' || request.headers.get('origin') !== url.origin)
    return json({ error: 'Forbidden' }, 403);
  const body = await request.json();
  if (url.pathname === '/api/connect') return json(await application.connect(body.key));
  if (url.pathname === '/api/disconnect') return json(await application.disconnect());
  if (url.pathname === '/api/tool')
    return json(
      await present(
        await invokeTool(application, body.name, body.arguments || {}),
        url.origin,
      ),
    );
  return json({ error: 'Not found' }, 404);
}

/** Driving adapter: HTTP parsing, authorization, CSRF and wire serialization. */
export function createHttpHandler({ serviceFor, html }) {
  return async function handle(request) {
    const url = new URL(request.url);
    let scopedService;
    const service = () => (scopedService ??= serviceFor(authenticatedUser(request)));
    try {
      if (url.pathname === '/mcp')
        return await mcpRoute(request, { service, origin: url.origin });
      if (url.pathname.startsWith('/download/'))
        return await downloadRoute(request, url, service);
      if (url.pathname.startsWith('/api/'))
        return await apiRoute(request, url, service);
      if (url.pathname === '/' || url.pathname === '/connect')
        return new Response(html.replaceAll('__ORIGIN__', url.origin), {
          headers: {
            'content-type': 'text/html;charset=utf-8',
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
            'referrer-policy': 'no-referrer',
          },
        });
      return new Response('Not found', { status: 404 });
    } catch (error) {
      return json({ error: error.message || 'Request failed' }, 400);
    }
  };
}
