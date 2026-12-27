#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

#include "PerihelionScreenSurfaces.h"

namespace Perihelion
{
	/**
	 * How many groups the LED panels are in: the wall, the wings, the booth, the rails and the flown battens.
	 */
	inline constexpr int32 PanelGroupCount = 5;

	/**
	 * The light of the LED panels, group by group.
	 */
	struct PERIHELION_API FPanelsLight
	{
		/**
		 * A group's place among them; all of the panels together have none.
		 */
		static int32 PlaceOf(EPerihelionScreenSurfaces Group);

		/**
		 * The mean colour of all the panels, each counted by its area, linear, 1 for a panel's full white.
		 */
		FLinearColor Mean() const;

		/**
		 * The mean colour of a group's own panels.
		 */
		FLinearColor MeanOf(EPerihelionScreenSurfaces Group) const;

		/**
		 * The light with only a share of each group's left, 0 to 1.
		 */
		FPanelsLight HeldTo(const TStaticArray<double, PanelGroupCount>& Shares) const;

		/**
		 * Two parts of the panels' light together.
		 */
		FPanelsLight operator+(const FPanelsLight& Other) const;

		/**
		 * Whether two are the same, group for group.
		 */
		bool operator==(const FPanelsLight& Other) const = default;

		/**
		 * What each group adds to the mean of all: its colour by the share of the panels' whole area it has, which is
		 * the alpha.
		 */
		TStaticArray<FLinearColor, PanelGroupCount> Groups = TStaticArray<FLinearColor, PanelGroupCount>(InPlace, FLinearColor::Transparent);
	};
}
