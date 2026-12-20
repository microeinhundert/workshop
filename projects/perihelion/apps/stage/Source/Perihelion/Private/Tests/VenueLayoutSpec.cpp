#include "Misc/AutomationTest.h"

#include "Venue/VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FVenueLayoutSpec, "Perihelion.VenueLayout", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** The design's tolerance: a millimetre. */
static constexpr double Millimetre = 0.001;

/** The trusses hung from a kind of parent. */
int32 TrussesOn(const Perihelion::VenueLayout::ETrussParent Parent) const
{
	return Perihelion::VenueLayout::Trusses()
		.FilterByPredicate([Parent](const Perihelion::VenueLayout::FTruss& Truss) {
		return Truss.Parent == Parent;
	}).Num();
}

/** The trusses of a length, to a millimetre. */
int32 TrussesOfLength(const double Length) const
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
		It(TEXT("is a 26 by 17 m screen centred 10 m up at z -16.9"), [this]() {
			TestEqual(TEXT("Centre"), LedWall().Centre, FVector(0.0, 10.0, -16.9), Millimetre);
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

	Describe(TEXT("Wings"), [this]() {
		It(TEXT("stand five a side, 4.35 m wide, from x 15.6 out to 35.2"), [this]() {
			TestEqual(TEXT("Wings"), Wings().Num(), 10);
			TestEqual(TEXT("Stage left innermost"), Wings()[0].Centre, FVector(-15.6, 10.0, -16.7), Millimetre);
			TestEqual(TEXT("Stage left outermost"), Wings()[4].Centre, FVector(-35.2, 10.0, -7.3), Millimetre);
			TestEqual(TEXT("Stage right innermost"), Wings()[5].Centre, FVector(15.6, 10.0, -16.7), Millimetre);

			for (const FPanel& Wing : Wings())
			{
				TestEqual(TEXT("Width"), Wing.Width, 4.35, Millimetre);
			}
		});

		It(TEXT("shorten from 16.9 m to 13.7 m outward"), [this]() {
			TestEqual(TEXT("Innermost"), Wings()[0].Height, 16.9, Millimetre);
			TestEqual(TEXT("Outermost"), Wings()[4].Height, 13.7, Millimetre);
		});
	});

	Describe(TEXT("Trusses"), [this]() {
		It(TEXT("number 60: 7 on the rails, 20 on the flown battens and 33 in the hall"), [this]() {
			TestEqual(TEXT("Trusses"), Trusses().Num(), 60);
			TestEqual(TEXT("On rails"), TrussesOn(ETrussParent::Rail), RailCount);
			TestEqual(TEXT("On flown battens"), TrussesOn(ETrussParent::FlownBatten), FlownBattenCount);
			TestEqual(TEXT("In the hall"), TrussesOn(ETrussParent::Hall), 33);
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

		It(TEXT("stand a slim 18 m tower upright beside each wing, 2.47 m further out"), [this]() {
			const TArray<FTruss> Towers = Trusses().FilterByPredicate([](const FTruss& Truss) {
				return Truss.Type.Section == ETrussSection::Tower;
			});

			TestEqual(TEXT("Towers"), Towers.Num(), 10);

			if (Towers.Num() == 10)
			{
				TestEqual(TEXT("Length"), Towers[0].Type.Length, 18.0, Millimetre);
				TestEqual(TEXT("Roll"), Towers[0].RollDegrees, 90.0, 0.1);
				TestEqual(TEXT("Centre"), Towers[0].Centre, FVector(-18.07, 10.0, -16.89), Millimetre);
			}
		});

		It(TEXT("run a ground truss of 80 m along the stage's front and hang bars of 82 and 66 m over it"), [this]() {
			TestEqual(TEXT("80 m"), TrussesOfLength(80.0), 1);
			TestEqual(TEXT("82 m"), TrussesOfLength(82.0), 1);
			TestEqual(TEXT("66 m"), TrussesOfLength(66.0), 1);
			TestEqual(TEXT("65 m baffle bars"), TrussesOfLength(65.0), 3);
		});

		It(TEXT("come in kinds that also cover the props' masts, stands and solo bar, each once"), [this]() {
			const TConstArrayView<FTrussType> Types = TrussTypes();

			TestTrue(TEXT("16 m mast"), Types.Contains(FTrussType{.Length = 16.0}));
			TestTrue(TEXT("Laser stand"), Types.Contains(FTrussType{.Length = 2.874, .Section = ETrussSection::Stand}));
			TestTrue(TEXT("Solo post"), Types.Contains(FTrussType{.Length = 9.54}));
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
		It(TEXT("rest the seven rails 18 m up, 10 m apart, the centre one furthest downstage"), [this]() {
			TestEqual(TEXT("Rails"), RailRests().Num(), RailCount);
			TestEqual(TEXT("Stage left"), RailRests()[0], FVector(-30.0, 18.0, -2.85), Millimetre);
			TestEqual(TEXT("Centre"), RailRests()[3], FVector(0.0, 18.0, 2.4), Millimetre);
			TestEqual(TEXT("Stage right"), RailRests()[6], FVector(30.0, 18.0, -2.85), Millimetre);
		});

		It(TEXT("rest the 20 flown battens 16 m up in four banks every 18 m from z 8"), [this]() {
			TestEqual(TEXT("Flown battens"), FlownRests().Num(), FlownBattenCount);
			TestEqual(TEXT("First"), FlownRests()[0], FVector(-5.0, 16.0, 8.0), Millimetre);
			TestEqual(TEXT("Second bank's first"), FlownRests()[6], FVector(-10.0, 16.0, 26.0), Millimetre);
			TestEqual(TEXT("Last"), FlownRests()[19], FVector(20.0, 16.0, 62.0), Millimetre);
		});

		It(TEXT("hang each root from two hoists 4 m either side of its centre, anchored at 22.34 m"), [this]() {
			TestEqual(TEXT("Hoists"), Hoists().Num(), 2 * (RailCount + FlownBattenCount));

			for (const FHoist& Hoist : Hoists())
			{
				TestEqual(TEXT("Anchor height"), Hoist.Anchor.Y, AnchorHeight, Millimetre);
				TestEqual(TEXT("Pin offset"), FMath::Abs(Hoist.Pin.X), 4.0, Millimetre);
			}
		});

		It(TEXT("drop a rail's cable plumb 3.12 m from its pin to its anchor at rest"), [this]() {
			const FHoist& Hoist = Hoists()[0];
			const FTransform Cable = CableTransform(Hoist, RootTransform(RailRests()[0], {.Height = RailRests()[0].Y}));

			TestEqual(TEXT("Length"), Cable.GetScale3D().Y, 3.12, Millimetre);
			TestEqual(TEXT("Direction"), Cable.GetRotation().RotateVector(FVector::YAxisVector), FVector::YAxisVector, Millimetre);
		});

		It(TEXT("stretch a cable from its rolled root's pin to its anchor"), [this]() {
			const FHoist& Hoist = Hoists().Last();
			const FTransform Root = RootTransform(FVector(20.0, 0.0, 62.0), {.Height = 8.94, .Tilt = 9.8});
			const FTransform Cable = CableTransform(Hoist, Root);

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

	Describe(TEXT("Roof and walls"), [this]() {
		It(TEXT("runs 11 girders every 6 m from x -30 to 30, crossed by 120 brace pairs"), [this]() {
			TestEqual(TEXT("Girders"), RoofGirders().Num(), 11);
			TestEqual(TEXT("First"), RoofGirders()[0], -30.0, Millimetre);
			TestEqual(TEXT("Last"), RoofGirders().Last(), 30.0, Millimetre);
			TestEqual(TEXT("Brace pairs"), RoofBraces().Num(), 120);
			TestEqual(TEXT("First brace pair"), RoofBraces()[0], FVector(-27.0, 23.0, -16.0), Millimetre);
		});

		It(TEXT("stands 17 columns along each side wall from z -14.75, short of the back wall"), [this]() {
			TestEqual(TEXT("Columns"), WallColumns().Num(), 17);
			TestEqual(TEXT("First"), WallColumns()[0], -14.75, Millimetre);
			TestEqual(TEXT("Last"), WallColumns().Last(), 69.25, Millimetre);
		});

		It(TEXT("closes the hall 67.125 m behind the apron edge"), [this]() {
			TestEqual(TEXT("Back wall"), BackWall - ApronEdge, 67.125, Millimetre);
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
		It(TEXT("lay one beam under the roof wherever a pick hangs, each once"), [this]() {
			const TConstArrayView<double> Zs = Carriers();

			for (const FHoist& Hoist : Hoists())
			{
				TestTrue(TEXT("Over each hoist"), Zs.Contains(Hoist.Anchor.Z));
			}

			for (const FHangBar& Bar : HangBars())
			{
				TestTrue(TEXT("Over each hang bar"), Zs.Contains(Bar.Z));
			}

			TestTrue(TEXT("Over the PA"), Zs.Contains(3.0));

			for (int32 Index = 1; Index < Zs.Num(); ++Index)
			{
				TestTrue(TEXT("Ascending, each once"), Zs[Index] > Zs[Index - 1]);
			}
		});
	});
}

#endif
