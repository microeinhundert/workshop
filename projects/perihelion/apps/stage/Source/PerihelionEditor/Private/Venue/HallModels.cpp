#include "Venue/VenueModels.h"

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

	FPlanModel Hall()
	{
		constexpr int32 Floor = static_cast<int32>(EHallSurface::Floor);
		constexpr int32 Wall = static_cast<int32>(EHallSurface::Wall);
		constexpr int32 Ceiling = static_cast<int32>(EHallSurface::Ceiling);
		constexpr int32 Black = static_cast<int32>(EHallSurface::Black);
		constexpr double Shell = 0.3;
		const double RakeRun = BackWall - RakeStart;
		FPlanModel Hall = FPlanModel::ForStructure();

		Hall.Block(FVector(0.0, -FloorThickness / 2.0, HallMiddle), FVector(FloorWidth, FloorThickness, HallLength), 0.0, Floor);
		Hall.Block(FVector(0.0, RakeRun * RakeSlope / 2.0 - RakeThickness / 2.0, RakeStart + RakeRun / 2.0), FVector(RakeWidth, RakeThickness, RakeRun * FMath::Sqrt(1.0 + RakeSlope * RakeSlope)), 0.0, Floor,
			FPlanModel::Turn(FVector::XAxisVector, -FMath::RadiansToDegrees(FMath::Atan(RakeSlope))));

		for (const double Side : {-1.0, 1.0})
		{
			Hall.Block(FVector(Side * (SideWall + Shell / 2.0), (CeilingHeight + Shell) / 2.0, HallMiddle), FVector(Shell, CeilingHeight + Shell, HallLength), 0.0, Wall);
		}

		Hall.Block(FVector(0.0, CeilingHeight + Shell / 2.0, HallMiddle), FVector(81.0, Shell, HallLength), 0.0, Ceiling);
		Hall.Block(FVector(0.0, CeilingHeight / 2.0, BackWall + BackWallThickness / 2.0), FVector(BackWallWidth, CeilingHeight, BackWallThickness), 0.0, Black);

		for (int32 Balcony = 0; Balcony < BalconyCount; ++Balcony)
		{
			const double Height = FirstBalconyHeight + BalconySpacing * Balcony;

			Hall.Block(FVector(0.0, Height, BackWall), FVector(88.0, 1.3, 1.0), 0.0, Black);

			for (const double Side : {-1.0, 1.0})
			{
				Hall.Block(FVector(Side * SideWall, Height, (BackWall + SideBalconyStart) / 2.0), FVector(2.0, 1.3, BackWall - SideBalconyStart), 0.0, Black);
			}
		}

		return Hall;
	}

	FPlanModel Platform()
	{
		FPlanModel Platform = FPlanModel::ForStructure();

		Platform.Block(FVector(0.0, PlatformHeight / 2.0 - 0.0095, PlatformCentreZ), FVector(PlatformWidth, PlatformHeight, PlatformDepth), 0.0, 0);
		Platform.Block(BoothBlockCentre, BoothBlockSize, BoothBlockEdgeRadius, 0);

		return Platform;
	}

	FPlanModel RoofGirder()
	{
		FPlanModel Girder = FPlanModel::ForStructure();

		Girder.Block(FVector::ZeroVector, FVector(0.31, 1.22, HallLength), 0.0, FinishMaterialId(EFinish::Matte));

		for (const double Flange : {-0.57, 0.57})
		{
			Girder.Block(FVector(0.0, Flange, 0.0), FVector(0.65, 0.085, HallLength), 0.0, FinishMaterialId(EFinish::CoatedBody));
		}

		return Girder;
	}

	FPlanModel RoofBrace()
	{
		FPlanModel Brace = FPlanModel::ForStructure();
		const double Half = RoofGirderSpacing / 2.0;
		const double Rise = RoofBraceRise / 2.0;

		Brace.Rod(FVector(-Half, -Rise, 0.0), FVector(Half, Rise, 0.0), RoofBraceRadius, FinishMaterialId(EFinish::CoatedBody));
		Brace.Rod(FVector(-Half, Rise, 0.0), FVector(Half, -Rise, 0.0), RoofBraceRadius, FinishMaterialId(EFinish::CoatedBody));

		return Brace;
	}

	FPlanModel WallColumn()
	{
		FPlanModel Column = FPlanModel::ForStructure();
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);

		Column.Block(FVector(32.67, 11.56, 0.0), FVector(0.69, 23.14, 0.42), 0.0, Matte);
		Column.Block(FVector(31.4, RoofHeight, 0.0), FVector(2.7, 0.45, 0.4), 0.0, FinishMaterialId(EFinish::CoatedBody));
		Column.Block(FVector(32.34, 2.4, 0.0), FVector(0.64, 3.8, 0.26), 0.0, Matte);
		Column.Block(FVector(32.11, 4.35, 0.0), FVector(0.51, 0.31, 0.74), 0.0, Matte);
		Column.Block(FVector(32.06, 2.4, 0.0), FVector(0.15, 3.8, 2.44), 0.0, Matte);
		Column.Block(FVector(31.95, 4.41, 0.0), FVector(0.082, 0.23, 0.69), 0.0, FinishMaterialId(EFinish::LitControlGreen));

		return Column;
	}

	FPlanModel Baffles()
	{
		FPlanModel Model = FPlanModel::ForStructure();
		const FQuat SlatTilt = FPlanModel::Turn(FVector::XAxisVector, BaffleSlatTiltDegrees);

		for (const FPanel& Baffle : VenueLayout::Baffles())
		{
			const double Pitch = Baffle.Height / BaffleSlats;
			const int32 Mullions = FMath::RoundToInt32(Baffle.Width / BaffleMullionSpacing);

			for (int32 Slat = 0; Slat < BaffleSlats; ++Slat)
			{
				Model.Block(Baffle.Centre + FVector(0.0, (Slat + 0.5) * Pitch - Baffle.Height / 2.0, 0.0), FVector(Baffle.Width, Pitch * 0.8, 0.02), 0.0, 0, SlatTilt);
			}

			for (const double Edge : {-0.5, 0.5})
			{
				Model.Block(Baffle.Centre + FVector(0.0, Edge * Baffle.Height, 0.0), FVector(Baffle.Width, 0.06, 0.08), 0.0, 0);
			}

			for (int32 Mullion = 0; Mullion <= Mullions; ++Mullion)
			{
				Model.Block(Baffle.Centre + FVector(Mullion * BaffleMullionSpacing - Baffle.Width / 2.0, 0.0, 0.0), FVector(0.065, Baffle.Height, 0.08), 0.0, 0);
			}
		}

		return Model;
	}
}
