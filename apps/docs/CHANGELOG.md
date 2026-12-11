# @microeinhundert/docs

## 0.1.2

### Patch Changes

- 1efcc14: The guides gain what only the packages' READMEs said. release-kit: the workflow's inputs, secret and permissions per job, the temporary tag the verify job runs CI on, where a `release.config.ts` must sit, how it is loaded, what a manual run without inputs does, approving on npmjs.com, what `setup` deletes and what the npm token must be allowed to do. harness-kit: what a version bump means for a configuration, the `latest` and `next` channels and where to read what changed. workspace-checks: the shape of `--json`, the failures a program handles, the package's exports and where a Check written in code resolves its paths.
- e541217: Each of the three suites that drive a browser over a docs contribution's built site has a test file of its own, so `contributionSuite` registers only the generic checks that drive no browser. The site's pages are unchanged.
- 5826731: The site gains workspace-checks' docs at `/workspace-checks/`: getting started, the configuration, the baseline, the built-in Checks, writing your own Checks, the command line with its exit codes, how it differs from the harness kit, and a reference of every command, configuration key and built-in Check generated from its code. A type in a generated reference that is an alternative of the same type more than once is written once (`object[]`, not `(object | object)[]`).

## 0.1.1

### Patch Changes

- 818bc04: The shell owns the layout of a docs contribution: `docsContributionConfig` gives a contribution's `vite.config.ts` its lint exemptions and test run (with a global setup that runs the project's page generator), `contributionSuite` registers every generic check in one test file, `markFavicon` builds the favicon from the mark's data, and `schema-reference` reads a JSON Schema for the reference pages. The site's pages are unchanged.
- Follows [`@microeinhundert/harness-kit` 1.1.2](https://github.com/microeinhundert/workshop/releases/tag/harness-kit%401.1.2).
- Follows [`@microeinhundert/release-kit` 0.1.0](https://github.com/microeinhundert/workshop/releases/tag/release-kit%400.1.0).

## 0.1.0

### Minor Changes

- The first release of the docs site through the release tool: the docs shell and every project's docs, assembled into one GitHub Pages site, built once into the release's site tarball and deployed from its GitHub Release. The site is released again after every release of a package it documents.
