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

	/**
	 * The panel a face is on, by the face's place in `ScreenAtlas::Faces()` and the panel's in `All()`.
	 */
	int32 PanelOf(int32 Face);

	/**
	 * The group of that panel.
	 */
	EPerihelionScreenSurfaces GroupOf(int32 Face);
}
