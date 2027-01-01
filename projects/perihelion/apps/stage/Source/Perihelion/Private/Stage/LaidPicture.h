#pragma once

#include "Containers/Array.h"

#include "PerihelionScreenUse.h"
#include "ScreenUse.h"
#include "Stage/DeskMoment.h"
#include "Stage/HeldScreenLayer.h"
#include "Stage/ScreenDrawings.h"

namespace Perihelion
{
	/**
	 * A use of the screens laid on the panels it picks: a picture and where it is, whoever shows it.
	 */
	struct FLaidPicture
	{
		/**
		 * Lays a use that shows a stack, whose overrides go over that.
		 */
		FLaidPicture(FPerihelionScreenUse Use, TConstArrayView<FPerihelionScreenLayer> Stack);

		/**
		 * The use as it was asked for.
		 */
		FPerihelionScreenUse Asked;

		/**
		 * Its layers with its overrides on them, the lowest first.
		 */
		TArray<FHeldScreenLayer> Layers;

		/**
		 * The panels it still has.
		 */
		TArray<FScreenUsePanel> Panels;

		/**
		 * The panels it was laid on, by their places in `ScreenPanels::All()`.
		 */
		TArray<int32> LaidOn;

		/**
		 * Whether it has a panel.
		 */
		bool Covers(int32 Panel) const;

		/**
		 * The picture at a moment, come in whole on the panels it has, where the screens' own colours are the
		 * palette of a layer that has none, and a layer that shows a drawing finds it by its name.
		 */
		FScreenUse At(const FDeskMoment& Moment, const TArray<FLinearColor>& ScreenColors, const FScreenDrawings& Drawings) const;

		/**
		 * The layers of a stack with a use's overrides on them.
		 */
		static TArray<FHeldScreenLayer> LayersOf(TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Use);
	};
}
