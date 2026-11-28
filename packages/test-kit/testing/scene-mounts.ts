import type { Mount } from '@effect/ui';
import { assert } from '@effect/vitest';

/**
 * What {@link assertNoMount} needs of a scene, which every Effect UI `Scene` is: the step that asserts a mount.
 */
interface MountedScene {
  readonly expectMount: (mount: Mount.Any) => void;
}

/**
 * The words of the message a scene's `expectMount` throws when no rendered mount matches, after the step's name.
 */
const NO_MOUNT = /no rendered mount matches/u;

/**
 * Asserts that no mount of the scene's own component is `mount`: the same definition, with equal args. Effect UI's
 * scenes offer no public way to list their mounts, only `expectMount`, which throws when none or several match, and
 * counts only the scene's component's mounts (its elements', those in content it passes to a child's slots and those
 * of the parts it owns; `Scene.ts` of `@effect/ui/testing`). This passes only when `expectMount` throws the message
 * `findMount` of `@effect/ui`'s `internal/scene.ts` builds for no match (`<step>: no rendered mount matches …`); it
 * fails when the mount is there, when several match, or on any other error, so a change of that message fails the
 * suites that use it rather than passing them.
 */
export const assertNoMount = (scene: MountedScene, mount: Mount.Any) => {
  assert.throws(() => {
    scene.expectMount(mount);
  }, NO_MOUNT);
};
