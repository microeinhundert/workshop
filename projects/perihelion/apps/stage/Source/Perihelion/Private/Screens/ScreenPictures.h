#pragma once

#include "ShowFrame.h"

#include "Screens/ScreenDrawing.h"

/**
 * The pictures the show puts on the screens: each act's look and each cue's graphic as layers, laid as one canvas over
 * every LED face where it hangs, and how much light they give.
 */
namespace Perihelion::ScreenPictures
{
	/**
	 * What every LED face shows in a frame.
	 */
	FScreenDrawing DrawingOf(const FShowFrame& Frame);

	/**
	 * The mean colour of what the LED faces show in a state of the show, each counted by its area and where it hangs at
	 * rest; linear, 1 for a panel's full white, before the walls' master level.
	 */
	FLinearColor MeanColor(const FShowState& State);

	/**
	 * How bright a picture of a mean colour is at a master level, a share of the opening's at the show's level.
	 */
	double BrightnessOf(const FLinearColor& MeanColor, double WallLevel);
}
