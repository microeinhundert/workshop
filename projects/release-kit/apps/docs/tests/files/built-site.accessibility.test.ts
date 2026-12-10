import { accessibilitySuite } from '@microeinhundert/docs/tests/suites/accessibility-suite.ts';

// The shell's axe check of every page of this project's built sub-site (`dist/pages`), in a test file of its own so
// that it runs beside the other browser suites and CI's shards can spread them.
accessibilitySuite();
