import { Context, Option } from 'effect';

/**
 * What a forge call acts on, where the call knows better than the configuration: the working copy it runs in, and the
 * repository (`owner/name`) a command named with `--repo`, `-R` or `GH_REPO`.
 */
export interface ForgeTargetValue {
  readonly folder: Option.Option<string>;
  readonly repository: Option.Option<string>;
}

/**
 * The target of the forge calls of an effect, read by an adapter at each call: the repository of `repository` when
 * given, else the configured one, else the one the working copy `folder` (else the Policy's root) has. A caller that
 * judges a command provides it around its forge reads; without it the forge acts on its own configuration.
 */
export const ForgeTarget = Context.Reference<ForgeTargetValue>('@microeinhundert/harness-kit/features/forge/model/forge-target/ForgeTarget', {
  defaultValue: () => {
    return {
      folder: Option.none(),
      repository: Option.none(),
    };
  },
});
