#include "Venue/VenueModels.h"

#include "Perihelion/Private/Venue/VenueAssets.h"
#include "StageAssets.h"

namespace Perihelion::VenueModels
{
	namespace
	{
		using namespace VenueLayout;

		/** A face turned to look the other way, toward the stage. */
		const FQuat Backward = FVenueModel::Turn(FVector::YAxisVector, 180.0);

		/** A face turned to look down. */
		const FQuat Downward = FVenueModel::Turn(FVector::XAxisVector, 90.0);
	}

	FVenueModel Screens()
	{
		enum ESlot : int32
		{
			Led,
			Strip,
			SpineLed,
			Canopy,
		};

		FVenueModel Screens({
			{.Slot = VenueAssets::Slots::Led, .Material = StageAssets::LedMaterial},
			{.Slot = VenueAssets::Slots::Strip, .Material = StageAssets::StripMaterial},
			{.Slot = VenueAssets::Slots::SpineLed, .Material = StageAssets::SpineLedMaterial},
			{.Slot = VenueAssets::Slots::Canopy, .Material = StageAssets::CanopyMaterial},
		});

		for (const FPanel& Screen : FramedScreens())
		{
			Screens.Panel(Led, Screen.Centre, Screen.Width, Screen.Height);
		}

		const FPanel Booth = BoothScreen();
		Screens.Panel(Led, Booth.Centre, Booth.Width, Booth.Height);

		// Each balcony's lip carries a strip along the back wall and both side walls.
		for (int32 Balcony = 0; Balcony < BalconyCount; ++Balcony)
		{
			const double Height = FirstBalconyHeight + BalconySpacing * Balcony;

			Screens.Box(Strip, FVector(0.0, Height + 0.52, BackWall - 0.52), FVector(88.0, 0.045, 0.04));

			for (const double Side : {-1.0, 1.0})
			{
				Screens.Box(Strip, FVector(Side * (SideWall - 1.015), Height + 0.5, (BackWall + SideBalconyStart) / 2.0), FVector(0.04, 0.05, BackWall - SideBalconyStart));
			}
		}

		for (const double X : Spines())
		{
			Screens.Panel(SpineLed, FVector(X, SpineHeight, SpineCentreZ), 0.168, SpineLength, Downward);
		}

		// Each wash's beam carries a canopy of LEDs on its front and its back.
		for (const FWash& Wash : Washes())
		{
			Screens.Panel(Canopy, FVector(0.0, Wash.Height, Wash.Z + 0.31), Wash.Length, 0.148);
			Screens.Panel(Canopy, FVector(0.0, Wash.Height, Wash.Z - 0.31), Wash.Length, 0.148, Backward);
		}

		return Screens;
	}

	FVenueModel RailScreen()
	{
		FVenueModel Screen({{.Slot = VenueAssets::Slots::Led, .Material = StageAssets::LedMaterial}});
		Screen.Panel(0, FVector(0.0, 0.72, 0.3), 8.95, 0.8);

		return Screen;
	}

	FVenueModel BattenScreen()
	{
		FVenueModel Screens({{.Slot = VenueAssets::Slots::Ribbon, .Material = StageAssets::RibbonMaterial}});
		Screens.Panel(0, FVector(0.0, 0.15, 0.56), 8.96, 0.98);
		Screens.Panel(0, FVector(0.0, 0.15, -0.56), 8.96, 0.98, Backward);

		return Screens;
	}
}
