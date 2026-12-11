import { copyMarkdownSuite } from '@microeinhundert/docs/tests/suites/copy-markdown-suite.ts';

// The shell's check of the "Copy Markdown" button of every docs page of this project's built sub-site (`dist/pages`),
// in a test file of its own so that it runs beside the other browser suites and CI's shards can spread them.
copyMarkdownSuite();
