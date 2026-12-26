#pragma once

#include "ShowFrame.h"

#include "Screens/ScreenDrawing.h"

/**
 * The pictures the programmer has on the LED panels: how each panel shows its use's picture, and how much light the
 * panels give with them.
 */
namespace Perihelion::ScreenUses
{
	/**
	 * What the uses of a frame put on the LED faces, in the frame's order: a panel's front, then its back.
	 */
	TArray<FScreenUseDrawing> DrawingsOf(const FShowFrame& Frame);

	/**
	 * The LED faces on which one of some uses has come in whole, by their places in `ScreenAtlas::Faces()`.
	 */
	TArray<int32> FacesCovered(TConstArrayView<FScreenUse> Uses);

	/**
	 * The mean colour of all the LED faces, each by its area, with the show's own pictures in a state on them and over
	 * those some uses at a beat; linear, 1 for a panel's full white, before the walls' master level. Every face counts
	 * where it hangs at rest, so that a use that shows what the show does there leaves the colour as it is.
	 */
	FLinearColor MeanOver(const FShowState& State, TConstArrayView<FScreenUse> Uses, double Beat);

	/**
	 * That mean of some uses at a beat, over the show's own pictures as they were when it was made; any thread may ask.
	 */
	using FMean = TFunction<FLinearColor(TConstArrayView<FScreenUse> Uses, double Beat)>;

	/**
	 * Makes one for many beats, where only some panels, by their places in `ScreenPanels::All()`, change: the others
	 * keep the light they have with the uses at a beat.
	 */
	FMean MeanFrom(const FShowState& State, TConstArrayView<FScreenUse> Uses, double Beat, const TSet<int32>& Changing);
}
