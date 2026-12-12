/**
 * The folders of a docs app that its build reads, below the app: the pages, written and generated, and the examples
 * they embed.
 */
export const SITE_SOURCES = ['content', 'examples'];

/**
 * The file below a docs app's `dist/`, beside `pages/`, in which the build records what it was built from: the hash of
 * every file of {@link SITE_SOURCES}, one line each. A build the Turborepo cache restores brings it along.
 */
export const SOURCE_HASHES_FILE = 'sources.sha256';
