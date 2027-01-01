/**
 * The docs deploy is a release-kit Project rooted at the docs shell (spec #1280): one GitHub Pages site, the shell and
 * every project's docs app assembled (`includeDependents`, so a change to a docs app needs a changeset covering the
 * site), with every shared app that is a part of the site and the workspaces that one is built from (`bundles`, since
 * they are its development dependents), released again after every release of a package the docs document (`follows`).
 * Its build script, `site`, builds them all under the base path Pages serves the site at and assembles them into
 * `dist/site`. A test never reaches the site (`ignore`). The one lane
 * deploys on release, with no approval: Pages has no platform approval, and CI has verified the commit.
 *
 * A plain object rather than `defineConfig(…)`: the shell is a library, which may not depend on the release tool (the
 * `workspace-boundaries` Check), and `defineConfig` returns its argument unchanged.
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
      buildScript: 'site',
      bundles: ['@microeinhundert/flow-map', '@microeinhundert/owner-dashboard-page', '@microeinhundert/perihelion-launcher', '@microeinhundert/storybook'],
      follows: ['@microeinhundert/harness-kit', '@microeinhundert/release-kit', '@microeinhundert/workspace-checks'],
      ignore: ['tests/**'],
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
