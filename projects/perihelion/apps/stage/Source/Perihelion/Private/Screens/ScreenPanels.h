#pragma once

#include "Backdrop.h"
#include "ShowFrame.h"

#include "Screens/ScreenPanel.h"

/**
 * The LED panels a use of the screens covers.
 */
namespace Perihelion::ScreenPanels
{
	/**
	 * How many there are: the wall, the wings, the booth's front, the rails and the flown battens.
	 */
	inline constexpr int32 Count = 1 + 2 * Backdrop::WingsPerSide + 1 + RailCount + FlownBattenCount;

	/**
	 * Every panel, in the order of the atlas's faces.
	 */
	TConstArrayView<FScreenPanel> All();
}
