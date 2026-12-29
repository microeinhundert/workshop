import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { fumadocsMdx } from 'fumadocs-mdx/vite';
import type { UserConfig } from 'vite-plus';

import { docsSitePlugin } from '#src/app/vite/docs-site-plugin.ts';
import { environmentBasePath, repositoryRootOf, siteLocation } from '#src/app/vite/site-location.ts';
import { sourceRecordPlugin } from '#src/app/vite/source-record-plugin.ts';
import type { DocsProfile } from '#src/shared/model/contribution.ts';

/**
 * The module of a project's docs app that exports its contribution, below the app's folder.
 */
const CONTRIBUTION_MODULE = 'src/app/contribution.ts';

/**
 * The stylesheet of a project's docs app that carries its look (its colours and the styles of its components), below
 * the app's folder, which the shell's `app.css` imports under {@link CONTRIBUTION_STYLES}.
 */
const CONTRIBUTION_STYLESHEET = 'src/app/contribution.css';

/**
 * The import name the shell's `app.css` reaches the project's stylesheet by.
 */
export const CONTRIBUTION_STYLES = 'docs-contribution-styles';

/**
 * What a project's `vite.config.ts` gives the shell: its docs app's
 * folder, and what differs when the shell builds its own fixture instead.
 */
interface DocsSiteOptions {
  /**
   * The base path of the deployment; the value of the environment when omitted.
   */
  readonly basePath?: string;
  /**
   * The folder of the project's docs app, `projects/<project>/apps/docs`, which holds its contribution.
   */
  readonly directory: string;
  /**
   * Whether the config is for a build with React Router, rather than a test run that only needs the contribution.
   */
  readonly framework?: boolean;
  /**
   * What the project says of its docs, which names the npm package they document.
   */
  readonly profile: DocsProfile;
  /**
   * The folder whose `package.json` names the repository the pages link;
   * the repository's root, four folders above the app's, when omitted.
   */
  readonly repositoryRoot?: string;
  /**
   * Vite's root, where `content/docs` and the `defineDocs` call's folder are read from; the app's folder when omitted.
   */
  readonly root?: string;
}

/**
 * The parts of the Vite configuration every docs app shares: the base its sub-site is served under, the plugins that
 * read its sources when a build starts (first, so no other plugin reads a page before), compile its MDX, style it,
 * route it and tell the shell's app which project it builds, and the stylesheet alias. A
 * project's `vite.config.ts` adds its lint and test configuration.
 */
export const docsSiteConfig = ({ basePath = environmentBasePath(), directory, framework = true, profile, repositoryRoot = repositoryRootOf(directory), root = directory }: DocsSiteOptions): UserConfig => {
  const location = siteLocation(directory, basePath);

  const site = docsSitePlugin({
    contributionModule: `${directory}/${CONTRIBUTION_MODULE}`,
    location,
    profile,
    repositoryRoot,
  });

  return {
    // The build's asset URLs start with the path the sub-site is
    // served under, as React Router's `basename` does for routes.
    base: location.base,
    plugins: framework ? [sourceRecordPlugin(directory), fumadocsMdx(), tailwindcss(), site, reactRouter()] : [fumadocsMdx(), tailwindcss(), site],
    resolve: {
      alias: {
        [CONTRIBUTION_STYLES]: `${directory}/${CONTRIBUTION_STYLESHEET}`,
      },
    },
    // React Router finds its configuration below Vite's root, which is the working directory unless set, so a run
    // from the repository root would look for `react-router.config.ts` there.
    root,
  };
};
