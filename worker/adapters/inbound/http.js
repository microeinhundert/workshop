import {
  requireAuthenticatedUser,
  requireApiWrite,
  requireRequestMethod,
  requireDownloadPath,
  requireDownloadAsset,
} from './guards.js';
import {
  jsonResponse,
  htmlResponse,
  imageResponse,
  previewImageResponse,
  errorResponse,
} from './responses.js';
import { galleryPage, resultPage, batchPage } from './views.js';
import { GenerationRef } from '../../domain/identity.js';
import { handleMcp } from './mcp.js';
import { invokeTool } from './tool-router.js';
import { present } from './tool-presenter.js';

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
    return jsonResponse({
      jsonrpc: '2.0',
      id: message.id,
      error: { code: -32601, message: 'Method not found' },
    });
  return jsonResponse({ jsonrpc: '2.0', id: message.id, result });
}

function generationRef(url) {
  const parts = url.pathname.split('/');
  requireDownloadPath(parts);
  return new GenerationRef(parts[2], parts[3]);
}

async function downloadRoute(request, url, service) {
  requireRequestMethod(request, 'GET');
  const asset = await service().download(generationRef(url));
  requireDownloadAsset(asset);
  return imageResponse(asset);
}

async function imageRoute(request, url, service) {
  requireRequestMethod(request, 'GET');
  const asset = await service().image(
    generationRef(url),
    url.searchParams.get('width') ?? undefined,
    url.searchParams.get('view') ?? undefined,
  );
  return previewImageResponse(asset, request.headers.get('if-none-match'));
}

async function resultRoute(request, url, service, template) {
  requireRequestMethod(request, 'GET');
  const ref = generationRef(url);
  const { result, prompt_details, image_dimensions } = await service().preview(ref);
  return resultPage(template, ref, result, prompt_details, image_dimensions);
}

async function apiRoute(request, url, service) {
  const application = service();
  requireApiWrite(request, url);
  const body = await request.json();
  if (url.pathname === '/api/connect')
    return jsonResponse(await application.connect(body.key));
  if (url.pathname === '/api/disconnect')
    return jsonResponse(await application.disconnect());
  if (url.pathname === '/api/tool')
    return jsonResponse(
      await present(
        await invokeTool(application, body.name, body.arguments || {}),
        url.origin,
      ),
    );
  return jsonResponse({ error: 'Not found' }, 404);
}

/** Driving adapter: HTTP parsing, authorization, CSRF and wire serialization. */
export function createHttpHandler({
  serviceFor,
  html,
  resultHtml,
  galleryHtml,
  batchHtml,
}) {
  return async function handle(request) {
    const url = new URL(request.url);
    let scopedService;
    const service = () =>
      (scopedService ??= serviceFor(requireAuthenticatedUser(request)));
    try {
      if (url.pathname === '/mcp')
        return await mcpRoute(request, { service, origin: url.origin });
      if (url.pathname === '/' || url.pathname === '/generations') {
        requireRequestMethod(request, 'GET');
        service();
        return galleryPage(galleryHtml);
      }
      if (url.pathname.startsWith('/batches/')) {
        requireRequestMethod(request, 'GET');
        const ref = generationRef(url);
        await service().bulkStatus(ref);
        return batchPage(batchHtml, ref);
      }
      if (url.pathname.startsWith('/results/'))
        return await resultRoute(request, url, service, resultHtml);
      if (url.pathname.startsWith('/image/'))
        return await imageRoute(request, url, service);
      if (url.pathname.startsWith('/download/'))
        return await downloadRoute(request, url, service);
      if (url.pathname.startsWith('/api/'))
        return await apiRoute(request, url, service);
      if (url.pathname === '/connect')
        return htmlResponse(html.replaceAll('__ORIGIN__', url.origin));
      return new Response('Not found', { status: 404 });
    } catch (error) {
      return errorResponse(error);
    }
  };
}
