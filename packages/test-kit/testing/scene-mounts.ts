import type { Mount, View } from '@effect/ui';
import { assert } from '@effect/vitest';
import { Array, Equal, Function, Match, Option } from 'effect';

/**
 * What {@link assertNoMount} needs of a scene, which every Effect UI `Scene` is: the view after its last step.
 */
interface ViewedScene {
  readonly view: View.Node<unknown, unknown>;
}

/**
 * A child as a scene's view shows it: what its parent passed for its slots placed under `children`, which
 * `View.Child` does not declare.
 */
interface SlottedChild extends View.Child<unknown, unknown> {
  readonly children: readonly View.Node<unknown, unknown>[];
}

/**
 * Whether the scene's view placed the content `child`'s parent passed for its slots under it.
 */
const isSlotted = (child: View.Child<unknown, unknown>): child is SlottedChild => {
  return 'children' in child && Array.isArray(child.children);
};

/**
 * The mounts the scene's own component issued in `node` and below it: an element's own mount, a part's mount when
 * the component under test owns the part (its owner is at depth 0), and the mounts in content the component passes
 * to a child's slots. Content under an outlet is a parent's, and a child component's own view is not part of the
 * tree, so neither counts.
 */
const ownMounts = (node: View.Node<unknown, unknown>): readonly View.Mount<unknown>[] => {
  return Match.value(node).pipe(
    Match.discriminatorsExhaustive('_tag')({
      Child: (child) => {
        if (!isSlotted(child)) {
          return [];
        }

        return Array.flatMap(child.children, ownMounts);
      },
      Element: (element) => {
        const parts = Array.filter(element.owned ?? [], (layer) => {
          return layer.owner.depth === 0;
        });

        return [
          ...Option.toArray(Option.fromUndefinedOr(element.mount)),
          ...Array.flatMap(parts, (layer) => {
            return Option.toArray(Option.fromUndefinedOr(layer.mount));
          }),
          ...Array.flatMap(element.children, ownMounts),
        ];
      },
      Outlet: Function.constant([]),
      Text: Function.constant([]),
    }),
  );
};

/**
 * Asserts that the scene's current view holds no mount of its own component that is `mount`: the same definition,
 * with equal args. Only the scene's component's mounts count, as for `expectMount`: its elements', those in content
 * it passes to a child's slots and those of the parts it owns, never those inside a child component's own view.
 */
export const assertNoMount = (scene: ViewedScene, mount: Mount.Any) => {
  const matching = Array.filter(ownMounts(scene.view), (rendered) => {
    return rendered.name === mount.name && Equal.equals(rendered.args, mount.args);
  });

  assert.isEmpty(matching, `the view renders ${mount.name}`);
};
