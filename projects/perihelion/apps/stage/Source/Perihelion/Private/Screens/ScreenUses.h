#pragma once

#include "ShowFrame.h"

#include "Screens/PlayedUse.h"
#include "Screens/ScreenDrawing.h"

/**
 * The pictures the programmer has on the LED panels: how each panel
 * shows its use's picture, and how much light the panels give with them.
 */
namespace Perihelion::ScreenUses
{
	/**
	 * What the uses of a frame put on the LED faces, in the frame's order: a panel's front, then its back.
	 */
	TArray<FScreenUseDrawing> DrawingsOf(const FShowFrame& Frame);

	/**
	 * The picture of a use that a source shows, on no face yet.
	 */
	FScreenUseDrawing PictureOf(FPlayedUse Played);

	/**
	 * How a face, by its place in `ScreenAtlas::Faces()` and its window onto the
	 * canvas, shows a use's picture; none where the use does not have its panel.
	 */
	TOptional<ScreenText::FStageFaceMap> MapOf(const FScreenUse& Use, int32 Face, const ScreenText::FStageFaceMap& Window);

	/**
	 * How coarse an LED face shows a picture.
	 */
	struct FGrain
	{
		/**
		 * How many times as wide a texel of it is in the picture as one of the canvas.
		 */
		double Coarseness = 1.0;

		/**
		 * How many texels the face has.
		 */
		int32 Texels = 1;
	};

	/**
	 * That of each face of a use's panels, where they hang at rest.
	 */
	TArray<FGrain> GrainsOf(const FScreenUse& Use);

	/**
	 * The LED faces on which one of some uses has come in whole, by their places in `ScreenAtlas::Faces()`.
	 */
	TArray<int32> FacesCovered(TConstArrayView<FScreenUse> Uses);

	/**
	 * The light of all the LED faces with the show's own pictures in a state on them and over
	 * those some uses at a beat, before the walls' master level. Every face counts where it hangs
	 * at rest, so that a use that shows what the show does there leaves the light as it is.
	 */
	FPanelsLight LightOver(const FShowState& State, TConstArrayView<FScreenUse> Uses, double Beat);

	/**
	 * The light of some pictures of a source on the LED faces, over black.
	 */
	FPanelsLight LightOf(TConstArrayView<FScreenUseDrawing> Pictures);

	/**
	 * That light of some uses at a beat, over the show's own
	 * pictures as they were when it was made; any thread may ask.
	 */
	using FLight = TFunction<FPanelsLight(TConstArrayView<FScreenUse> Uses, double Beat)>;

	/**
	 * Makes one for many beats, where only some panels, by their places in `ScreenPanels::All()`,
	 * change: the others keep the light they have with the uses at a beat.
	 */
	FLight LightFrom(const FShowState& State, TConstArrayView<FScreenUse> Uses, double Beat, const TSet<int32>& Changing);
}
