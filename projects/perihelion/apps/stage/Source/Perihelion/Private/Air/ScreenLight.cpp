#include "ScreenLight.h"

namespace Perihelion::ScreenLight
{
	TConstArrayView<VenueLayout::FPanel> Regions()
	{
		static const TArray<VenueLayout::FPanel> Built = [] {
			TArray<VenueLayout::FPanel> Panels;
			const VenueLayout::FPanel Wall = VenueLayout::LedWall();
			const double Width = Wall.Width / WallRegionsAcross;
			const double Height = Wall.Height / WallRegionsUp;

			for (int32 Up = 0; Up < WallRegionsUp; ++Up)
			{
				for (int32 Across = 0; Across < WallRegionsAcross; ++Across)
				{
					const FVector Centre = Wall.Centre + FVector((Across + 0.5) * Width - Wall.Width / 2.0, (Up + 0.5) * Height - Wall.Height / 2.0, 0.0);
					Panels.Add({.Centre = Centre, .Width = Width, .Height = Height});
				}
			}

			Panels.Append(VenueLayout::Wings());
			check(Panels.Num() == RegionCount);
			return Panels;
		}();

		return Built;
	}

	FString LightFunctionInstance(const int32 Region)
	{
		return FString::Printf(TEXT("MI_ScreenLightFunction_%02d"), Region);
	}
}
