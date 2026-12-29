import { agentFile } from '#src/shared/lib/docs-llms.ts';

/**
 * `llms-full.txt`: every docs page as Markdown in one file for coding agents, prerendered to a static file.
 */
export const loader = (): Promise<Response> => {
  return agentFile('/llms-full.txt');
};
