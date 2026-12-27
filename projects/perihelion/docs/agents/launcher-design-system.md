# The Launcher's design system

The Launcher's parts and their stories are its design system, shown in the repository's Storybook. For any work on them, follow [Working on stories](../../../../apps/storybook/AGENTS.md#working-on-stories-in-any-workspace) first: which of the Storybook skills to read, how to run its commands from `apps/launcher/` so that nothing leaves this Mac, and which of our rules win over a guide's.

- **A new part** in `src/shared/ui/` comes with its stories in the same change, or `tests/files/design-system.test.ts` fails.
- **A changed look** changes its pictures in `tests/pictures/`: look at each before you keep it, and name them in the report.
- **A change to the Launcher** adds a changeset for the site its stories are published with (`@microeinhundert/docs`), an empty one where no story changes.
