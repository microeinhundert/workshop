import { afterAll, beforeEach } from 'vitest';
import { commands } from 'vitest/browser';

// Before the stories of the file are loaded, which can be stuck as well.
await commands.watchPage('to load its stories');

beforeEach(async ({ task }) => {
  await commands.watchPage(`the story "${task.fullTestName}"`);
});

afterAll(async () => {
  await commands.watchPage(null);
});
