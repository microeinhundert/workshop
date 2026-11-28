import type { Mount } from '@effect/ui';
import { assert } from '@effect/vitest';

/**
 * What {@link assertNoMount} needs of a scene, which every Effect UI `Scene` is: the step that asserts a mount.
 */
interface MountedScene {
  readonly expectMount: (mount: Mount.Any) => void;
}

/**
 * The start of the message a scene's `expectMount` throws when no rendered mount matches.
 */
const NO_MOUNT = /no rendered mount matches/u;

/**
 * Asserts that no mount the scene has rendered is `mount`. Effect UI's scenes offer no public way to list or query
 * their mounts, only `expectMount`, which throws when none or several match; this tells the two apart by the
 * message `@effect/ui` builds in `findMount` of its `internal/scene.ts` ("no rendered mount matches …"), so a change of
 * that message fails the suites that use it.
 */
export const assertNoMount = (scene: MountedScene, mount: Mount.Any) => {
  assert.throws(() => {
    scene.expectMount(mount);
  }, NO_MOUNT);
};
