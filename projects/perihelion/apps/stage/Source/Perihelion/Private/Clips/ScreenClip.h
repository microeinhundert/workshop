#pragma once

#include "Containers/Array.h"
#include "Templates/SharedPointer.h"

#include "Clips/ClipPlace.h"
#include "Clips/ClipTiming.h"
#include "Clips/PreparedScreens.h"
#include "ScreenContent.h"

namespace Perihelion
{
	/**
	 * A Clip as the Screens play it.
	 */
	struct FScreenClip
	{
		/**
		 * When it plays.
		 */
		FClipTiming Timing;

		/**
		 * How its pictures come in, for as long as it fades in.
		 */
		EScreenCrossing Crossing = EScreenCrossing::Cross;

		/**
		 * What it sets there; null where it leaves the Screens alone, as a Look may do.
		 */
		TSharedPtr<const FPreparedScreens> Sets;

		/**
		 * Which Clip of the Score it is.
		 */
		FClipPlace Place;
	};

	/**
	 * A Lane as the Screens play it: its Clips in the order of time, none over another.
	 */
	using FScreenLane = TArray<FScreenClip>;
}
