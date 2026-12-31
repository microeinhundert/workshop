#include "Misc/AutomationTest.h"

#include "PropsLayout.h"
#include "Score.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Where the venue's parts stand and how large they are: the LED screens,
 * the booth, the trusses and their hoists, the PA and the hall.
 */
BEGIN_DEFINE_SPEC(FVenueLayoutSpec, "Perihelion.VenueLayout", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How close a measure must be to the design sheet's, metres: a millimetre.
 */
static constexpr double Millimetre = 0.001;

/**
 * The rounding of a clearance: a micrometre, far under anything a viewer
 * could see, so a foot that should stand on the deck stands on it.
 */
static constexpr double Micrometre = 1e-6;

/**
 * The height a flown screen keeps over the floor where people walk: a tall person's raised hand, 2.4 m, with a margin.
 */
static constexpr double HeadHeight = 2.5;

/**
 * The trusses a kind of carrier holds.
 */
static int32 TrussesOn(const Perihelion::ECarrierKind Kind)
{
	return Perihelion::VenueLayout::Trusses()
		.FilterByPredicate([Kind](const Perihelion::VenueLayout::FTruss& Truss) {
		return Truss.Carrier.Kind == Kind;
	}).Num();
}

/**
 * The trusses of a length, to a millimetre.
 */
static int32 TrussesOfLength(const double Length)
{
	return Perihelion::VenueLayout::Trusses()
		.FilterByPredicate([Length](const Perihelion::VenueLayout::FTruss& Truss) {
		return FMath::IsNearlyEqual(Truss.Type.Length, Length, Millimetre);
	}).Num();
}

END_DEFINE_SPEC(FVenueLayoutSpec)

void FVenueLayoutSpec::Define()
{
	using namespace Perihelion;
	using namespace Perihelion::VenueLayout;

	Describe(TEXT("LED wall"), [this]() {
		It(TEXT("is a 26 by 17 m screen centred 10.01 m up at z -16.9, its frame standing on the deck"), [this]() {
			TestEqual(TEXT("Centre"), LedWall().Centre, FVector(0.0, 10.0125, -16.9), Millimetre);
			TestEqual(TEXT("Width"), LedWall().Width, 26.0, Millimetre);
			TestEqual(TEXT("Height"), LedWall().Height, 17.0, Millimetre);
		});

		It(TEXT("sits in a frame 26.076 by 17.085 m"), [this]() {
			const FVector2D Outline = DisplayFrameOutline(LedWall());

			TestEqual(TEXT("Frame width"), Outline.X, 26.076, Millimetre);
			TestEqual(TEXT("Frame height"), Outline.Y, 17.085, Millimetre);
		});

		It(TEXT("is framed with its ten wings"), [this]() {
			TestEqual(TEXT("Framed screens"), FramedScreens().Num(), 11);
			TestEqual(TEXT("First framed screen"), FramedScreens()[0].Centre, LedWall().Centre, Millimetre);
		});
	});

	Describe(TEXT("LED surfaces"), [this]() {
		It(TEXT("are every one whole 0.5 m tiles of the one panel: the wall, the wings, the booth's front and the carriers' screens"), [this]() {
			TArray<FPanel> Surfaces(FramedScreens());
			Surfaces.Append({BoothScreen(), RailScreen(), BattenScreen()});

			for (const FPanel& Surface : Surfaces)
			{
				const double Across = Surface.Width / Backdrop::TileSize;
				const double High = Surface.Height / Backdrop::TileSize;
				TestEqual(FString::Printf(TEXT("Tiles across a %.3f m surface"), Surface.Width), Across, static_cast<double>(FMath::RoundToInt(Across)), Millimetre);
				TestEqual(FString::Printf(TEXT("Tiles up a %.3f m surface"), Surface.Height), High, static_cast<double>(FMath::RoundToInt(High)), Millimetre);
			}
		});

		It(TEXT("cover the booth's front face with 18 by 4 tiles, 9 by 2 m, 2 cm proud of it"), [this]() {
			TestEqual(TEXT("Width"), BoothScreen().Width, 9.0, Millimetre);
			TestEqual(TEXT("Block's width"), BoothBlockSize.X, 9.0, Millimetre);
			TestEqual(TEXT("Height"), BoothScreen().Height, 2.0, Millimetre);
			TestEqual(TEXT("Top"), BoothScreen().Centre.Y + BoothScreen().Height / 2.0, BoothBlockCentre.Y + BoothBlockSize.Y / 2.0, Millimetre);
			TestEqual(TEXT("Proud"), BoothScreen().Centre.Z - (BoothBlockCentre.Z + BoothBlockSize.Z / 2.0), 0.02, Millimetre);
		});

		It(TEXT("hang 18 by 2 tiles, 9 by 1 m, on each carrier, a rail's clear of its truss's top chords"), [this]() {
			const FTrussSection Standard = TrussSection(ETrussSection::Standard);

			for (const FPanel& Screen : {RailScreen(), BattenScreen()})
			{
				TestEqual(TEXT("Width"), Screen.Width, 9.0, Millimetre);
				TestEqual(TEXT("Height"), Screen.Height, 1.0, Millimetre);
			}

			TestTrue(TEXT("Rail screen over the top chords"), RailScreen().Centre.Y - RailScreen().Height / 2.0 > Standard.Height / 2.0 + Standard.ChordRadius);
			TestEqual(TEXT("Rail screen's centre"), RailScreen().Centre, FVector(0.0, 0.82, 0.3), Millimetre);
			TestEqual(TEXT("Batten screen's centre"), BattenScreen().Centre, FVector(0.0, 0.15, 0.56), Millimetre);
		});
	});

	Describe(TEXT("Wings"), [this]() {
		It(TEXT("stand five a side, 2.5 m wide with a 1 m gap between, from x 15.25 out to 29.25, the outermost edge 2.5 m inside the audience floor's side"), [this]() {
			TestEqual(TEXT("Wings"), Wings().Num(), 10);
			TestEqual(TEXT("House left innermost"), Wings()[0].Centre, FVector(-15.25, 10.0125, -16.7), Millimetre);
			TestEqual(TEXT("House left outermost"), Wings()[4].Centre, FVector(-29.25, 10.0125, -7.3), Millimetre);
			TestEqual(TEXT("House right innermost"), Wings()[5].Centre, FVector(15.25, 10.0125, -16.7), Millimetre);
			TestEqual(TEXT("Gap beside the wall"), Wings()[5].Centre.X - Wings()[5].Width / 2.0 - LedWall().Width / 2.0, 1.0, Millimetre);
			TestEqual(TEXT("Gap between wings"), Wings()[6].Centre.X - Wings()[5].Centre.X - Wings()[5].Width, 1.0, Millimetre);
			TestEqual(TEXT("Outermost edge"), Wings()[9].Centre.X + Wings()[9].Width / 2.0, 30.5, Millimetre);

			for (const FPanel& Wing : Wings())
			{
				TestEqual(TEXT("Width"), Wing.Width, 2.5, Millimetre);
			}
		});

		It(TEXT("shorten from 17 m to 13 m outward, a metre a wing, in whole tiles"), [this]() {
			TestEqual(TEXT("Innermost"), Wings()[0].Height, 17.0, Millimetre);
			TestEqual(TEXT("Outermost"), Wings()[4].Height, 13.0, Millimetre);
		});
	});

	Describe(TEXT("Clearance"), [this]() {
		It(TEXT("stands every framed screen's frame on or over the deck, never in it"), [this]() {
			for (const FPanel& Screen : FramedScreens())
			{
				const double Lowest = Screen.Centre.Y - DisplayFrameOutline(Screen).Y / 2.0;
				TestTrue(FString::Printf(TEXT("The frame of the screen at x %.2f, its foot %.4f m over the deck"), Screen.Centre.X, Lowest - DeckTop), Lowest >= DeckTop - Micrometre);
			}
		});

		It(TEXT("stands the booth's block, its riser and its panel's frame on the deck"), [this]() {
			const FPanel Booth = BoothScreen();
			const double FrameFoot = Booth.Centre.Y - DisplayFrameOutline(Booth).Y / 2.0;
			const double BlockFoot = BoothBlockCentre.Y - BoothBlockSize.Y / 2.0;

			TestEqual(TEXT("The panel's frame's foot on the deck"), FrameFoot, DeckTop, Micrometre);
			TestEqual(TEXT("The block's foot on the deck"), BlockFoot, DeckTop, Micrometre);
			TestEqual(TEXT("The riser's foot on the deck"), PropsLayout::BoothBox().Min.Y, DeckTop, Micrometre);
			TestEqual(TEXT("The panel's top flush with the desk"), Booth.Centre.Y + Booth.Height / 2.0, BoothBlockCentre.Y + BoothBlockSize.Y / 2.0, Micrometre);
		});

		It(TEXT("keeps the flown battens' screens over head height wherever the score flies them over the audience"), [this]() {
			const FPanel Face = BattenScreen();
			double Lowest = TNumericLimits<double>::Max();

			for (int32 HalfBeat = 0; HalfBeat < 2 * Score::ActCount * Score::BeatsPerAct; ++HalfBeat)
			{
				const FShowFrame Frame = Score::FrameAt(HalfBeat * 30.0 / Score::Tempo);

				for (const FFlownBatten& Batten : RigLayout::FlownBattens())
				{
					const FTransform Carrier = RigLayout::CarrierTransform(Frame, FCarrier{ECarrierKind::FlownBatten, Batten.Index});

					for (const double Across : {-0.5, 0.5})
					{
						for (const double Depth : {-1.0, 1.0})
						{
							const FVector Corner = Carrier.TransformPosition(FVector(Across * Face.Width, Face.Centre.Y - Face.Height / 2.0, Depth * Face.Centre.Z));
							const double Floor = FMath::Max(0.0, Corner.Z - RakeStart) * RakeSlope;
							Lowest = FMath::Min(Lowest, Corner.Y - Floor);
						}
					}
				}
			}

			TestTrue(FString::Printf(TEXT("The lowest screen edge %.2f m over the floor under it"), Lowest), Lowest > HeadHeight);
		});
	});

	Describe(TEXT("Trusses"), [this]() {
		It(TEXT("number 59: 7 on the rails, 20 on the flown battens and 32 in the hall"), [this]() {
			TestEqual(TEXT("Trusses"), Trusses().Num(), 59);
			TestEqual(TEXT("On rails"), TrussesOn(ECarrierKind::Rail), RailCount);
			TestEqual(TEXT("On flown battens"), TrussesOn(ECarrierKind::FlownBatten), FlownBattenCount);
			TestEqual(TEXT("In the hall"), TrussesOn(ECarrierKind::Fixed), 32);
		});

		It(TEXT("span the roof with 11 trusses of 96 m at 23 m, every 8 m from z -14 to 66"), [this]() {
			const TArray<FTruss> Roof = Trusses().FilterByPredicate([](const FTruss& Truss) {
				return FMath::IsNearlyEqual(Truss.Type.Length, RoofTrussLength, Millimetre);
			});

			TestEqual(TEXT("Roof trusses"), Roof.Num(), 11);

			if (Roof.Num() == 11)
			{
				TestEqual(TEXT("First"), Roof[0].Centre, FVector(0.0, 23.0, -14.0), Millimetre);
				TestEqual(TEXT("Last"), Roof[10].Centre, FVector(0.0, 23.0, 66.0), Millimetre);
			}
		});

		It(TEXT("stand a slim 18 m tower upright behind each wing, clear of the gaps"), [this]() {
			const TArray<FTruss> Towers = Trusses().FilterByPredicate([](const FTruss& Truss) {
				return Truss.Type.Section == ETrussSection::Tower;
			});

			TestEqual(TEXT("Towers"), Towers.Num(), 10);

			if (Towers.Num() == 10)
			{
				TestEqual(TEXT("Length"), Towers[0].Type.Length, 18.0, Millimetre);
				TestEqual(TEXT("Roll"), Towers[0].RollDegrees, 90.0, 0.1);
				TestEqual(TEXT("Centre"), Towers[0].Centre, FVector(-15.25, 10.0125, -16.89), Millimetre);
			}
		});

		It(TEXT("lie over the stage's deck, never in it"), [this]() {
			for (const FTruss& Truss : Trusses())
			{
				// The wings' towers stand upright on the deck.
				const FTrussSection Section = TrussSection(Truss.Type.Section);
				const bool bIsOverStage = Truss.Carrier.Kind == ECarrierKind::Fixed && Truss.RollDegrees == 0.0 && Truss.Centre.Z < ApronEdge;
				const double Underside = Truss.Centre.Y - Section.Height / 2.0 - Section.ChordRadius;
				TestTrue(FString::Printf(TEXT("The %.0f m truss at %s"), Truss.Type.Length, *Truss.Centre.ToCompactString()), !bIsOverStage || Underside >= DeckTop);
			}
		});

		It(TEXT("run hang bars of 82 and 66 m over the stage"), [this]() {
			TestEqual(TEXT("82 m"), TrussesOfLength(82.0), 1);
			TestEqual(TEXT("66 m"), TrussesOfLength(66.0), 1);
			TestEqual(TEXT("65 m baffle bars"), TrussesOfLength(65.0), 3);
		});

		It(TEXT("come in kinds that also cover the props' masts and stands, each once"), [this]() {
			const TConstArrayView<FTrussType> Types = TrussTypes();

			TestTrue(TEXT("16 m mast"), Types.Contains(FTrussType{.Length = 16.0}));
			TestTrue(TEXT("Laser stand"), Types.Contains(FTrussType{.Length = 2.874, .Section = ETrussSection::Stand}));
			TestTrue(TEXT("Tower"), Types.Contains(FTrussType{.Length = 18.0, .Section = ETrussSection::Tower}));

			for (int32 Index = 0; Index < Types.Num(); ++Index)
			{
				TestEqual(TEXT("Each kind once"), Types.Find(Types[Index]), Index);
			}
		});

		It(TEXT("make the standard section 52 by 56 cm between chords of 72 mm"), [this]() {
			const FTrussSection Standard = TrussSection(ETrussSection::Standard);

			TestEqual(TEXT("Height"), Standard.Height, 0.52, Millimetre);
			TestEqual(TEXT("Depth"), Standard.Depth, 0.56, Millimetre);
			TestEqual(TEXT("Chord diameter"), 2.0 * Standard.ChordRadius, 0.072, Millimetre);
		});
	});

	Describe(TEXT("Moving roots"), [this]() {
		It(TEXT("carry one 9 m truss on each rail and flown batten, centred on it"), [this]() {
			for (const FTruss& Truss : Trusses())
			{
				if (Truss.Carrier.Kind != ECarrierKind::Fixed)
				{
					TestEqual(TEXT("Length"), Truss.Type.Length, 9.0, Millimetre);
					TestEqual(TEXT("Centre in the carrier's frame"), Truss.Centre, FVector::ZeroVector, Millimetre);
				}
			}
		});

		It(TEXT("hang each root from two hoists 4 m either side of its centre, anchored at 22.34 m"), [this]() {
			TestEqual(TEXT("Hoists"), Hoists().Num(), 2 * (RailCount + FlownBattenCount));

			for (const FHoist& Hoist : Hoists())
			{
				TestEqual(TEXT("Anchor height"), Hoist.Anchor.Y, AnchorHeight, Millimetre);
				TestEqual(TEXT("Pin offset"), FMath::Abs(Hoist.Pin.X), 4.0, Millimetre);
			}
		});

		It(TEXT("drop a rail's cable plumb 3.52 m from its pin, 1.22 m over the rail's rest at 17.6 m, to its anchor"), [this]() {
			const FHoist& Hoist = Hoists()[0];
			const FTransform Cable = CableTransform(Hoist, RigLayout::RestState(FCarrier{ECarrierKind::Rail, 0}));

			TestEqual(TEXT("Length"), Cable.GetScale3D().Y, 3.52, Millimetre);
			TestEqual(TEXT("Direction"), Cable.GetRotation().RotateVector(FVector::YAxisVector), FVector::YAxisVector, Millimetre);
		});

		It(TEXT("stretch a cable from its tilted root's pin to its anchor"), [this]() {
			const FHoist& Hoist = Hoists().Last();
			const FTrussState State{.Height = 8.94, .Tilt = 9.8};
			const FTransform Root = RigLayout::CarrierTransform(Hoist.Carrier, State);
			const FTransform Cable = CableTransform(Hoist, State);

			TestEqual(TEXT("Lower end at the pin"), Cable.TransformPosition(FVector(0.0, -0.5, 0.0)), Root.TransformPosition(Hoist.Pin), Millimetre);
			TestEqual(TEXT("Upper end at the anchor"), Cable.TransformPosition(FVector(0.0, 0.5, 0.0)), Hoist.Anchor, Millimetre);
		});
	});

	Describe(TEXT("PA"), [this]() {
		It(TEXT("hangs four arrays of 15 cabinets from y 17 at z 3"), [this]() {
			TestEqual(TEXT("Cabinets"), PaCabinets().Num(), 60);
			TestEqual(TEXT("First array's top"), PaCabinets()[0].Centre, FVector(-13.35, 17.0, 3.0), Millimetre);
			TestEqual(TEXT("Second array's top"), PaCabinets()[15].Centre, FVector(-28.5, 17.0, 3.0), Millimetre);
		});

		It(TEXT("stacks each cabinet 60.3 cm below the last, tilting further down to 38.4 degrees"), [this]() {
			const TConstArrayView<FPaCabinet> Array = PaCabinets().Left(15);

			for (int32 Index = 1; Index < Array.Num(); ++Index)
			{
				TestEqual(TEXT("Pitch"), FVector::Dist(Array[Index - 1].Centre, Array[Index].Centre), 0.603, Millimetre);
				TestTrue(TEXT("Tilting further"), Array[Index].TiltDegrees > Array[Index - 1].TiltDegrees);
			}

			TestEqual(TEXT("Bottom tilt"), Array.Last().TiltDegrees, 38.39, 0.1);
			TestEqual(TEXT("Bottom"), Array.Last().Centre, FVector(-13.35, 8.763, 1.809), Millimetre);
		});
	});

	Describe(TEXT("The floor"), [this]() {
		It(TEXT("ends at a wall 67.125 m behind the apron edge, under the back balcony"), [this]() {
			TestEqual(TEXT("Back wall"), BackWall - ApronEdge, 67.125, Millimetre);
		});

		It(TEXT("runs from outer wall to outer wall, so nothing beside the stage stands over the void"), [this]() {
			TestEqual(TEXT("Width"), FloorWidth, 99.0, Millimetre);
			TestEqual(TEXT("Length"), HallLength, 99.0, Millimetre);
			TestTrue(TEXT("Under the whole platform"), UpstageEnd < PlatformCentreZ - PlatformDepth / 2.0);
		});
	});

	Describe(TEXT("Washes and baffles"), [this]() {
		It(TEXT("hangs six washes from z 17 to 69, widening from 21 to 31.6 m"), [this]() {
			TestEqual(TEXT("Washes"), Washes().Num(), 6);
			TestEqual(TEXT("First depth"), Washes()[0].Z, 17.0, Millimetre);
			TestEqual(TEXT("Last depth"), Washes().Last().Z, 69.0, Millimetre);
			TestEqual(TEXT("First length"), Washes()[0].Length, 21.0, Millimetre);
			TestEqual(TEXT("Last length"), Washes().Last().Length, 31.6, Millimetre);
		});

		It(TEXT("rises three baffles toward the audience, each on a bar 1.6 m below its centre"), [this]() {
			TestEqual(TEXT("Baffles"), Baffles().Num(), 3);
			TestEqual(TEXT("Last"), Baffles().Last().Centre, FVector(0.0, 22.24, 1.6), Millimetre);
			TestEqual(TEXT("Hang bars"), HangBars().Num(), 5);
			TestEqual(TEXT("Last bar"), HangBars().Last().Height, 20.64, Millimetre);
		});
	});

	Describe(TEXT("Carriers"), [this]() {
		It(TEXT("lay one beam wherever a pick hangs, but where a roof truss passes and takes it"), [this]() {
			const TConstArrayView<double> Zs = Carriers();
			TArray<double> Picks = {3.0};

			for (const FHoist& Hoist : Hoists())
			{
				Picks.AddUnique(Hoist.Anchor.Z);
			}

			for (const FHangBar& Bar : HangBars())
			{
				Picks.AddUnique(Bar.Z);
			}

			for (const double Pick : Picks)
			{
				TestTrue(FString::Printf(TEXT("The picks at z %.2f hang from a carrier or from a roof truss, not from both"), Pick), Zs.Contains(Pick) != HangsFromRoofTruss(Pick));
			}

			for (const double Pick : {-13.7, 1.6, 2.14, 25.74})
			{
				TestTrue(FString::Printf(TEXT("A roof truss takes the picks at z %.2f"), Pick), HangsFromRoofTruss(Pick));
			}

			TestEqual(TEXT("Carriers"), Zs.Num(), 16);

			// A beam's flange is 42 cm wide, a roof truss 63 cm over its chords.
			for (const double Carrier : Zs)
			{
				for (int32 Row = 0; Row < RoofTrussCount; ++Row)
				{
					const double Truss = FirstRoofTrussZ + RoofTrussSpacing * Row;
					TestTrue(FString::Printf(TEXT("The carrier at z %.2f beside the roof truss at %.1f"), Carrier, Truss), FMath::Abs(Carrier - Truss) > 0.21 + 0.28 + 0.036);
				}
			}

			for (int32 Index = 1; Index < Zs.Num(); ++Index)
			{
				TestTrue(TEXT("Ascending, each once"), Zs[Index] > Zs[Index - 1]);
			}
		});
	});
}

#endif
