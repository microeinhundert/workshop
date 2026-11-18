import { Array, Option } from 'effect';

import { toolList } from '@/app/mcp/tool-contracts';

/**
 * Published MCP contract of one tool, untyped so tests can probe its JSON schema.
 */
export const toolContract = (name: string): any => {
  const contract = Array.findFirst(toolList(), (tool) => {
    return tool.name === name;
  });

  return Option.getOrUndefined(contract);
};
