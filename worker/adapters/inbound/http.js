import {
  requireAuthenticatedUser,
  requireApiWrite,
  requireRequestMethod,
  requireDownloadPath,
  requireDownloadAsset,
} from './guards.js';
import { ForbiddenError, HttpResponseError } from './errors.js';
import { GenerationRef } from '../../domain/identity.js';
import { handleMcp } from './mcp.js';
import { invokeTool, present } from './tool-router.js';

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

async function mcpRoute(request, context) {
  requireRequestMethod(
    request,
    'POST',
    request.method === 'GET' ? 'Method not allowed' : null,
  );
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
  requireRequestMethod(request, 'GET');
  const parts = url.pathname.split('/');
  requireDownloadPath(parts);
  const asset = await service().download(new GenerationRef(parts[2], parts[3]));
  requireDownloadAsset(asset);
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
  requireApiWrite(request, url);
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
    const service = () =>
      (scopedService ??= serviceFor(requireAuthenticatedUser(request)));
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
      if (error instanceof HttpResponseError)
        return new Response(error.body, { status: error.httpStatus });
      return json(
        { error: error.message || 'Request failed' },
        error instanceof ForbiddenError ? 403 : 400,
      );
    }
  };
}
