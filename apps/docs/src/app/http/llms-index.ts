import { agentFile } from '#src/shared/lib/docs-llms.ts';

/**
 * `llms.txt`: the index of every docs page for coding agents, each linking its Markdown, prerendered to a static file.
 */
export const loader = (): Promise<Response> => {
  return agentFile('/llms.txt');
};
