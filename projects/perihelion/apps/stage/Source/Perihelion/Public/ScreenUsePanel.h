#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * One LED panel of a use of the screens.
	 */
	struct FScreenUsePanel
	{
		/**
		 * The panel, by its place in `ScreenPanels::All()`.
		 */
		int32 Panel = 0;

		/**
		 * Which of the use's panels it is, from 0, in the order its selection counts them.
		 */
		int32 Place = 0;

		/**
		 * How far it runs behind the show's clock, cycles.
		 */
		double Behind = 0.0;

		/**
		 * Whether two panels are the same, field for field.
		 */
		bool operator==(const FScreenUsePanel& Other) const = default;
	};
}
