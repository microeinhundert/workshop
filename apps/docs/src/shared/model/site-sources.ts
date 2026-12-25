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
 * The folder React Router names a route's typings by, which it writes into a docs app's own source and which no build
 * reads.
 */
export const TYPINGS_FOLDER = '+types';

/**
 * The file below a docs app's `dist/`, beside `pages/`, in which the build records what it was built from: the hash of
 * every file of {@link SITE_SOURCES} and {@link SHELL_SOURCES}, one line each. A build the Turborepo cache restores
 * brings it along.
 */
export const SOURCE_HASHES_FILE = 'sources.sha256';
