#pragma once

#include "ScreenContent.h"
#include "ScreenUsePanel.h"

namespace Perihelion
{
	/**
	 * One picture the programmer or a Clip has on some of the LED panels at one moment.
	 */
	struct FScreenUse
	{
		/**
		 * Its layers, the lowest first.
		 */
		TArray<FScreenLayer> Layers;

		/**
		 * The panels that show it.
		 */
		TArray<FScreenUsePanel> Panels;

		/**
		 * The panels it was laid on, of which a later use may have
		 * taken some, by their places in `ScreenPanels::All()`.
		 */
		TArray<int32> LaidOn;

		/**
		 * What it is laid out in.
		 */
		EScreenFrame Frame = EScreenFrame::Canvas;

		/**
		 * How it stands in that.
		 */
		EScreenFit Fit = EScreenFit::Fill;

		/**
		 * Whether the backs of the flown battens show it the right way round for whoever stands behind them.
		 */
		bool bIsBackFlipped = true;

		/**
		 * How it comes in over what its panels showed before.
		 */
		EScreenCrossing Crossing = EScreenCrossing::Cut;

		/**
		 * How far it has come in, 0 to 1.
		 */
		double Crossed = 1.0;

		/**
		 * Whether two uses are the same, field for field.
		 */
		bool operator==(const FScreenUse& Other) const = default;
	};
}
