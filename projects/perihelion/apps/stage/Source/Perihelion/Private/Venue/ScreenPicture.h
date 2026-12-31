#pragma once

#include "Containers/StaticArray.h"

#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * All that the screens' picture follows from in a frame: what
	 * the show and the programmer have on them, and where they hang.
	 */
	struct FScreenPicture
	{
		/**
		 * What a frame's picture follows from.
		 */
		static FScreenPicture Of(const FShowFrame& Frame);

		/**
		 * The show's beat, which every screen's look runs on.
		 */
		double Beat = 0.0;

		/**
		 * The phrase's beat, which every cue's graphic runs on.
		 */
		double PhraseBeat = 0.0;

		/**
		 * The act, whose last bar crosses into the next one's look.
		 */
		int32 Act = 0;

		/**
		 * The screens' look, motif, levels, master level and colours.
		 */
		FScreenState Screens;

		/**
		 * What plays them, whose pictures they are.
		 */
		TSharedPtr<const IPlaybackSource> Source;

		/**
		 * What the programmer has on the panels over the show's own picture.
		 */
		TArray<FScreenUse> Uses;

		/**
		 * How the rails hang: a screen shows the part of the canvas it hangs before.
		 */
		TStaticArray<FTrussState, RailCount> Rails;

		/**
		 * How the flown battens hang.
		 */
		TStaticArray<FTrussState, FlownBattenCount> Flown;

		/**
		 * Whether two frames show the same picture.
		 */
		bool operator==(const FScreenPicture& Other) const = default;
	};
}
