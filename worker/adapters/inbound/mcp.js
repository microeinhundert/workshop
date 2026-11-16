import { toolResponse, toolFailure, attachmentStarted } from './mcp-responses.js';
import { requireSupportedResourceMethod } from './guards.js';
import { toolList } from './tool-contracts.js';
import { invokeTool } from './tool-router.js';
import { present } from './tool-presenter.js';

export async function handleMcp(message, { service, origin }) {
  const { method, params = {} } = message;
  if (method === 'server/discover')
    return {
      resultType: 'complete',
      supportedVersions: ['2026-07-28'],
      capabilities: { tools: {} },
    };
  if (method === 'initialize')
    return {
      protocolVersion: params.protocolVersion || '2025-11-25',
      serverInfo: { name: 'flux-person-compose-studio', version: '1.0.0' },
      capabilities: { tools: {} },
    };
  if (method === 'tools/list') return { tools: toolList() };
  if (method === 'resources/list') return { resources: [] };
  requireSupportedResourceMethod(method);
  if (method !== 'tools/call') return undefined;
  if (params.name === 'compose_attach_image') attachmentStarted(params.arguments?.file);
  try {
    const data = await invokeTool(service(), params.name, params.arguments || {});
    return toolResponse(params.name, await present(data, origin));
  } catch (error) {
    return toolFailure(params.name, error);
  }
}
