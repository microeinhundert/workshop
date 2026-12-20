#include "Misc/AutomationTest.h"

#include "Props/PropsLayout.h"
#include "ShowFrame.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FPropsLayoutSpec, "Perihelion.PropsLayout", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A millimetre, the tolerance a viewer could see on a placement. */
static constexpr double Millimetre = 0.001;

void TestPlace(const FString& What, const FVector& Actual, const FVector& Expected)
{
	TestTrue(FString::Printf(TEXT("%s at %s, designed at %s"), *What, *Actual.ToString(), *Expected.ToString()), Actual.Equals(Expected, Millimetre));
}

END_DEFINE_SPEC(FPropsLayoutSpec)

void FPropsLayoutSpec::Define()
{
	using namespace Perihelion;
	using namespace Perihelion::PropsLayout;

	Describe(TEXT("The fixtures"), [this]() {
		It(TEXT("places every fixture of the rig, group by group, in the groups' sizes"), [this]() {
			const TArray<FFixturePlace> Places = FixturePlaces();
			int32 Counts[FixtureGroupCount] = {};
			int32 LastGroup = 0;

			for (const FFixturePlace& Place : Places)
			{
				TestTrue(TEXT("The groups come in order"), Place.Group >= LastGroup);
				LastGroup = Place.Group;
				++Counts[Place.Group];
			}

			TestEqual(TEXT("Fixtures"), Places.Num(), FixtureCount);

			for (int32 Group = 0; Group < FixtureGroupCount; ++Group)
			{
				TestEqual(FString::Printf(TEXT("Fixtures of group %d"), Group), Counts[Group], FixtureGroupSizes[Group]);
			}
		});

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

		It(TEXT("stands the apron and the back row on pads and hangs the rest"), [this]() {
			for (const FFixturePlace& Place : FixturePlaces())
			{
				const EFixtureMount Expected = Place.Group == 0 || Place.Group == 4 ? EFixtureMount::Pad : Place.Group == 3 ? EFixtureMount::Shelf : EFixtureMount::Clamp;
				TestEqual(FString::Printf(TEXT("Group %d's mount"), Place.Group), Place.Mount, Expected);
			}

			TestEqual(TEXT("Base pads"), BasePads().Num(), 55 + 29);
			TestEqual(TEXT("Ladder shelves"), LadderShelves().Num(), 26);
		});

		It(TEXT("puts the rows where the plan draws them"), [this]() {
			const TArray<FFixturePlace> Places = FixturePlaces();
			TestPlace(TEXT("The apron's first head"), Places[0].Position, FVector(-38.4, 2.025, 5.0));
			TestPlace(TEXT("The high rear row's first head"), Places[55].Position, FVector(-38.4, 18.19, -8.0));
			TestPlace(TEXT("The first rail's first head, in the rail's frame"), Places[120].Position, FVector(-3.87, -0.83, 0.0));
			TestPlace(TEXT("Stage left's ladder top"), Places[55 + 65 + 49 + 12].Position, FVector(-22.96, 15.204, 1.0));
			TestPlace(TEXT("The back row's last head"), Places[55 + 65 + 49 + 26 + 28].Position, FVector(16.24, 3.285, -14.53));
			TestPlace(TEXT("The first batten's first head, in the batten's frame"), Places[55 + 65 + 49 + 26 + 29].Position, FVector(-3.815, -0.83, 0.0));
			TestPlace(TEXT("The first base pad"), BasePads()[0], FVector(-38.4, 1.464, 5.0));
		});

		It(TEXT("hangs the rails and flown battens where the plan draws them"), [this]() {
			TestPlace(TEXT("Rail 0"), RailPosition(0), FVector(-30.0, 18.0, -2.85));
			TestPlace(TEXT("Rail 3"), RailPosition(3), FVector(0.0, 18.0, 2.4));
			TestPlace(TEXT("Batten 0"), FlownBattenPosition(0), FVector(-5.0, 16.0, 8.0));
			TestPlace(TEXT("Batten 7"), FlownBattenPosition(7), FVector(10.0, 16.0, 26.0));
			TestPlace(TEXT("Batten 19"), FlownBattenPosition(19), FVector(20.0, 16.0, 62.0));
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
			TestPlace(TEXT("The first nozzle"), Co2Nozzles()[0], FVector(-3.65, 1.47, 5.14));
			TestEqual(TEXT("Jets"), PyroJets().Num(), 10);
			TestPlace(TEXT("The last jet"), PyroJets().Last(), FVector(25.2, 1.63, 5.3));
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
		It(TEXT("places six laser projectors in mirrored pairs"), [this]() {
			const TArray<FVector> Projectors = LaserProjectors();
			TestEqual(TEXT("Projectors"), Projectors.Num(), 6);
			TestPlace(TEXT("The first"), Projectors[0], FVector(-8.4, 4.7, 1.8));
			TestPlace(TEXT("The last"), Projectors[5], FVector(13.9, 19.61, -8.0));
			TestPlace(TEXT("The first's base"), LaserBase(Projectors[0]), FVector(-8.4, 4.345, 1.8));
		});

		It(TEXT("aims both monitor stacks' middle cabinets at the performer's head"), [this]() {
			const TArray<FTransform> Cabinets = MonitorCabinets();
			TestEqual(TEXT("Cabinets"), Cabinets.Num(), 6);
			TestPlace(TEXT("The first cabinet"), Cabinets[0].GetTranslation(), FVector(-1.8337, 3.2284, -3.8073));
			TestPlace(TEXT("The last cabinet"), Cabinets[5].GetTranslation(), FVector(1.9668, 3.8918, -3.8503));

			// Where each middle cabinet's axis crosses the centre line: one point for both, at a standing performer's head height above the booth's platform.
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
			TestPlace(TEXT("The first player"), Players[0].GetTranslation(), FVector(-0.958, 3.459, -2.576));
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
			TestPlace(TEXT("The stage left post's centre"), SoloTrusses()[1].Placement.GetTranslation(), SoloBar().TransformPosition(FVector(-12.48, -4.95, 0.0)));
		});
	});
}

#endif
