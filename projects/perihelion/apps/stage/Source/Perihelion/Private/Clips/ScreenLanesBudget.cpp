#include "Clips/ScreenLanesBudget.h"

#include "Screens/ScreenPanels.h"
#include "Stage/ScreenLimits.h"

namespace Perihelion::ScreenLanesBudget
{
	TOptional<FExcess> ExcessIn(const FScreenLanes& Lanes)
	{
		const TArray<double> Changes = Lanes.Changes();

		for (int32 Change = 0; Change + 1 < Changes.Num(); ++Change)
		{
			// Between two changes the same pictures show, and at one itself a picture may have only begun to.
			const double Between = 0.5 * (Changes[Change] + Changes[Change + 1]);

			if (Lanes.MostCostAt(Between) <= ScreenLimits::MostPictures)
			{
				continue;
			}

			const TArray<FShownPicture> Shown = Lanes.ShownAt(Between);

			for (int32 Panel = 0; Panel < ScreenPanels::Count; ++Panel)
			{
				FExcess Excess{.Beat = Changes[Change]};

				for (const FShownPicture& Picture : Shown)
				{
					if (Picture.Panels.ContainsByPredicate([Panel](const FScreenUsePanel& Own) {
						return Own.Panel == Panel;
					}))
					{
						Excess.Cost += Lanes.PictureOf(Picture).Cost;
						Excess.Pictures.Add(Picture);
					}
				}

				if (Excess.Cost > ScreenLimits::MostPictures)
				{
					return Excess;
				}
			}
		}

		return {};
	}
}
