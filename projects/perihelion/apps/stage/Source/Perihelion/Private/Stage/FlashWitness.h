#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * What the limit on flicker did in a step, for whoever wants to know why (`FFlickerLimit`). A
	 * limit that is watched does the same as one that is not.
	 */
	struct FFlashWitness
	{
		/**
		 * A source that brightens in the step.
		 */
		struct FRise
		{
			/**
			 * The source, by its place.
			 */
			int32 Source = 0;

			/**
			 * The light it gave in the step before.
			 */
			double Before = 0.0;

			/**
			 * The light it is asked for now.
			 */
			double Light = 0.0;
		};

		/**
		 * A flash the limit counts, of the room or of some groups of sources together.
		 */
		struct FCountedFlash
		{
			/**
			 * The groups, a bit each; none for the whole room.
			 */
			uint32 Groups = 0;

			/**
			 * When it began, seconds since the limit began to run.
			 */
			double Seconds = 0.0;

			/**
			 * Whether two are the same flash.
			 */
			bool operator==(const FCountedFlash& Other) const = default;
		};

		/**
		 * What was left out from this step on, and was not before.
		 */
		TArray<FRise> LeftOut;

		/**
		 * The flashes those came too soon after.
		 */
		TArray<FCountedFlash> TooSoonAfter;

		/**
		 * What brightened and was let pass.
		 */
		TArray<FRise> Passed;

		/**
		 * The flashes that began with that.
		 */
		TArray<FCountedFlash> Begun;
	};
}
