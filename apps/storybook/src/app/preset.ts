import type { ServerApp } from 'storybook/internal/types';

import { refusePages } from '#src/shared/lib/refuse-pages.ts';

/**
 * The path below which agents ask the Storybook at work (`@storybook/addon-mcp`).
 */
const AGENTS_PATH = '/mcp';

/**
 * What the shell adds to Storybook as an addon of its own, by the names Storybook gives them: the module that runs in
 * the window round the stories. A configuration cannot name one itself.
 */
export const managerEntries = (entries: readonly string[] = []): readonly string[] => {
  return [...entries, `${import.meta.dirname}/ui/manager.ts`];
};

/**
 * What the shell adds to the server of a Storybook at work: no web page asks it what an agent may.
 */
export const experimental_devServer = (app: ServerApp): ServerApp => {
  return app.use(AGENTS_PATH, refusePages);
};
