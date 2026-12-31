#pragma once

#include "ScreenContent.h"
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
	 * The act's pictures with the screens in a state at a moment, on no face yet: its
	 * look's and, once the next act crosses in, that one's over it, at the beat it comes in on.
	 */
	TArray<FScreenUseDrawing> PicturesOf(const FScreenState& Screens, const FShowClock& Clock, double NextBeat);

	/**
	 * The opening's pictures (`OpeningPictures`) at a beat of it or of the show it rings
	 * on in, with the screens in a state, on no face yet and each for the panels it names.
	 */
	TArray<FScreenUseDrawing> OpeningOf(const FScreenState& Screens, double Beat);

	/**
	 * An act's look as it is with the screens in a state, the lowest layer first. The level it is dimmed to, 0 to 1,
	 * says how much of white is in its hottest light; the layers' own levels are the look's at full.
	 */
	TArray<FScreenLayer> LookOf(EScreenLook Look, const FScreenState& Screens, double Level);

	/**
	 * The window an LED face, by its place in `ScreenAtlas::Faces()`, is onto the
	 * canvas where it hangs in a frame, as the only panel of its picture. A back face
	 * shows its window the right way round for whoever looks at it from the stage.
	 */
	ScreenText::FStageFaceMap WindowIn(const FShowFrame& Frame, int32 Face);

	/**
	 * How a face that is a picture's whole frame shows it, by its window onto the canvas, where the whole picture has
	 * the canvas's proportions: the frame's unit is half the face's height.
	 */
	ScreenText::FStageFaceMap FramedByPanel(const ScreenText::FStageFaceMap& Window, EScreenFit Fit);

	/**
	 * How a face, by its place in `ScreenAtlas::Faces()` and its window onto the canvas, shows
	 * one of the show's own pictures; none where the picture is for other panels than its own.
	 */
	TOptional<ScreenText::FStageFaceMap> MapOf(const FScreenUseDrawing& Picture, int32 Face, const ScreenText::FStageFaceMap& Window);

	/**
	 * How bright a picture of a mean colour is at a master level, a share of the opening's at the show's level.
	 */
	double BrightnessOf(const FLinearColor& MeanColor, double WallLevel);
}
