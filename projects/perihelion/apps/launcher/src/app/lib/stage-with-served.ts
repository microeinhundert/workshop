import { Layer } from 'effect';

/**
 * The control of a Stage together with what serves that Stage, which the control is built on: the Stage closes before
 * what serves it, so that it never asks for something that is gone.
 */
export const stageWithServed = <Stage, StageError, Served, ServedError, ServedNeeds, Needs>(stageLayer: Layer.Layer<Stage, StageError, Needs | Served>, servedLayer: Layer.Layer<Served, ServedError, ServedNeeds>) => {
  return stageLayer.pipe(Layer.provideMerge(servedLayer));
};
