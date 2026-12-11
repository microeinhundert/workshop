# Browser references

`npm run browser-tests -- capture` (in `projects/studio/apps/browser-tests/`, see its [README](../../../browser-tests/README.md)) writes this folder and `verify` holds the Site to it:

- `screenshots/<state>/`: the screenshot of every page of the state at every capture width, and the text the page showed (`<page>.<width>.txt`). Both are committed: the text is the baseline `capture` and `verify` diff a page's text against, since a changed heading on a page that is mostly one image stays within the screenshot tolerance. Two captures of the same Site write identical files, so a capture leaves `git status` clean until a page really changes; commit the changed `.txt` files with the screenshots.
