/**
 * The folders of a docs app that its build reads, below the app: the pages, written and generated, the examples they
 * embed, and the app's own source, its contribution to the shell.
 */
export const SITE_SOURCES = ['content', 'examples', 'src'];

/**
 * The source of the docs shell, whose app every docs app is built with, below the repository's root.
 */
export const SHELL_SOURCES = 'apps/docs/src';

/**
 * The glossary the pages of a docs app link their words to, below the folder of its project.
 */
export const PROJECT_GLOSSARY = 'GLOSSARY.md';

/**
 * The folder React Router names a route's typings by, which it
 * writes into a docs app's own source and which no build reads.
 */
export const TYPINGS_FOLDER = '+types';

/**
 * The folder the build lays the site out in, below the docs app, as GitHub Pages serves it below the base path.
 */
export const BUILT_SITE = 'dist/pages';

/**
 * The file of a folder that Pages serves at the folder's path.
 */
export const INDEX_FILE = 'index.html';

/**
 * The file below a docs app's `dist/`, beside `pages/`, in which the build records what it was built
 * from: the hash of every file of {@link SITE_SOURCES} and {@link SHELL_SOURCES} and of the
 * {@link PROJECT_GLOSSARY}, one line each. A build the task cache restores brings it along.
 */
export const SOURCE_HASHES_FILE = 'sources.sha256';

/**
 * The file beside {@link SOURCE_HASHES_FILE} in which the build records the base
 * path its pages are for, which is in every link of theirs and in no source.
 */
export const BASE_PATH_FILE = 'base-path.txt';
