# pull-request-artifacts: agent instructions

Adds to the root `AGENTS.md`.

- **A picture can come from code nobody trusts**: `browser-tests report` reads files that the code of a pull request wrote, with a token that can write. So `webPicture` takes a PNG alone, by its first bytes, and a page holds what was decoded and written anew, never the bytes of a file. Keep both, and escape every text of a page.
- **`sharp` is loaded when a picture is read**, since a command line that starts on every commit imports this package.
- **An artifact names no commit**: GitHub hides one of an older commit after the next push.
