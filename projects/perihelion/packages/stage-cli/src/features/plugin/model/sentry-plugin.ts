import { Option } from 'effect';

import type { PluginPin } from '#src/features/plugin/model/plugin-pin.ts';
import type { EnginePlatform } from '#src/shared/model/engine-platform.ts';

/**
 * Sentry's plugin for Unreal, from its releases on GitHub (MIT). It is built for Unreal
 * 5.8, the newest one its makers name, and compiles against 5.9. This is the one place
 * that names its version and its hash: with another one, the patch has to apply again.
 *
 * Of the archive's 353 MB a system needs 9: the runtime module, Sentry's C++ SDK for it and the license. Left out
 * are the other systems, the editor's module and the plugin's scripts, which upload debug symbols.
 */
export const sentryPlugin = ({ name }: EnginePlatform): PluginPin => {
  return {
    address: 'https://github.com/getsentry/sentry-unreal/releases/download/1.29.0/sentry-unreal-1.29.0-engine5.8.zip',
    entries: ['LICENSE', 'Sentry.uplugin', 'Source/Sentry/*', `Source/ThirdParty/${name}/Native/*`],
    name: 'Sentry',
    patch: Option.some('tooling/sentry/sentry-unreal.patch'),
    sha256: '87815106f64dcc212603a60a143d0d90f11779bf866db5d3c97af438ea8591fe',
    size: 353_001_253,
    version: '1.29.0',
  };
};
