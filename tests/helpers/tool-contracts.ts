import { toolList } from '@/app/mcp/tool-contracts';

/**
 * Published MCP contract of one tool, untyped so tests can probe its JSON schema.
 */
export const toolContract = (name: string): any => {
  return toolList().find((tool) => {
    return tool.name === name;
  });
};
