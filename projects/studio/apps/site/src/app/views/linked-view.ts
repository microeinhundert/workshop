import { Effect, flow, type Schema } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import type { UserPorts } from '#src/app/lib/user-data.ts';
import type { StudioLinks } from '#src/app/views/studio-links.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * A Studio query or command and the view it answers with: the schema of its input, as the contract it is called
 * through declares it, its use case on the signed-in user's Studio, and how its result is presented on the viewer's
 * origin.
 */
export interface LinkedView<Input, Value, View> {
  readonly input: Schema.Decoder<Input>;
  readonly present: (value: Value, links: StudioLinks) => Effect.Effect<View, StudioFailure>;
  readonly run: (studio: Studio, input: Input) => Effect.Effect<Value, StudioFailure, UserPorts>;
}

/**
 * A use case and the schema of its input.
 */
type ViewSpec<Input, Value> = Pick<LinkedView<Input, Value, Value>, 'input' | 'run'>;

/**
 * A view whose presentation only adds links on the viewer's origin, which needs no effect.
 */
interface LinkSpec<Input, Value, View> extends Pick<LinkedView<Input, Value, View>, 'input' | 'run'> {
  readonly link: (value: Value, links: StudioLinks) => View;
}

/**
 * The view of a use case whose presentation is an effect of its own, such as one that loads what the result refers to.
 * Its type arguments are inferred from the use case, so a generic presentation takes the use case's result as its
 * input.
 *
 * It is the one way to write a view whose `present` is generic (`loadDraftImages` of the `read` view): written as a
 * plain object literal, such a view loses the draft type once another generic (`withDraftCard`) wraps it, because
 * TypeScript does not infer `Value` and `View` through a generic function without this identity function's contextual
 * type. `plainView` and `linkedView` are the constructors of every other view; none writes a `LinkedView` literal.
 */
export const presentedView = <Input, Value, View>(spec: LinkedView<Input, Value, View>): LinkedView<Input, Value, View> => {
  return spec;
};

/**
 * The view of a use case whose result needs no presentation.
 */
export const plainView = <Input, Value>(spec: ViewSpec<Input, Value>): LinkedView<Input, Value, Value> => {
  return {
    ...spec,
    present: Effect.succeed<Value>,
  };
};

/**
 * The view of a use case whose result is presented by adding the links of the viewer's origin.
 */
export const linkedView = <Input, Value, View>({ link, ...spec }: LinkSpec<Input, Value, View>): LinkedView<Input, Value, View> => {
  return {
    ...spec,
    present: flow(link, Effect.succeed),
  };
};
