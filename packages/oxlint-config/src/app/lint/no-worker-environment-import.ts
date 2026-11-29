import { defineRule } from 'vite-plus/lint/plugins';

/**
 * Matches the specifier of the module that declares the Worker's bindings.
 */
const WORKER_ENVIRONMENT = /(?:^|\/)worker-environment(?:\.ts)?$/u;

/**
 * Bans importing the Worker's `Environment`, the record of bindings and secrets its `fetch` receives, so no module
 * reads configuration from it: the Worker entry hands it on as the `ConfigProvider` every `Config` reads. The two
 * modules that open a binding (the D1 database and the R2 bucket) and the entry itself are exempt in the lint
 * configuration, with their reason.
 */
export const noWorkerEnvironmentImport = defineRule({
  create: (context) => {
    return {
      ImportDeclaration: (node) => {
        if (!WORKER_ENVIRONMENT.test(node.source.value)) {
          return;
        }

        context.report({
          messageId: 'workerEnvironment',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow importing the Worker environment record outside the Worker entry and the modules that open a binding.',
    },
    messages: {
      workerEnvironment: 'Configuration never comes from the Worker `env` record. Read it with `Config`, which the Worker entry backs with the record; only a module that opens a binding takes `Environment`, and its lint exemption says why.',
    },
    type: 'problem',
  },
});
