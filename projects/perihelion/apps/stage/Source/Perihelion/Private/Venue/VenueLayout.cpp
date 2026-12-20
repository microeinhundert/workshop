#include "Venue/VenueLayout.h"

namespace Perihelion::VenueLayout
{
	namespace
	{
		/** The hoists' pins: 4 m either side of a root's centre, 26 cm behind it, 1.22 m above a rail's and 78 cm above a flown batten's. */
		constexpr double PinOffset = 4.0;
		constexpr double PinDepth = -0.26;
		constexpr double RailPinHeight = 1.22;
		constexpr double FlownPinHeight = 0.78;

		/** The rails' and the flown battens' trusses. */
		constexpr double RootTrussLength = 9.0;

		/** The flown battens' banks: the first at z 8, then every 18 m. */
		constexpr double FirstBankZ = 8.0;
		constexpr double BankSpacing = 18.0;

		/** The baffles stand on a hang bar 1.6 m below their centre, just under their lower edge. */
		constexpr double BaffleBarDrop = 1.6;

		/** The washes' trusses ride 35 cm above their canopy beams. */
		constexpr double WashTrussRise = 0.35;

		/** A wing screen, five per side, `Index` 0 innermost. */
		FPanel Wing(const double Side, const int32 Index)
		{
			return {.Centre = FVector(Side * (15.6 + 4.9 * Index), 10.0, -16.7 + 2.35 * Index), .Width = 4.35, .Height = 16.9 - 0.8 * Index};
		}

		/** A rail's rest, `Offset` -3 (stage left) to 3. */
		FVector RailRest(const int32 Offset)
		{
			return FVector(10.0 * Offset, 18.0, 2.4 - 1.75 * FMath::Abs(Offset));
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
		return {.Centre = FVector(0.0, 10.0, -16.9), .Width = 26.0, .Height = 17.0};
	}

	TConstArrayView<FPanel> Wings()
	{
		static const TArray<FPanel> Built = [] {
			TArray<FPanel> Panels;

			for (const double Side : {-1.0, 1.0})
			{
				for (int32 Index = 0; Index < 5; ++Index)
				{
					Panels.Add(Wing(Side, Index));
				}
			}

			return Panels;
		}();

		return Built;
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
		return FVector2D(Face.Width + 0.076, Face.Height + 0.085);
	}

	FPanel BoothScreen()
	{
		return {.Centre = FVector(0.0, 2.37, -1.68), .Width = 8.9, .Height = 1.87};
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
				All.Add({.Type = {.Length = RootTrussLength}, .Centre = RailRests()[Rail], .Parent = ETrussParent::Rail, .ParentIndex = Rail});
			}

			for (int32 Row = 0; Row < RoofTrussCount; ++Row)
			{
				All.Add({.Type = {.Length = RoofTrussLength}, .Centre = FVector(0.0, RoofHeight, FirstRoofTrussZ + RoofTrussSpacing * Row)});
			}

			// Each wing stands beside an upright tower truss, 2.47 m further out and 19 cm behind it.
			for (const FPanel& Wing : Wings())
			{
				const double Side = FMath::Sign(Wing.Centre.X);

				All.Add({.Type = {.Length = 18.0, .Section = ETrussSection::Tower}, .Centre = FVector(Wing.Centre.X + Side * 2.47, 10.0, Wing.Centre.Z - 0.19), .RollDegrees = 90.0});
			}

			for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
			{
				All.Add({.Type = {.Length = RootTrussLength}, .Centre = FlownRests()[Batten], .Parent = ETrussParent::FlownBatten, .ParentIndex = Batten});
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

			// The props' trusses: the side ladders' 16 m masts, the laser stands and the solo set's 26 m bar on its two 9.54 m posts.
			Types.AddUnique({.Length = 16.0});
			Types.AddUnique({.Length = 2.874, .Section = ETrussSection::Stand});
			Types.AddUnique({.Length = 26.0});
			Types.AddUnique({.Length = 9.54});

			return Types;
		}();

		return Built;
	}

	TConstArrayView<FVector> RailRests()
	{
		static const TArray<FVector> Built = [] {
			TArray<FVector> Rests;

			for (int32 Offset = -3; Offset <= 3; ++Offset)
			{
				Rests.Add(RailRest(Offset));
			}

			return Rests;
		}();

		return Built;
	}

	TConstArrayView<FVector> FlownRests()
	{
		static const TArray<FVector> Built = [] {
			TArray<FVector> Rests;

			for (int32 Bank = 0; Bank < FlownBankCount; ++Bank)
			{
				for (const double Offset : Bank % 2 == 0 ? TArray<double>{5.0, 15.0, 25.0} : TArray<double>{10.0, 20.0})
				{
					for (const double Side : {-1.0, 1.0})
					{
						Rests.Add(FVector(Side * Offset, 16.0, FirstBankZ + BankSpacing * Bank));
					}
				}
			}

			return Rests;
		}();

		return Built;
	}

	TConstArrayView<FHoist> Hoists()
	{
		static const TArray<FHoist> Built = [] {
			TArray<FHoist> All;

			const auto Suspend = [&All](const ETrussParent Parent, const int32 Index, const FVector& Rest, const double PinHeight) {
				for (const double X : {-PinOffset, PinOffset})
				{
					All.Add({.Parent = Parent, .ParentIndex = Index, .Pin = FVector(X, PinHeight, PinDepth), .Anchor = FVector(Rest.X + X, AnchorHeight, Rest.Z + PinDepth)});
				}
			};

			for (int32 Rail = 0; Rail < RailCount; ++Rail)
			{
				Suspend(ETrussParent::Rail, Rail, RailRests()[Rail], RailPinHeight);
			}

			for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
			{
				Suspend(ETrussParent::FlownBatten, Batten, FlownRests()[Batten], FlownPinHeight);
			}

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

	FTransform RootTransform(const FVector& Rest, const FTrussState& State)
	{
		return FTransform(FQuat(FVector::ZAxisVector, FMath::DegreesToRadians(State.Tilt)), FVector(Rest.X, State.Height, Rest.Z));
	}

	FTransform CableTransform(const FHoist& Hoist, const FTransform& Root)
	{
		const FVector Pin = Root.TransformPosition(Hoist.Pin);
		const FVector Span = Hoist.Anchor - Pin;

		return FTransform(FQuat::FindBetweenNormals(FVector::YAxisVector, Span.GetSafeNormal()), (Pin + Hoist.Anchor) / 2.0, FVector(1.0, Span.Size(), 1.0));
	}
}
