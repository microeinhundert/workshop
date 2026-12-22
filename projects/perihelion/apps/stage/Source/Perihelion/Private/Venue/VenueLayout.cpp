#include "VenueLayout.h"

#include "PropsLayout.h"
#include "RigLayout.h"

namespace Perihelion::VenueLayout
{
	namespace
	{
		/**
		 * How far the hoists' two pins stand either side of the middle of the rail or flown batten they hold.
		 */
		constexpr double PinOffset = 4.0;

		/**
		 * How far the pins stand in front of its axis; behind it, being negative.
		 */
		constexpr double PinDepth = -0.26;

		/**
		 * How far the pins stand over a rail's axis.
		 */
		constexpr double RailPinHeight = 1.22;

		/**
		 * How far the pins stand over a flown batten's axis.
		 */
		constexpr double FlownPinHeight = 0.78;

		/**
		 * The length of a rail's and of a flown batten's truss.
		 */
		constexpr double RootTrussLength = 9.0;

		/**
		 * Where a rail or flown batten stands at rest in the stage plan.
		 */
		FVector CarrierRest(const ECarrier Carrier, const int32 Index)
		{
			return RigLayout::CarrierTransform(Carrier, Index, RigLayout::RestState(Carrier, Index)).GetTranslation();
		}

		/**
		 * The baffles stand on a hang bar 1.6 m below their centre, just under their lower edge.
		 */
		constexpr double BaffleBarDrop = 1.6;

		/**
		 * The washes' trusses ride 35 cm above their canopy beams.
		 */
		constexpr double WashTrussRise = 0.35;

		/**
		 * A wing screen, five per side, `Out` 0 innermost.
		 */
		FPanel Wing(const double Side, const int32 Out)
		{
			return {.Centre = FVector(Side * Backdrop::WingOffset(Out), ScreenCentreHeight, Backdrop::WingZ(Out)), .Width = Backdrop::WingWidth, .Height = Backdrop::WingHeight(Out)};
		}
	}

	FTrussSection TrussSection(const ETrussSection Section)
	{
		switch (Section)
		{
			case ETrussSection::Standard:
				return {.Height = 0.52, .Depth = 0.56, .ChordRadius = 0.036, .DiagonalRadius = 0.019, .CrossRadius = 0.017, .VerticalRadius = 0.021};
			case ETrussSection::Tower:
				return {.Height = 0.3744, .Depth = 0.3808, .ChordRadius = 0.026, .DiagonalRadius = 0.014, .CrossRadius = 0.012, .VerticalRadius = 0.015};
			case ETrussSection::Stand:
				return {.Height = 0.4056, .Depth = 0.4256, .ChordRadius = 0.028, .DiagonalRadius = 0.015, .CrossRadius = 0.013, .VerticalRadius = 0.016};
		}

		checkNoEntry();

		return {};
	}

	FPanel LedWall()
	{
		return {.Centre = FVector(0.0, ScreenCentreHeight, Backdrop::WallZ), .Width = Backdrop::WallWidth, .Height = Backdrop::WallHeight};
	}

	TConstArrayView<FPanel> Wings()
	{
		static const TArray<FPanel> Built = [] {
			TArray<FPanel> Panels;

			for (const double Side : {-1.0, 1.0})
			{
				for (int32 Out = 0; Out < Backdrop::WingsPerSide; ++Out)
				{
					Panels.Add(Wing(Side, Out));
				}
			}

			return Panels;
		}();

		return Built;
	}

	FVector WingTower(const FPanel& Wing)
	{
		return FVector(Wing.Centre.X, Wing.Centre.Y, Wing.Centre.Z - WingTowerSetBack);
	}

	TConstArrayView<FPanel> FramedScreens()
	{
		static const TArray<FPanel> Built = [] {
			TArray<FPanel> Screens = {LedWall()};
			Screens.Append(Wings().GetData(), Wings().Num());

			return Screens;
		}();

		return Built;
	}

	FVector2D DisplayFrameOutline(const FPanel& Face)
	{
		return FVector2D(Face.Width + DisplayFrameMarginAcross, Face.Height + DisplayFrameMarginUp);
	}

	FPanel BoothScreen()
	{
		return {.Centre = FVector(0.0, BoothDeskTop - BoothScreenHeight / 2.0, -1.68), .Width = BoothScreenWidth, .Height = BoothScreenHeight};
	}

	FPanel RailScreen()
	{
		// Laid out from its bottom edge, just over the truss's top chords, so the tiles rise from there and never reach
		// into the truss.
		constexpr double Height = CarrierScreenTilesHigh * Backdrop::TileSize;
		return {.Centre = FVector(0.0, RailScreenBottom + Height / 2.0, 0.3), .Width = CarrierScreenTilesAcross * Backdrop::TileSize, .Height = Height};
	}

	FPanel BattenScreen()
	{
		return {.Centre = FVector(0.0, 0.15, 0.56), .Width = CarrierScreenTilesAcross * Backdrop::TileSize, .Height = CarrierScreenTilesHigh * Backdrop::TileSize};
	}

	TConstArrayView<FHangBar> HangBars()
	{
		static const TArray<FHangBar> Built = [] {
			TArray<FHangBar> Bars = {{.Height = 19.0, .Z = -8.0, .Length = 82.0}, {.Height = 20.3, .Z = -13.7, .Length = 66.0}};

			for (const FPanel& Baffle : Baffles())
			{
				Bars.Add({.Height = Baffle.Centre.Y - BaffleBarDrop, .Z = Baffle.Centre.Z, .Length = Baffle.Width});
			}

			return Bars;
		}();

		return Built;
	}

	TConstArrayView<FTruss> Trusses()
	{
		static const TArray<FTruss> Built = [] {
			TArray<FTruss> All;

			for (const FHangBar& Bar : HangBars())
			{
				All.Add({.Type = {.Length = Bar.Length}, .Centre = FVector(0.0, Bar.Height, Bar.Z)});
			}

			// The ground truss along the stage's front, 1.3 m up.
			All.Add({.Type = {.Length = 80.0}, .Centre = FVector(0.0, 1.3, 1.0)});

			for (int32 Rail = 0; Rail < RailCount; ++Rail)
			{
				All.Add({.Type = {.Length = RootTrussLength}, .Carrier = ECarrier::Rail, .CarrierIndex = Rail});
			}

			for (int32 Row = 0; Row < RoofTrussCount; ++Row)
			{
				All.Add({.Type = {.Length = RoofTrussLength}, .Centre = FVector(0.0, RoofHeight, FirstRoofTrussZ + RoofTrussSpacing * Row)});
			}

			// Each wing hangs on an upright tower truss behind its centre, clear of the gaps.
			for (const FPanel& Wing : Wings())
			{
				All.Add({.Type = {.Length = 18.0, .Section = ETrussSection::Tower}, .Centre = WingTower(Wing), .RollDegrees = 90.0});
			}

			for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
			{
				All.Add({.Type = {.Length = RootTrussLength}, .Carrier = ECarrier::FlownBatten, .CarrierIndex = Batten});
			}

			for (const FWash& Wash : Washes())
			{
				All.Add({.Type = {.Length = Wash.Length}, .Centre = FVector(0.0, Wash.Height + WashTrussRise, Wash.Z)});
			}

			return All;
		}();

		return Built;
	}

	TConstArrayView<FTrussType> TrussTypes()
	{
		static const TArray<FTrussType> Built = [] {
			TArray<FTrussType> Types;

			for (const FTruss& Truss : Trusses())
			{
				Types.AddUnique(Truss.Type);
			}

			// The props' trusses: the side ladders' masts, the laser stands and the solo set's bar on its two posts.
			for (const TArray<PropsLayout::FTrussPlacement>& Placements : {PropsLayout::MountTrusses(), PropsLayout::SoloTrusses()})
			{
				for (const PropsLayout::FTrussPlacement& Placement : Placements)
				{
					Types.AddUnique(Placement.Type);
				}
			}

			return Types;
		}();

		return Built;
	}

	TConstArrayView<FHoist> Hoists()
	{
		static const TArray<FHoist> Built = [] {
			TArray<FHoist> All;

			/**
			 * Hangs a rail or flown batten from its two hoists, their cables plumb while it is at rest.
			 */
			const auto Suspend = [&All](const ECarrier Carrier, const int32 Index, const double PinHeight) {
				const FVector Rest = CarrierRest(Carrier, Index);

				for (const double X : {-PinOffset, PinOffset})
				{
					All.Add({.Carrier = Carrier, .CarrierIndex = Index, .Pin = FVector(X, PinHeight, PinDepth), .Anchor = FVector(Rest.X + X, AnchorHeight, Rest.Z + PinDepth)});
				}
			};

			for (int32 Rail = 0; Rail < RailCount; ++Rail)
			{
				Suspend(ECarrier::Rail, Rail, RailPinHeight);
			}

			for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
			{
				Suspend(ECarrier::FlownBatten, Batten, FlownPinHeight);
			}

			check(All.Num() == HoistCount);

			return All;
		}();

		return Built;
	}

	TConstArrayView<double> PaArrays()
	{
		static const TArray<double> Built = {-13.35, -28.5, 13.35, 28.5};

		return Built;
	}

	TConstArrayView<FPaCabinet> PaCabinets()
	{
		static const TArray<FPaCabinet> Built = [] {
			constexpr int32 CabinetsPerArray = 15;
			constexpr double CabinetPitch = 0.603;
			constexpr double FullTiltDegrees = 38.388;
			TArray<FPaCabinet> Cabinets;

			for (const double X : PaArrays())
			{
				FVector Centre(X, 17.0, 3.0);

				for (int32 Index = 0; Index < CabinetsPerArray; ++Index)
				{
					const double TiltDegrees = FullTiltDegrees * FMath::Pow(Index / (CabinetsPerArray - 1.0), 3.0);
					const double Tilt = FMath::DegreesToRadians(TiltDegrees);

					Cabinets.Add({.Centre = Centre, .TiltDegrees = TiltDegrees});
					Centre -= CabinetPitch * FVector(0.0, FMath::Cos(Tilt), FMath::Sin(Tilt));
				}
			}

			return Cabinets;
		}();

		return Built;
	}

	TConstArrayView<double> RoofGirders()
	{
		static const TArray<double> Built = [] {
			TArray<double> Xs;

			for (int32 Girder = 0; Girder < RoofGirderCount; ++Girder)
			{
				Xs.Add(RoofGirderSpacing * (Girder - RoofGirderCount / 2));
			}

			return Xs;
		}();

		return Built;
	}

	TConstArrayView<FVector> RoofBraces()
	{
		static const TArray<FVector> Built = [] {
			TArray<FVector> Centres;

			for (const double X : RoofGirders().LeftChop(1))
			{
				for (double Z = FirstRoofBraceZ; Z < BackWall; Z += RoofBraceSpacing)
				{
					Centres.Add(FVector(X + RoofGirderSpacing / 2.0, RoofHeight, Z));
				}
			}

			return Centres;
		}();

		return Built;
	}

	TConstArrayView<double> WallColumns()
	{
		static const TArray<double> Built = [] {
			TArray<double> Zs;

			for (int32 Column = 0; Column < WallColumnCount; ++Column)
			{
				Zs.Add(FirstWallColumnZ + WallColumnSpacing * Column);
			}

			return Zs;
		}();

		return Built;
	}

	TConstArrayView<FWash> Washes()
	{
		static const TArray<FWash> Built = {
			{.Height = 14.9, .Z = 17.0, .Length = 21.0},
			{.Height = 15.64, .Z = 31.0, .Length = 22.1},
			{.Height = 16.38, .Z = 39.0, .Length = 23.2},
			{.Height = 16.38, .Z = 49.0, .Length = 26.0},
			{.Height = 16.38, .Z = 57.0, .Length = 28.8},
			{.Height = 16.38, .Z = 69.0, .Length = 31.6},
		};

		return Built;
	}

	TConstArrayView<FPanel> Baffles()
	{
		static const TArray<FPanel> Built = [] {
			TArray<FPanel> Panels;

			for (int32 Baffle = 0; Baffle < 3; ++Baffle)
			{
				Panels.Add({.Centre = FVector(0.0, 18.9 + 1.67 * Baffle, -12.0 + 6.8 * Baffle), .Width = 65.0, .Height = 2.56});
			}

			return Panels;
		}();

		return Built;
	}

	TConstArrayView<double> Spines()
	{
		static const TArray<double> Built = {-30.0, -18.0, -6.0, 6.0, 18.0, 30.0};

		return Built;
	}

	TConstArrayView<double> Carriers()
	{
		static const TArray<double> Built = [] {
			TArray<double> Zs;

			for (const FHangBar& Bar : HangBars())
			{
				Zs.AddUnique(Bar.Z);
			}

			for (const FHoist& Hoist : Hoists())
			{
				Zs.AddUnique(Hoist.Anchor.Z);
			}

			// The PA's arrays hang from the carrier at z 3.
			Zs.AddUnique(3.0);

			for (const FWash& Wash : Washes())
			{
				Zs.AddUnique(Wash.Z);
			}

			Zs.Sort();

			return Zs;
		}();

		return Built;
	}

	FTransform CableTransform(const FHoist& Hoist, const FTrussState& Carrier)
	{
		const FVector Pin = RigLayout::CarrierTransform(Hoist.Carrier, Hoist.CarrierIndex, Carrier).TransformPosition(Hoist.Pin);
		const FVector Span = Hoist.Anchor - Pin;

		return FTransform(FQuat::FindBetweenNormals(FVector::YAxisVector, Span.GetSafeNormal()), (Pin + Hoist.Anchor) / 2.0, FVector(1.0, Span.Size(), 1.0));
	}
}
