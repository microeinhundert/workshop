import { copyMarkdownSuite } from '@microeinhundert/docs/testing';

// The shell's check of the "Copy Markdown" button of every docs page of this project's built sub-site
// (`dist/pages`), in a test file of its own so that it runs beside the other suites that open every page.
copyMarkdownSuite();
