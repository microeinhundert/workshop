#pragma once

#include <atomic>

#include "Stage/MeasuredPicture.h"
#include "Stage/PicturesAhead.h"
#include "Stage/Playback.h"
#include "Stage/Programmer.h"
#include "Stage/RoomLights.h"

namespace Perihelion
{
	/**
	 * A look ahead of what the desk is asked for at a moment: all that says whether the limit on flicker will leave a
	 * flash out, copied off the desk, so that any thread may look while the desk goes on.
	 */
	struct FLookAhead
	{
		/**
		 * The programmer.
		 */
		FProgrammer Programmer;

		/**
		 * What the desk plays.
		 */
		FPlayback Playback;

		/**
		 * The room's lights as the desk has played them.
		 */
		FRoomLights Lights;

		/**
		 * The rig's frame at the moment, with the heads and the screens
		 * as playback has them (`FProgrammer::FrameUnderHeads`).
		 */
		FShowFrame Under;

		/**
		 * The light of the screens as the desk measured it last.
		 */
		FMeasuredPicture Measured;

		/**
		 * The step of the devices' clock it looks from.
		 */
		FFlickerLimit::FStep Step;

		/**
		 * The moment it looks from. Where the opening's hit rings on in the
		 * show there, or Clips play it, the rig plays that on too.
		 */
		FShowMoment From;

		/**
		 * How fast the show runs on, a multiple of real time; 0 where it stands.
		 */
		double Rate = 0.0;

		/**
		 * The light of the pictures to come; none where none moves.
		 */
		TSharedPtr<FPicturesAhead> Pictures;

		/**
		 * Whether the limit will leave a flash out. What it answers means
		 * nothing once it has been overtaken, which ends the work early.
		 */
		bool WouldHoldBack(const std::atomic<bool>& bIsOvertaken) const;
	};
}
