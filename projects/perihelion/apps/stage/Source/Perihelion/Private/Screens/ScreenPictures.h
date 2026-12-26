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
	 * What every LED face shows in a frame: the show's own picture, and over it what the programmer has there.
	 */
	FScreenDrawing DrawingOf(const FShowFrame& Frame);

	/**
	 * The show's own pictures in a state, on no face yet: the act's and, once the next act crosses in, that one's over
	 * it.
	 */
	TArray<FScreenUseDrawing> PicturesOf(const FShowState& State);

	/**
	 * The window an LED face, by its place in `ScreenAtlas::Faces()`, is onto the canvas where it hangs in a frame, as
	 * the only panel of its picture. A back face shows its window the right way round for whoever looks at it from the
	 * stage.
	 */
	ScreenText::FStageFaceMap WindowIn(const FShowFrame& Frame, int32 Face);

	/**
	 * The mean colour of the LED wall's picture in a state of the show, linear, 1 for a panel's full white: before the
	 * walls' master level.
	 */
	FLinearColor MeanColor(const FShowState& State);

	/**
	 * How bright a picture of a mean colour is at a master level, a share of the opening's at the show's level.
	 */
	double BrightnessOf(const FLinearColor& MeanColor, double WallLevel);
}
