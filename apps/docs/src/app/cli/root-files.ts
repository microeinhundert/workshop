import { unindent } from '@microeinhundert/effect-kit';
import { Array, pipe, String } from 'effect';

import { FONTS_FOLDER, LATIN_FONT_FILE } from '#src/app/cli/root-style.ts';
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
 * An arrow drawn in the text colour, pointing forward: to follow an entry of the index.
 */
const FORWARD_ARROW = '<svg class="arrow" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M4 10h11.5M11 5l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * An arrow drawn in the text colour, pointing back: to the documented projects.
 */
const BACK_ARROW = '<svg class="back-arrow" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M16 10H4.5M9 5l-5 5 5 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * The line at the foot of every page the assembler writes: the files coding agents read.
 */
const footer = (basePath: string) => {
  return `<footer><p>For coding agents: <a href="${escapeHtml(basePath)}${LLMS_FILE}">llms.txt</a> indexes every project's docs, and <a href="${escapeHtml(basePath)}${SITEMAP_FILE}">sitemap.xml</a> lists their pages.</p></footer>`;
};

/**
 * What a page of the assembler's own holds: its title and description, its main region and the base path its links and
 * typeface are below.
 */
interface RootPage {
  readonly basePath: string;
  readonly body: string;
  readonly description: string;
  readonly stylesheet: string;
  readonly title: string;
}

/**
 * A page of the assembler's own: a document with a title, a description, one main region and the footer, in the
 * typeface below the base path.
 */
const page = ({ basePath, body, description, stylesheet, title }: RootPage) => {
  return Array.join(
    [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      `<title>${escapeHtml(title)}</title>`,
      `<meta name="description" content="${escapeHtml(description)}">`,
      `<link rel="preload" href="${escapeHtml(basePath)}${FONTS_FOLDER}/${LATIN_FONT_FILE}" as="font" type="font/woff2" crossorigin>`,
      `<style>\n${stylesheet}\n</style>`,
      '</head>',
      '<body>',
      '<div class="frame">',
      '<main>',
      body,
      '</main>',
      footer(basePath),
      '</div>',
      '</body>',
      '</html>',
      '',
    ],
    '\n',
  );
};

/**
 * One documented project as an entry of the index: its title and description as one link to its sub-site, and below it
 * the path it is served at and its `llms.txt`.
 */
const projectItem = (basePath: string) => {
  return (project: ProjectMetadata) => {
    const href = escapeHtml(projectPath(basePath, project));

    return Array.join(
      [
        '<li class="project">',
        `<a class="entry" href="${href}">`,
        `<h3>${escapeHtml(project.title)}</h3>`,
        `<p>${escapeHtml(project.description)}</p>`,
        FORWARD_ARROW,
        '</a>',
        `<p class="meta"><span>/${escapeHtml(project.project)}/</span><a href="${href}${LLMS_FILE}">llms.txt</a></p>`,
        '</li>',
      ],
      '\n',
    );
  };
};

/**
 * How many projects the index lists, in words a reader counts with.
 */
const projectCount = (count: number) => {
  if (count === 1) {
    return '1 project';
  }

  return `${count} projects`;
};

/**
 * The page at the root of the deployment: the documented projects as an index, each linking its sub-site and its
 * `llms.txt`.
 */
export const landingPage = (projects: readonly ProjectMetadata[], basePath: string, stylesheet: string) => {
  const items = Array.map(projects, projectItem(basePath));

  const body = Array.join(
    [
      '<header>',
      `<h1>${ROOT_TITLE}</h1>`,
      `<p class="lead">${ROOT_DESCRIPTION}</p>`,
      '</header>',
      '<section aria-labelledby="projects">',
      `<div class="index-head"><h2 id="projects">Projects</h2><span class="count">${projectCount(projects.length)}</span></div>`,
      '<ol class="index">',
      ...items,
      '</ol>',
      '</section>',
    ],
    '\n',
  );

  return page({
    basePath,
    body,
    description: ROOT_DESCRIPTION,
    stylesheet,
    title: ROOT_TITLE,
  });
};

/**
 * The page Pages answers a path with no file with: a way back to the documented projects.
 */
export const notFoundPage = (basePath: string, stylesheet: string) => {
  const body = unindent`
    <header>
    <h1>Not found</h1>
    <p class="lead">There is no page at this address. It may have moved, or the link that led here may be mistyped.</p>
    <p class="back-line"><a href="${escapeHtml(basePath)}" class="back">${BACK_ARROW}Back to the documented projects</a></p>
    </header>
  `;

  return page({
    basePath,
    body,
    description: 'There is no page at this address.',
    stylesheet,
    title: `Not found | ${ROOT_TITLE}`,
  });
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
