/**
 * The docs deploy is a release-kit Project rooted at the docs shell (spec #1280): one GitHub Pages site, the shell and
 * every project's docs app assembled (`includeDependents`, so a change to a docs app needs a changeset covering the
 * site), released again after every release of a package the docs document (`follows`). Its build task, `site`, builds
 * the shell's dependents under the base path Pages serves the site at and assembles them into `dist/site`. The one lane
 * deploys on release, with no approval: Pages has no platform approval, and CI has verified the commit.
 *
 * A plain object rather than `defineConfig(…)`: the shell is a library, which may not depend on the release tool (the
 * root `turbo.json`'s boundaries), and `defineConfig` returns its argument unchanged.
 */
const release = {
  lanes: {
    prod: {
      approval: false,
      source: 'release',
    },
  },
  name: 'docs',
  targets: [
    {
      buildTask: 'site',
      // release-kit joins once its docs app ships with it (#1636): release-kit refuses to follow a package that does not
      // feed the site.
      follows: ['@microeinhundert/harness-kit'],
      includeDependents: true,
      kind: 'pages',
      outputDirectory: 'dist/site',
      workspace: '@microeinhundert/docs',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
};

export default release;
