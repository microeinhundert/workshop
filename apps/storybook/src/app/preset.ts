import type { Channel } from 'storybook/internal/channels';
import { REQUEST_WHATS_NEW_DATA } from 'storybook/internal/core-events';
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

/**
 * What the shell takes from the talk between that server and its window: the question for Storybook's news. The window
 * asks it whenever it opens, and the server would fetch the answer from Storybook's site, also with the news turned
 * off, which only hides them.
 */
export const experimental_serverChannel = (channel: Channel): Channel => {
  channel.removeAllListeners(REQUEST_WHATS_NEW_DATA);

  return channel;
};
