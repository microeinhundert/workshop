/**
 * The shared workspace packages release-kit bundles into its build, code and declarations, since they are not
 * published: named once, here. `vite.config.ts` bundles them and `tooling/architecture.ts` lets every role below the
 * composition import them beside `effect`, so a new bundled package is added here and nowhere else.
 */
export const BUNDLED_PACKAGES = ['@microeinhundert/effect-kit', '@microeinhundert/git', '@microeinhundert/kit-foundation', '@microeinhundert/workspaces'];
