#pragma once

#include "Templates/SharedPointer.h"

#include "Clips/PreparedHeads.h"
#include "Clips/PreparedLasers.h"
#include "Clips/PreparedPixelTubes.h"
#include "Clips/PreparedScreens.h"
#include "Clips/PreparedStrobes.h"
#include "Clips/PreparedTrusses.h"

namespace Perihelion
{
	/**
	 * What a Clip or a Look sets on the rig, part by part; null for a part it leaves alone.
	 */
	struct FPreparedRig
	{
		/**
		 * The heads.
		 */
		TSharedPtr<const FPreparedHeads> Heads;

		/**
		 * The lasers.
		 */
		TSharedPtr<const FPreparedLasers> Lasers;

		/**
		 * The Strobes.
		 */
		TSharedPtr<const FPreparedStrobes> Strobes;

		/**
		 * The Pixel lines.
		 */
		TSharedPtr<const FPreparedPixelTubes> PixelTubes;

		/**
		 * The rails and the flown battens.
		 */
		TSharedPtr<const FPreparedTrusses> Trusses;

		/**
		 * The Screens.
		 */
		TSharedPtr<const FPreparedScreens> Screens;
	};
}
