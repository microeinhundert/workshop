#include "Score/OpeningPanels.h"

#include "Backdrop.h"
#include "Screens/ScreenPanel.h"

namespace Perihelion::Opening
{
	double RankOf(const FScreenPanel& Panel)
	{
		switch (Panel.Group)
		{
			case EPerihelionScreenSurfaces::Wall:
			case EPerihelionScreenSurfaces::Booth:
				return 0.0;
			case EPerihelionScreenSurfaces::Wings:
				return 1.0 + FMath::RoundToDouble((FMath::Abs(Panel.Across) - Backdrop::WingOffset(0)) / Backdrop::WingPitch);
			case EPerihelionScreenSurfaces::Rails:
			case EPerihelionScreenSurfaces::Battens:
				return 1.15 + FMath::Abs(Panel.Across) / 20.0 + 0.5 * Panel.Bank;
			case EPerihelionScreenSurfaces::All:
				break;
		}

		checkNoEntry();

		return 0.0;
	}
}
