/**
 * The module the shell's Vite plugin generates for the project a build is for (`docsSitePlugin`).
 */
declare module 'virtual:docs-site' {
  import type { DocsContribution } from '#src/shared/model/contribution.ts';
  import type { CoveredRelease } from '#src/shared/model/covered-release.ts';

  /**
   * The project's contribution, its default export.
   */
  export const CONTRIBUTION: DocsContribution;

  /**
   * The name the sub-site shows in its navigation bar and page titles.
   */
  export const DOCS_TITLE: string;

  /**
   * What the social card shows, for a reader who cannot see it.
   */
  export const SOCIAL_CARD_ALT: string;

  /**
   * The social card as SVG, which the build rasterizes to PNG.
   */
  export const SOCIAL_CARD_SVG: string;

  /**
   * The project's folder name below `projects/`, which its sub-site is served under.
   */
  export const PROJECT: string;

  /**
   * The path every URL of the project's sub-site starts with: the base path of the deployment, then the project.
   */
  export const SITE_BASE: string;

  /**
   * The absolute URL the sub-site is served at, which a page's canonical URL, its Open Graph tags, the sitemap and the
   * files for agents start with.
   */
  export const SITE_URL: string;

  /**
   * The path of the repository's Storybook on the site the sub-site is served by, where a page loads a story from. A
   * preview of the sub-site alone has nothing there.
   */
  export const STORYBOOK_BASE: string;

  /**
   * The absolute URL of the Storybook that is online, which a page links.
   */
  export const STORYBOOK_URL: string;

  /**
   * The web page of the repository the root manifest names in its `repository` field, which every page links;
   * `undefined` where it names none.
   */
  export const REPOSITORY_URL: string | undefined;

  /**
   * The release the pages describe: the npm package the project's profile names, at the version the package's manifest
   * has in the checkout the build is made from. A deployed sub-site is built from the commit the version npm's `latest`
   * names was published from, so there it is that version. `undefined` for a project that publishes no package.
   */
  export const RELEASE: CoveredRelease | undefined;
}
