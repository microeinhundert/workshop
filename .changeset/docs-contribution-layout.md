---
'@microeinhundert/docs': patch
---

The shell owns the layout of a docs contribution: `docsContributionConfig` gives a contribution's `vite.config.ts` its lint exemptions and test run (with a global setup that runs the project's page generator), `contributionSuite` registers the generic checks that drive no browser in one test file (each of the three browser suites has a test file of its own), `markFavicon` builds the favicon from the mark's data, and `schema-reference` reads a JSON Schema for the reference pages. The site's pages are unchanged.
