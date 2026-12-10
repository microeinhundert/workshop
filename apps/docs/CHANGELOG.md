# @microeinhundert/docs

## 0.1.1

### Patch Changes

- 818bc04: The shell owns the layout of a docs contribution: `docsContributionConfig` gives a contribution's `vite.config.ts` its lint exemptions and test run (with a global setup that runs the project's page generator), `contributionSuite` registers every generic check in one test file, `markFavicon` builds the favicon from the mark's data, and `schema-reference` reads a JSON Schema for the reference pages. The site's pages are unchanged.
- Follows [`@microeinhundert/harness-kit` 1.1.2](https://github.com/microeinhundert/workshop/releases/tag/harness-kit%401.1.2).
- Follows [`@microeinhundert/release-kit` 0.1.0](https://github.com/microeinhundert/workshop/releases/tag/release-kit%400.1.0).

## 0.1.0

### Minor Changes

- The first release of the docs site through the release tool: the docs shell and every project's docs, assembled into one GitHub Pages site, built once into the release's site tarball and deployed from its GitHub Release. The site is released again after every release of a package it documents.
