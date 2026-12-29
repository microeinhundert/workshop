import { DOCS_ROUTE, type DocsBand, type DocsHighlight, type DocsInstall, type DocsLink, type ReadingPath } from '@microeinhundert/docs';

/**
 * What the landing page says Perihelion is, as its lead and its description.
 */
export const PITCH = 'Perihelion is a concert stage rendered in Unreal Engine. Aim its lights, draw with its lasers and fire its flames with plain JSON requests.';

/**
 * The landing page's headline: what a reader does with the stage.
 */
export const HEADLINE = 'Light a concert with one request.';

/**
 * What the band of what the stage takes says it is.
 */
export const HIGHLIGHTS_BAND: DocsBand = {
  lead: 'Everything the Show moves, you can move too.',
  title: 'Why use it',
};

/**
 * What a reader can program, below the opening.
 */
export const HIGHLIGHTS: readonly DocsHighlight[] = [
  {
    description: 'Aim, dim and colour them, zoom, and put gobos, prisms and framing blades in the beam. By group or one head at a time.',
    title: '498 moving heads',
  },
  {
    description: 'A fan of beams, a sheet of light, a tunnel or a wave, placed and turned in degrees.',
    title: '26 lasers',
  },
  {
    description: 'One request changes the Act, the two colours, the screens, or fires the flames, the smoke and the confetti.',
    title: 'The whole Stage at once',
  },
  {
    description: 'What you set wins over the built-in Show, field by field, until you release it. A head you only dim keeps moving.',
    title: 'A Show that never stops',
  },
];

/**
 * What the demo's band says it shows.
 */
export const DEMO_BAND: DocsBand = {
  lead: 'Real requests, each with the picture the Stage rendered for it.',
  title: 'See it work',
};

/**
 * The command that builds the stage, and the guide that goes on from there.
 */
export const INSTALL: DocsInstall = {
  command: 'npm run unreal:build --workspace=@microeinhundert/perihelion-stage',
  guide: {
    label: 'See what it needs and what comes next',
    to: `${DOCS_ROUTE}/getting-started`,
  },
  title: 'Install',
};

/**
 * The two ways through the docs: a first look, and the whole Show.
 */
export const READING_PATHS: readonly ReadingPath[] = [
  {
    anchor: 'light-it-up',
    lead: 'From a dark terminal to a Rail of red beams.',
    pages: [
      {
        description: 'Build the Stage, start it and light a Rail with your first request.',
        title: 'Get started',
        to: `${DOCS_ROUTE}/getting-started`,
      },
      {
        description: 'Why your values win, how long they stay, and how to give them back.',
        title: 'Playback and the Programmer',
        to: `${DOCS_ROUTE}/lights/playback-and-programmer`,
      },
      {
        description: 'Aim a head, colour a group and put an image in the beam.',
        title: 'Program the moving heads',
        to: `${DOCS_ROUTE}/lights/heads`,
      },
    ],
    title: 'Light it up',
  },
  {
    anchor: 'run-the-show',
    lead: 'Everything beside the heads.',
    pages: [
      {
        description: 'Fans, sheets and tunnels, and how to make them move.',
        title: 'Program the lasers',
        to: `${DOCS_ROUTE}/lights/lasers`,
      },
      {
        description: 'The clock, the Act, the two colours and the brightness of the screens.',
        title: 'Program the whole Stage',
        to: `${DOCS_ROUTE}/lights/show`,
      },
      {
        description: 'Jump to a moment, hold it, and watch from one of seven places.',
        title: 'Move the Show and choose a View',
        to: `${DOCS_ROUTE}/lights/transport-and-views`,
      },
    ],
    title: 'Run the Show',
  },
];

/**
 * The other main ways into the docs, for a reader who knows what they need.
 */
export const MORE_LINKS: readonly DocsLink[] = [
  {
    description: 'The routes, the form of a request, the refusals and the state over WebSocket.',
    title: 'Remote Control',
    to: `${DOCS_ROUTE}/remote-control/requests`,
  },
  {
    description: 'The typed client for TypeScript, and the command line for a shell.',
    title: 'From code and the shell',
    to: `${DOCS_ROUTE}/clients/client`,
  },
  {
    description: 'Every command with every field, its range and what it does.',
    title: 'API reference',
    to: `${DOCS_ROUTE}/reference/set-transport`,
  },
];
