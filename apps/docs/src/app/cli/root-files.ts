import { Array, pipe, String } from 'effect';

import { PAGES_ORIGIN } from '#src/app/vite/site-location.ts';
import type { ProjectMetadata } from '#src/shared/model/project-metadata.ts';

/**
 * The title of the page that lists the documented projects, and the name of the whole docs.
 */
export const ROOT_TITLE = 'Documentation';

/**
 * What the page that lists the documented projects says it is.
 */
export const ROOT_DESCRIPTION = 'The documentation of the projects in this repository, one site each.';

/**
 * The name of the page at the root of the deployment that lists the documented projects.
 */
export const LANDING_FILE = 'index.html';

/**
 * The name of the root's `llms.txt`, which indexes the projects.
 */
export const LLMS_FILE = 'llms.txt';

/**
 * The name of the page Pages answers a path with no file with.
 */
export const NOT_FOUND_FILE = '404.html';

/**
 * The name of the root's sitemap index.
 */
export const SITEMAP_FILE = 'sitemap.xml';

/**
 * Text as HTML shows it as written.
 */
const escapeHtml = (text: string) => {
  return pipe(text, String.replaceAll('&', '&amp;'), String.replaceAll('<', '&lt;'), String.replaceAll('>', '&gt;'), String.replaceAll('"', '&quot;'));
};

/**
 * The path every URL of the deployment starts with, to a project's sub-site.
 */
const projectPath = (basePath: string, project: ProjectMetadata) => {
  return pipe(basePath, String.concat(project.project), String.concat('/'));
};

/**
 * The absolute URL of a path below the deployment.
 */
const absoluteUrl = (path: string) => {
  return String.concat(PAGES_ORIGIN, path);
};

/**
 * The look of the pages the assembler writes: system fonts and colours that keep WCAG AA contrast on their background, in
 * the light and the dark scheme.
 */
const STYLE = `
  :root { color-scheme: light dark; }
  body { margin: 0; font-family: system-ui, sans-serif; line-height: 1.5; color: #1a1a1a; background: #ffffff; }
  main { max-width: 40rem; margin: 0 auto; padding: 3rem 1rem; }
  a { color: #0b5cad; }
  li { margin-block: 1rem; }
  p { margin: 0.25rem 0 0; color: #424242; }
  @media (prefers-color-scheme: dark) {
    body { color: #f2f2f2; background: #121212; }
    a { color: #8ab4f8; }
    p { color: #c4c4c4; }
  }
`;

/**
 * A page of the assembler's own: a document with a title, a description and one main region.
 */
const page = (title: string, description: string, body: string) => {
  return Array.join(
    [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      `<title>${escapeHtml(title)}</title>`,
      `<meta name="description" content="${escapeHtml(description)}">`,
      `<style>${STYLE}</style>`,
      '</head>',
      '<body>',
      '<main>',
      body,
      '</main>',
      '</body>',
      '</html>',
      '',
    ],
    '\n',
  );
};

/**
 * One documented project as a list item: a link to its sub-site and what it says of itself.
 */
const projectItem = (basePath: string) => {
  return (project: ProjectMetadata) => {
    return `<li><a href="${escapeHtml(projectPath(basePath, project))}">${escapeHtml(project.title)}</a><p>${escapeHtml(project.description)}</p></li>`;
  };
};

/**
 * The page at the root of the deployment: the documented projects, each linking its sub-site.
 */
export const landingPage = (projects: readonly ProjectMetadata[], basePath: string) => {
  const items = Array.map(projects, projectItem(basePath));

  return page(ROOT_TITLE, ROOT_DESCRIPTION, `<h1>${ROOT_TITLE}</h1>\n<ul>\n${Array.join(items, '\n')}\n</ul>`);
};

/**
 * The page Pages answers a path with no file with: a way back to the documented projects.
 */
export const notFoundPage = (basePath: string) => {
  return page(`Not found | ${ROOT_TITLE}`, 'There is no page at this address.', `<h1>Not found</h1>\n<p>There is no page at this address.</p>\n<p><a href="${escapeHtml(basePath)}">Back to the documented projects</a></p>`);
};

/**
 * `llms.txt` at the root: the documented projects, each linking its own `llms.txt` by absolute URL.
 */
export const rootLlms = (projects: readonly ProjectMetadata[], basePath: string) => {
  const items = Array.map(projects, (project) => {
    return `- [${project.title}](${absoluteUrl(projectPath(basePath, project))}llms.txt): ${project.description}`;
  });

  return `# ${ROOT_TITLE}\n\n> ${ROOT_DESCRIPTION}\n\n## Projects\n\n${Array.join(items, '\n')}\n`;
};

/**
 * `sitemap.xml` at the root: a sitemap index naming the sitemap of each documented project by absolute URL.
 */
export const rootSitemap = (projects: readonly ProjectMetadata[], basePath: string) => {
  const entries = Array.map(projects, (project) => {
    return `<sitemap><loc>${absoluteUrl(projectPath(basePath, project))}sitemap.xml</loc></sitemap>\n`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Array.join(entries, '')}</sitemapindex>\n`;
};
