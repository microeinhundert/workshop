#include "Venue/VenueModels.h"

#include "Perihelion/Private/Venue/VenueAssets.h"
#include "StageAssets.h"

namespace Perihelion::VenueModels
{
	namespace
	{
		using namespace VenueLayout;

		/** The baffles' louvres: 15 slats across each panel's height, tilted 35 degrees, between mullions every 2.5 m. */
		constexpr int32 BaffleSlats = 15;
		constexpr double BaffleSlatTiltDegrees = 35.0;
		constexpr double BaffleMullionSpacing = 2.5;
	}

	FVenueModel Hall()
	{
		enum ESlot : int32
		{
			Floor,
			Wall,
			Ceiling,
			Black,
		};

		FVenueModel Hall({
			{.Slot = VenueAssets::Slots::Floor, .Material = StageAssets::FloorMaterial},
			{.Slot = VenueAssets::Slots::Wall, .Material = StageAssets::WallMaterial},
			{.Slot = VenueAssets::Slots::Ceiling, .Material = StageAssets::CeilingMaterial},
			{.Slot = VenueAssets::Slots::Black, .Material = StageAssets::BlackMaterial},
		});
		constexpr double Shell = 0.3;
		const double RakeRun = BackWall - RakeStart;

		Hall.Box(Floor, FVector(0.0, -FloorThickness / 2.0, HallMiddle), FVector(FloorWidth, FloorThickness, HallLength));
		Hall.Box(Floor, FVector(0.0, RakeRun * RakeSlope / 2.0 - RakeThickness / 2.0, RakeStart + RakeRun / 2.0), FVector(RakeWidth, RakeThickness, RakeRun * FMath::Sqrt(1.0 + RakeSlope * RakeSlope)),
			FVenueModel::Turn(FVector::XAxisVector, -FMath::RadiansToDegrees(FMath::Atan(RakeSlope))));

		for (const double Side : {-1.0, 1.0})
		{
			Hall.Box(Wall, FVector(Side * (SideWall + Shell / 2.0), (CeilingHeight + Shell) / 2.0, HallMiddle), FVector(Shell, CeilingHeight + Shell, HallLength));
		}

		Hall.Box(Ceiling, FVector(0.0, CeilingHeight + Shell / 2.0, HallMiddle), FVector(81.0, Shell, HallLength));
		Hall.Box(Black, FVector(0.0, CeilingHeight / 2.0, BackWall + BackWallThickness / 2.0), FVector(BackWallWidth, CeilingHeight, BackWallThickness));

		for (int32 Balcony = 0; Balcony < BalconyCount; ++Balcony)
		{
			const double Height = FirstBalconyHeight + BalconySpacing * Balcony;

			Hall.Box(Black, FVector(0.0, Height, BackWall), FVector(88.0, 1.3, 1.0));

			for (const double Side : {-1.0, 1.0})
			{
				Hall.Box(Black, FVector(Side * SideWall, Height, (BackWall + SideBalconyStart) / 2.0), FVector(2.0, 1.3, BackWall - SideBalconyStart));
			}
		}

		return Hall;
	}

	FVenueModel Platform()
	{
		FVenueModel Platform({{.Slot = VenueAssets::Slots::Black, .Material = StageAssets::BlackMaterial}});

		Platform.Box(0, FVector(0.0, PlatformHeight / 2.0 - 0.0095, PlatformCentreZ), FVector(PlatformWidth, PlatformHeight, PlatformDepth));
		Platform.RoundedBox(0, BoothBlockCentre, BoothBlockSize, BoothBlockEdgeRadius);

		return Platform;
	}

	FVenueModel RoofGirder()
	{
		FVenueModel Girder = FVenueModel::WithFinishes();

		Girder.Box(SlotOf(EFinish::Matte), FVector::ZeroVector, FVector(0.31, 1.22, HallLength));

		for (const double Flange : {-0.57, 0.57})
		{
			Girder.Box(SlotOf(EFinish::CoatedBody), FVector(0.0, Flange, 0.0), FVector(0.65, 0.085, HallLength));
		}

		return Girder;
	}

	FVenueModel RoofBrace()
	{
		FVenueModel Brace = FVenueModel::WithFinishes();
		const double Half = RoofGirderSpacing / 2.0;
		const double Rise = RoofBraceRise / 2.0;

		Brace.Tube(SlotOf(EFinish::CoatedBody), FVector(-Half, -Rise, 0.0), FVector(Half, Rise, 0.0), RoofBraceRadius);
		Brace.Tube(SlotOf(EFinish::CoatedBody), FVector(-Half, Rise, 0.0), FVector(Half, -Rise, 0.0), RoofBraceRadius);

		return Brace;
	}

	FVenueModel WallColumn()
	{
		FVenueModel Column = FVenueModel::WithFinishes();
		constexpr int32 Matte = SlotOf(EFinish::Matte);

		Column.Box(Matte, FVector(32.67, 11.56, 0.0), FVector(0.69, 23.14, 0.42));
		Column.Box(SlotOf(EFinish::CoatedBody), FVector(31.4, RoofHeight, 0.0), FVector(2.7, 0.45, 0.4));
		Column.Box(Matte, FVector(32.34, 2.4, 0.0), FVector(0.64, 3.8, 0.26));
		Column.Box(Matte, FVector(32.11, 4.35, 0.0), FVector(0.51, 0.31, 0.74));
		Column.Box(Matte, FVector(32.06, 2.4, 0.0), FVector(0.15, 3.8, 2.44));
		Column.Box(SlotOf(EFinish::LitControlGreen), FVector(31.95, 4.41, 0.0), FVector(0.082, 0.23, 0.69));

		return Column;
	}

	FVenueModel Baffles()
	{
		FVenueModel Model({{.Slot = VenueAssets::Slots::Baffle, .Material = StageAssets::BaffleMaterial}});
		const FQuat SlatTilt = FVenueModel::Turn(FVector::XAxisVector, BaffleSlatTiltDegrees);

		for (const FPanel& Baffle : VenueLayout::Baffles())
		{
			const double Pitch = Baffle.Height / BaffleSlats;
			const int32 Mullions = FMath::RoundToInt32(Baffle.Width / BaffleMullionSpacing);

			for (int32 Slat = 0; Slat < BaffleSlats; ++Slat)
			{
				Model.Box(0, Baffle.Centre + FVector(0.0, (Slat + 0.5) * Pitch - Baffle.Height / 2.0, 0.0), FVector(Baffle.Width, Pitch * 0.8, 0.02), SlatTilt);
			}

			for (const double Edge : {-0.5, 0.5})
			{
				Model.Box(0, Baffle.Centre + FVector(0.0, Edge * Baffle.Height, 0.0), FVector(Baffle.Width, 0.06, 0.08));
			}

			for (int32 Mullion = 0; Mullion <= Mullions; ++Mullion)
			{
				Model.Box(0, Baffle.Centre + FVector(Mullion * BaffleMullionSpacing - Baffle.Width / 2.0, 0.0, 0.0), FVector(0.065, Baffle.Height, 0.08));
			}
		}

		return Model;
	}
}
