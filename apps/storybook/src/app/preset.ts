/**
 * What the shell adds to Storybook as an addon of its own, by the names Storybook gives them: the module that runs in
 * the window round the stories. A configuration cannot name one itself.
 */
export const managerEntries = (entries: readonly string[] = []): readonly string[] => {
  return [...entries, `${import.meta.dirname}/ui/manager.ts`];
};
