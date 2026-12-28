# The Launcher's design system

The Launcher's parts and their stories are its design system, shown in the repository's Storybook. For any work on them, follow [Working on stories](../../../../apps/storybook/AGENTS.md#working-on-stories-in-any-workspace) first: which of the Storybook skills to read, how to run its commands from `apps/launcher/` so that nothing leaves this Mac, and which of our rules win over a guide's.

- **A new part** in `src/shared/ui/` comes with its stories in the same change, or `tests/files/design-system.test.ts` fails.
- **A new part, token or screen** follows [Add a part](../../apps/launcher/README.md#add-a-part), which also says when not to add one.
- **The comments in `tokens.css` are read by people**: the Storybook's pages show the words before the first colon as the name of a group, and the rest as what it is for.
- **A story reaches a part by role, name, text and props**, never by element or class, so that a part can be built anew behind them. The marks on the pages of Foundations name places of the layout by class and are the exception.
- **A changed look** changes its pictures in `tests/pictures/`: look at each before you keep it, and name them in the pull request.
- **A change to the Launcher** adds [a changeset](../../../../docs/conventions/releases.md) for the site its stories are published with (`@microeinhundert/docs`), an empty one where no story changes.
