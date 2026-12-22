#include "Misc/AutomationTest.h"

#include "LaserBeams.h"
#include "PropsLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Where the stage's props stand and which way they face: the fixtures' mounts, the front of the stage, the booth, the
 * laser projectors and the solo set.
 */
BEGIN_DEFINE_SPEC(FPropsLayoutSpec, "Perihelion.PropsLayout", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A millimetre, the tolerance a viewer could see on a placement.
 */
static constexpr double Millimetre = 0.001;

/**
 * Tests that a prop stands where the design has it, to a millimetre on each axis of the stage plan.
 */
void TestPlace(const FString& What, const FVector& Actual, const FVector& Expected)
{
	TestTrue(FString::Printf(TEXT("%s at %s, designed at %s"), *What, *Actual.ToString(), *Expected.ToString()), Actual.Equals(Expected, Millimetre));
}

END_DEFINE_SPEC(FPropsLayoutSpec)

void FPropsLayoutSpec::Define()
{
	using namespace Perihelion;
	using namespace Perihelion::PropsLayout;

	Describe(TEXT("The fixtures' mounts"), [this]() {
		It(TEXT("leaves the apron's slots at the pyro jets free"), [this]() {
			const TArray<int32> Slots = ApronSlots();
			TestEqual(TEXT("Apron slots"), Slots.Num(), 55);

			for (const int32 Slot : {5, 11, 13, 17, 21, -5, -21})
			{
				TestFalse(FString::Printf(TEXT("Slot %d, beside a jet"), Slot), Slots.Contains(Slot));
			}

			for (const int32 Slot : {0, 4, 6, 32, -32})
			{
				TestTrue(FString::Printf(TEXT("Slot %d"), Slot), Slots.Contains(Slot));
			}
		});

		It(TEXT("stands the apron and the back row on pads, hangs the ladders and the gap columns under shelves and the rest on clamps"), [this]() {
			for (const FRigFixture& Fixture : RigLayout::Fixtures())
			{
				const bool bIsShelved = Fixture.Group == EFixtureGroup::Ladders || Fixture.Group == EFixtureGroup::GapColumns;
				const EFixtureMount Expected = Fixture.Group == EFixtureGroup::Apron || Fixture.Group == EFixtureGroup::BackRow ? EFixtureMount::Pad : bIsShelved ? EFixtureMount::Shelf : EFixtureMount::Clamp;
				TestEqual(FString::Printf(TEXT("Group %d's mount"), static_cast<int32>(Fixture.Group)), MountOf(Fixture), Expected);
			}

			TestEqual(TEXT("Base pads"), BasePads().Num(), 55 + 29);
			TestEqual(TEXT("Head shelves"), HeadShelves().Num(), 26 + 114);
		});

		It(TEXT("sets each pad 56.8 cm under its head's pivot, its top under the head's feet, and each shelf over its head, braced back to its mast"), [this]() {
			TestPlace(TEXT("The first base pad"), BasePads()[0], FVector(-38.4, 1.457, 5.0));
			TestPlace(TEXT("The back row's last pad"), BasePads().Last(), FVector(16.24, 2.717, -14.53));
			const TArray<FHeadShelf> Shelves = HeadShelves();
			TestPlace(TEXT("House left's top shelf"), Shelves[12].Centre, FVector(-22.96, 15.799, 0.729));
			TestEqual(TEXT("House left's top shelf depth"), Shelves[12].Depth, 1.142, 0.001);

			const FGapColumn& Column = RigLayout::GapColumns()[0];
			const FHeadShelf& First = Shelves[26];
			TestPlace(TEXT("The first gap column's bottom shelf"), First.Centre, FVector(Column.FirstPlace.X, Column.FirstPlace.Y + 0.595, Column.FirstPlace.Z + (0.3 - ColumnMastSetBack() - 0.022) / 2.0));
			TestEqual(TEXT("The first gap column's mast face"), First.MastFace, Column.FirstPlace.Z - ColumnMastSetBack() + VenueLayout::TrussSection(VenueLayout::ETrussSection::Tower).Depth / 2.0, 0.001);
		});
	});

	Describe(TEXT("The front of the stage"), [this]() {
		It(TEXT("lines the front with 40 pit units 2 m apart and 54 barricade sections 1.18 m apart"), [this]() {
			const TArray<FVector> Units = PitUnits();
			const TArray<FVector> Sections = Barricades();
			TestEqual(TEXT("Pit units"), Units.Num(), 40);
			TestPlace(TEXT("The first pit unit"), Units[0], FVector(-39.0, 0.0, 5.08));
			TestPlace(TEXT("The last pit unit"), Units.Last(), FVector(39.0, 0.0, 5.08));
			TestEqual(TEXT("Barricade sections"), Sections.Num(), 54);
			TestPlace(TEXT("The first section"), Sections[0], FVector(-31.27, 0.0, 6.51));
			TestPlace(TEXT("The last section"), Sections.Last(), FVector(31.27, 0.0, 6.51));
		});

		It(TEXT("places six CO2 nozzles and ten pyro jets on the apron"), [this]() {
			TestEqual(TEXT("Nozzles"), Co2Nozzles().Num(), 6);
			TestPlace(TEXT("The first nozzle"), Co2Nozzles()[0], FVector(-4.2, 1.47, 5.14));
			TestEqual(TEXT("Jets"), PyroJets().Num(), 10);
			TestPlace(TEXT("The last jet"), PyroJets().Last(), FVector(25.2, 1.63, 5.3));
		});

		It(TEXT("stands every pyro jet on the deck"), [this]() {
			for (const FVector& Jet : PyroJets())
			{
				TestEqual(FString::Printf(TEXT("The foot of the jet at x %.2f"), Jet.X), Jet.Y - PyroJetHeight / 2.0, VenueLayout::DeckTop, Millimetre);
			}
		});

		It(TEXT("steps the risers back and up in three tiers"), [this]() {
			const TArray<FRiserTier> Tiers = RiserTiers();
			TestEqual(TEXT("Tiers"), Tiers.Num(), 3);
			TestEqual(TEXT("The last tier's depth"), Tiers[2].Z, -14.83, Millimetre);
			TestEqual(TEXT("The last tier's width"), Tiers[2].Width, 36.0, Millimetre);
			TestEqual(TEXT("The last tier's height"), Tiers[2].Height, 1.26, Millimetre);
		});
	});

	Describe(TEXT("The booth and the lasers"), [this]() {
		It(TEXT("places the six laser projectors outside the gap columns in mirrored pairs first, then the gap columns' twenty"), [this]() {
			const TArray<FTransform> Projectors = LaserProjectors();
			TestEqual(TEXT("Projectors"), Projectors.Num(), LaserProjectorCount);
			TestEqual(TEXT("The gap columns'"), Projectors.Num() - ReferenceLaserProjectorCount, 20);
			TestPlace(TEXT("The first"), Projectors[0].GetTranslation(), FVector(-8.4, 4.7, 1.8));
			TestPlace(TEXT("The last before the gap columns'"), Projectors[ReferenceLaserProjectorCount - 1].GetTranslation(), FVector(15.0, 19.9, 1.6));
			TestPlace(TEXT("The first's base"), LaserBase(RigLayout::LaserProjectors()[0]), FVector(-8.4, 4.32, 1.8));
			TestPlace(TEXT("The upper right's base, over its housing"), LaserBase(RigLayout::LaserProjectors()[5]), FVector(15.0, 20.28, 1.6));
			TestTrue(TEXT("The upper right hangs upside down"), Projectors[5].TransformVectorNoScale(FVector::YAxisVector).Y < -0.9);
			TestTrue(TEXT("The upper right's front looks at the audience"), Projectors[5].TransformVectorNoScale(FVector::ZAxisVector).Equals(LaserBeams::Direction(RigLayout::LaserProjectors()[5], FVector2D::ZeroVector), 1e-6));
			TestTrue(TEXT("The first's front looks up at the audience"), Projectors[0].TransformVectorNoScale(FVector::ZAxisVector).Equals(LaserBeams::Direction(RigLayout::LaserProjectors()[0], FVector2D::ZeroVector), 1e-6));
		});

		It(TEXT("aims both monitor stacks' middle cabinets at the performer's head"), [this]() {
			const TArray<FTransform> Cabinets = MonitorCabinets();
			TestEqual(TEXT("Cabinets"), Cabinets.Num(), 6);
			TestPlace(TEXT("The first cabinet"), Cabinets[0].GetTranslation(), FVector(-1.8337, 3.3409, -3.8073));
			TestPlace(TEXT("The last cabinet"), Cabinets[5].GetTranslation(), FVector(1.9668, 4.0043, -3.8503));

			// Where each middle cabinet's axis crosses the centre line: one point for both, at a standing performer's
			// head height above the booth's platform.
			TArray<FVector> Crossings;

			for (const int32 Middle : {1, 4})
			{
				const FVector Grille = Cabinets[Middle].TransformVectorNoScale(FVector(0.0, 0.0, -1.0));
				const FVector From = Cabinets[Middle].GetTranslation();
				Crossings.Add(From + Grille * (-From.X / Grille.X));
			}

			const double HeadHeight = Crossings[0].Y - BoothBox().Max.Y;
			TestPlace(TEXT("The right stack's crossing"), Crossings[1], Crossings[0]);
			TestTrue(FString::Printf(TEXT("The crossing %.3f m above the platform"), HeadHeight), HeadHeight > 1.4 && HeadHeight < 1.9);
			TestTrue(FString::Printf(TEXT("The crossing %.3f m deep, behind the desk"), Crossings[0].Z), Crossings[0].Z < Desk().Min.Z);
		});

		It(TEXT("stands the four players on the desk, the outer pair in red rails"), [this]() {
			const TArray<FTransform> Players = BoothPlayers();
			TestEqual(TEXT("Players"), Players.Num(), 4);
			TestPlace(TEXT("The first player"), Players[0].GetTranslation(), FVector(-0.958, 3.5715, -2.576));
			TestTrue(TEXT("The first is outer"), IsOuterPlayer(0));
			TestFalse(TEXT("The second is inner"), IsOuterPlayer(1));
			TestTrue(TEXT("The desk's top is above the booth box"), Desk().Max.Y > BoothBox().Max.Y);
		});
	});

	Describe(TEXT("The solo set"), [this]() {
		It(TEXT("hangs its fixture upside down 83 cm under the bar"), [this]() {
			const FTransform Fixture = SoloFixture();
			TestPlace(TEXT("The fixture"), Fixture.GetTranslation(), FVector(0.0, 10.42, 4.0));
			TestPlace(TEXT("The fixture's up"), Fixture.TransformVectorNoScale(FVector::YAxisVector), FVector(0.0, -1.0, 0.0));
			TestEqual(TEXT("Trusses"), SoloTrusses().Num(), 3);
			TestEqual(TEXT("The posts' length"), SoloTrusses()[1].Type.Length, 9.54, Millimetre);
			TestPlace(TEXT("The house left post's centre"), SoloTrusses()[1].Placement.GetTranslation(), SoloBar().TransformPosition(FVector(-12.48, -4.95, 0.0)));
		});
	});
}

#endif
