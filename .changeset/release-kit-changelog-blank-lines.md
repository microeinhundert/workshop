---
'@microeinhundert/release-kit': patch
---

The release pull request writes the blank lines of a changeset's summary into `CHANGELOG.md` as empty lines, instead of the two spaces Changesets' changelog modules indent them with, so a changeset of several paragraphs no longer fails a formatter's check of the changelog. The other lines of the summary keep their indentation under the entry.
