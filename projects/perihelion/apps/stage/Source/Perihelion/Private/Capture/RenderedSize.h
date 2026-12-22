#pragma once

#include "CoreMinimal.h"
#include "SceneViewExtension.h"

namespace Perihelion
{
	/**
	 * The size the stage's view renders at before the upscaler brings it to the size it is shown at, which a capture
	 * records beside `r.ScreenPercentage` (#2487): that variable reads 0 where the engine decides the scale by the
	 * display, so only the renderer's own view rectangle says what a frame was rendered at. A game run logs one line
	 * per size its view renders at (`LineOf`), which the workspace's capture command reads from the run's log into the
	 * capture's record.
	 */
	class FRenderedSize
	{
	public:
		/**
		 * The line the stage logs for a view rendered at `Rendered` pixels and upscaled to `Output`, which the capture
		 * command reads: `The view renders at <w>x<h> and is upscaled to <w>x<h>.`
		 */
		static FString LineOf(FIntPoint Rendered, FIntPoint Output);

		/**
		 * Starts logging the sizes the game's view renders at, and gives the scene view extension that reads them from
		 * the renderer: the scene colour's rectangle before depth of field, which runs before the upscaler, handed on
		 * without a copy. The caller keeps it for as long as it logs, since the engine holds its extensions weakly.
		 */
		static TSharedRef<ISceneViewExtension, ESPMode::ThreadSafe> Start();

		/**
		 * The line for the sizes of a frame where they differ from the last frame's, or for the first frame; none where
		 * they are the same.
		 */
		TOptional<FString> Observe(FIntPoint Rendered, FIntPoint Output);

	private:
		/**
		 * The sizes of the last frame observed, rendered and output; none before the first.
		 */
		TOptional<TPair<FIntPoint, FIntPoint>> Last;
	};
}
