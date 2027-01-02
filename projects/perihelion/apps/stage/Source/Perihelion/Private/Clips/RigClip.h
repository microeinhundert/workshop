#pragma once

#include "Containers/Array.h"
#include "Templates/SharedPointer.h"

#include "Clips/ClipPlace.h"
#include "Clips/ClipTiming.h"

namespace Perihelion
{
	/**
	 * A Clip as one part of the rig plays it: `FHeadPart` for the heads.
	 */
	template <typename PartType> struct TRigClip
	{
		/**
		 * When it plays.
		 */
		FClipTiming Timing;

		/**
		 * What it sets there; null where it leaves the whole part alone, as a Look may do.
		 */
		TSharedPtr<const typename PartType::FPrepared> Sets;

		/**
		 * Which Clip of the Score it is.
		 */
		FClipPlace Place;
	};

	/**
	 * A Lane as one part of the rig plays it: its Clips in the order of time, none over another.
	 */
	template <typename PartType> using TRigLane = TArray<TRigClip<PartType>>;
}
