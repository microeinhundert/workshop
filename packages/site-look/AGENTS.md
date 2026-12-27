# site-look: agent instructions

Adds to the root `AGENTS.md`.

- **One place**: a colour or a file of the typeface that the root pages of the documentation site and the Storybook share is written here and nowhere else. A project's own colours are its own and stay in its folder.
- **The colours are values, not a stylesheet**, since Storybook's theme takes values; `siteColorStyles` writes the stylesheet from them.
- **A changed colour** is held by the contrast test here and looked at in both places, light and dark. It changes the published site, so it adds a changeset for `@microeinhundert/docs`.
- **The main entry runs in a browser**: nothing of Node.js there. What names a file on this machine is in `./typeface`.
