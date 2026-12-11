import { CheckIdSchema, defineConfig } from '@microeinhundert/workspace-checks';
import { Result } from '@microeinhundert/workspace-checks/effect';

import { TODO_FREE } from './todo-free.ts';

export default defineConfig({
  checks: [
    { id: 'broken-link', use: 'broken-link' },
    Result.getOrThrow(
      TODO_FREE.requireCheck(
        {
          folder: 'src',
        },
        {
          id: CheckIdSchema.make('todo-free'),
        },
      ),
    ),
  ],
});
