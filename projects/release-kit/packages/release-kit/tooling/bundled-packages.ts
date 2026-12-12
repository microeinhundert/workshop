/**
 * The shared workspace packages release-kit bundles into its build, code and declarations, since they are not
 * published: named once, here. `vp pack` bundles them as devDependencies without being told, and
 * `tooling/architecture.ts` lets every role below the composition import them beside `effect`, so a new bundled
 * package is a devDependency added here.
 */
export const BUNDLED_PACKAGES = ['@microeinhundert/effect-kit', '@microeinhundert/git', '@microeinhundert/kit-foundation', '@microeinhundert/workspaces'];
