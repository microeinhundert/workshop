import { unindent } from '@microeinhundert/effect-kit';
import { LATIN_FONT_FILE } from '@microeinhundert/site-look/typeface';
import { Array, Function, Option, pipe, String } from 'effect';

import { FONTS_FOLDER } from '#src/app/cli/root-style.ts';
import { PAGES_ORIGIN } from '#src/app/vite/site-location.ts';
import type { CoveredRelease } from '#src/shared/model/covered-release.ts';
import type { ProjectMetadata } from '#src/shared/model/project-metadata.ts';
import type { SitePart } from '#src/shared/model/site-part.ts';

/**
 * What the files at the site's root tell of: the documented projects, the other parts of the site and the base path all
 * of them are served below.
 */
export interface RootFiles {
  readonly basePath: string;
  readonly parts: readonly SitePart[];
  readonly projects: readonly ProjectMetadata[];
}

/**
 * The title of the page that lists the documented projects, and the name of the whole docs.
 */
const ROOT_TITLE = 'Documentation';

/**
 * What the page that lists the documented projects says it is.
 */
const ROOT_DESCRIPTION = 'The documentation of the projects in this repository, one site each.';

/**
 * What the parts of the site that belong to no project are listed under.
 */
const PARTS_TITLE = 'Across the projects';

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
 * Text as HTML shows it as written.
 */
const escapeHtml = (text: string) => {
  return pipe(text, String.replaceAll('&', '&amp;'), String.replaceAll('<', '&lt;'), String.replaceAll('>', '&gt;'), String.replaceAll('"', '&quot;'));
};

/**
 * The path every URL of the deployment starts with, to what is served in one folder of it.
 */
const folderPath = (basePath: string, folder: string) => {
  return pipe(basePath, String.concat(folder), String.concat('/'));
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
 * The line at the foot of every page the assembler writes: the file coding agents start from, which links that of each
 * project.
 */
const footer = (basePath: string) => {
  return `<footer><p>For coding agents: <a href="${escapeHtml(basePath)}${LLMS_FILE}">llms.txt</a> indexes every project's docs.</p></footer>`;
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
 * What an entry of the index shows: the title and description of what it leads to, the folder that is served in, and
 * the line on its release, empty where it can have none.
 */
interface IndexEntry {
  readonly description: string;
  readonly folder: string;
  readonly title: string;
  readonly version: string;
}

/**
 * An entry of the index. Its title is its one link, which the stylesheet stretches over the whole entry, so that a
 * press anywhere on it follows the link and a screen reader names the link by the title alone.
 */
const indexItem = (basePath: string, { description, folder, title, version }: IndexEntry) => {
  return Array.join(['<li class="entry">', '<div class="name">', `<h3><a href="${escapeHtml(folderPath(basePath, folder))}">${escapeHtml(title)}</a></h3>`, version, '</div>', `<p>${escapeHtml(description)}</p>`, FORWARD_ARROW, '</li>'], '\n');
};

/**
 * The line on the release a project's docs describe, the one its pages name, and in its place, where the project's
 * build names none, that there is none.
 */
const versionLine = (release: Option.Option<CoveredRelease>) => {
  const text = Option.match(release, {
    onNone: Function.constant('No npm release'),
    onSome: ({ version }) => {
      return `v${version}`;
    },
  });

  return `<p class="version">${escapeHtml(text)}</p>`;
};

/**
 * One documented project as an entry of the index, which leads to its sub-site.
 */
const projectItem = (basePath: string) => {
  return ({ description, project, release, title }: ProjectMetadata) => {
    return indexItem(basePath, {
      description,
      folder: project,
      title,
      version: versionLine(Option.fromUndefinedOr(release)),
    });
  };
};

/**
 * The section of the page that lists the parts of the site that belong to no project, empty where there is none.
 */
const partsSection = ({ basePath, parts }: RootFiles) => {
  return Array.match(parts, {
    onEmpty: Function.constant(''),
    onNonEmpty: (listed) => {
      const items = Array.map(listed, ({ description, path, title }) => {
        return indexItem(basePath, {
          description,
          folder: path,
          title,
          version: '',
        });
      });

      return Array.join(['<section aria-labelledby="parts">', `<h2 id="parts">${PARTS_TITLE}</h2>`, '<ul class="index">', ...items, '</ul>', '</section>'], '\n');
    },
  });
};

/**
 * The page at the root of the deployment: the documented projects as an index, each with the release its docs describe
 * and leading to its sub-site, and below them the other parts of the site.
 */
export const landingPage = (files: RootFiles, stylesheet: string) => {
  const { basePath, projects } = files;
  const items = Array.map(projects, projectItem(basePath));

  const body = Array.join(
    ['<header>', `<h1>${ROOT_TITLE}</h1>`, `<p class="lead">${ROOT_DESCRIPTION}</p>`, '</header>', '<section aria-labelledby="projects">', '<h2 id="projects">Projects</h2>', '<ul class="index">', ...items, '</ul>', '</section>', partsSection(files)],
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
 * `llms.txt` at the root: the documented projects, each linking its own `llms.txt` by absolute URL, and the other
 * parts of the site, each linking its first page.
 */
export const rootLlms = ({ basePath, parts, projects }: RootFiles) => {
  const items = Array.map(projects, (project) => {
    return `- [${project.title}](${absoluteUrl(folderPath(basePath, project.project))}llms.txt): ${project.description}`;
  });

  const others = Array.map(parts, ({ description, path, title }) => {
    return `- [${title}](${absoluteUrl(folderPath(basePath, path))}): ${description}`;
  });

  const section = Array.isReadonlyArrayEmpty(others) ? '' : `\n## ${PARTS_TITLE}\n\n${Array.join(others, '\n')}\n`;

  return `# ${ROOT_TITLE}\n\n> ${ROOT_DESCRIPTION}\n\n## Projects\n\n${Array.join(items, '\n')}\n${section}`;
};
