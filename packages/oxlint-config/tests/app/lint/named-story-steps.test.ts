import { namedStorySteps } from '#src/app/lint/named-story-steps.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of an action in no named stage.
 */
const ERROR = {
  messageId: 'unnamedStage',
};

ruleTester.run('house/named-story-steps', namedStorySteps, {
  invalid: [
    {
      code: "Open.test('closes', async ({ canvas, userEvent }) => { await userEvent.click(canvas.getByRole('button')); await pressKeys('{Escape}'); });",
      errors: [ERROR, ERROR],
    },
    {
      code: "Open.test('closes', SMALLEST_WINDOW, async ({ step }) => { await step('Tab goes to it', async () => { await pressKeys('{Tab}'); }); await pressKeys('{Escape}'); });",
      errors: [ERROR],
    },
    {
      code: "export const Closed = meta.story({ play: async ({ canvas }) => { await fireEvent.change(canvas.getByRole('slider')); await fireEvent.change(canvas.getByRole('slider')); } });",
      errors: [ERROR, ERROR],
    },
    {
      code: "Open.test('moves', async ({ args }) => { await pressKeys('{Tab}'); await Promise.all([1, 2].map(async () => { await pressKeys('{ArrowRight}'); })); });",
      errors: [ERROR, ERROR],
    },
  ],
  valid: [
    "Open.test('tells of a press', async ({ args, canvas, userEvent }) => { await userEvent.click(canvas.getByRole('button')); await expect(args.onPress).toHaveBeenCalledOnce(); });",
    "Open.test('closes', async ({ step }) => { await step('Tab goes to it', async () => { await pressKeys('{Tab}'); }); await step('Escape closes it', async () => { await pressKeys('{Escape}'); }); });",
    "Open.test('is pressed', async ({ canvas }) => { const user = userEvent.setup(); await userEvent.click(canvas.getByRole('button')); });",
    "const movedBy = async (keys: string) => { await pressKeys('{Tab}'); await pressKeys(keys); };",
    "Open.test('shows it', async ({ canvas }) => { await expect(canvas.getByRole('button')).toBeVisible(); await expect(canvas.getByRole('link')).toBeVisible(); });",
  ],
});
