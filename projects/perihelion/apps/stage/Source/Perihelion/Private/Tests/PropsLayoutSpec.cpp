#include "Misc/AutomationTest.h"

#include "LaserBeams.h"
#include "PropsLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Where the stage's props stand and which way they face: the fixtures'
 * mounts, the front of the stage, the booth and the laser projectors.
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

/**
 * Hands each of the four handrails of the booth's stairs on, with a name to report it by.
 */
static void ForEachHandrail(const TFunctionRef<void(const FString& Name, const Perihelion::PropsLayout::FStairHandrail& Handrail)>& Visit)
{
	for (const int32 Side : {-1, 1})
	{
		for (const bool bIsInner : {true, false})
		{
			Visit(FString::Printf(TEXT("House %s's %s handrail"), Side < 0 ? TEXT("left") : TEXT("right"), bIsInner ? TEXT("inner") : TEXT("outer")), Perihelion::PropsLayout::StairHandrail(Side, bIsInner));
		}
	}
}

/**
 * How far a point lies from the straight runs between a tube's corners, metres.
 */
static double DistanceToRuns(const TConstArrayView<FVector> Corners, const FVector& Point)
{
	double Least = UE_DOUBLE_BIG_NUMBER;

	for (int32 Corner = 1; Corner < Corners.Num(); ++Corner)
	{
		Least = FMath::Min(Least, FMath::PointDistToSegment(Point, Corners[Corner - 1], Corners[Corner]));
	}

	return Least;
}

/**
 * How high a tube's axis lies at a depth along the stair, metres; 0 where no slanting or level run of it does.
 */
static double HeightAt(const TConstArrayView<FVector> Corners, const double Z)
{
	for (int32 Corner = 1; Corner < Corners.Num(); ++Corner)
	{
		const FVector From = Corners[Corner - 1];
		const FVector To = Corners[Corner];

		if (From.Z - To.Z > Millimetre && Z <= From.Z && Z >= To.Z)
		{
			return FMath::Lerp(From.Y, To.Y, (From.Z - Z) / (From.Z - To.Z));
		}
	}

	return 0.0;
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
				EFixtureMount Expected = EFixtureMount::Clamp;

				if (Fixture.Group == EFixtureGroup::Apron || Fixture.Group == EFixtureGroup::BackRow)
				{
					Expected = EFixtureMount::Pad;
				}
				else if (Fixture.Group == EFixtureGroup::Ladders || Fixture.Group == EFixtureGroup::GapColumns)
				{
					Expected = EFixtureMount::Shelf;
				}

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
			TestEqual(TEXT("Outlets"), Co2Outlets().Num(), 6);
			TestPlace(TEXT("The first outlet, 341 mm over its nozzle's foot"), Co2Outlets()[0], FVector(-4.2, 1.811, 5.14));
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

	Describe(TEXT("The booth's stairs"), [this]() {
		It(TEXT("climb from the deck to the landing in six treads"), [this]() {
			const TArray<FVector> Treads = StairTreads();
			TestEqual(TEXT("Treads"), Treads.Num(), 6);
			TestPlace(TEXT("The lowest tread"), Treads[0], FVector(0.0, 1.626, 3.12));
			TestPlace(TEXT("The highest tread"), Treads.Last(), FVector(0.0, 2.404, 1.51));
		});

		It(TEXT("rise and go evenly, the step from the deck and the step onto the landing included"), [this]() {
			TArray<FVector> Levels = {FVector(0.0, 1.47, 3.442)};
			Levels.Append(StairTreads());
			Levels.Add(FVector(0.0, 2.5595, 1.188));

			for (int32 Step = 1; Step < Levels.Num(); ++Step)
			{
				TestEqual(FString::Printf(TEXT("The rise of step %d"), Step), Levels[Step].Y - Levels[Step - 1].Y, 0.1556, Millimetre);
				TestEqual(FString::Printf(TEXT("The going of step %d"), Step), Levels[Step - 1].Z - Levels[Step].Z, 0.322, Millimetre);
			}
		});

		It(TEXT("stand each handrail on the lowest tread and on the landing, so neither end hangs in the air"), [this]() {
			ForEachHandrail([this](const FString& Name, const FStairHandrail& Handrail) {
				const FVector First = Handrail.Rail[0];
				const FVector Last = Handrail.Rail.Last();
				TestEqual(Name + TEXT(": the first foot's height, the lowest tread's top"), First.Y, 1.626, Millimetre);
				TestEqual(Name + TEXT(": the first foot's depth, the middle of that tread"), First.Z, 3.12, Millimetre);
				TestEqual(Name + TEXT(": the last foot's height, the landing"), Last.Y, 2.5595, Millimetre);
				TestTrue(FString::Printf(TEXT("%s: the last foot, at z %.3f, is on the landing"), *Name, Last.Z), Last.Z > -2.115 && Last.Z < 1.355);
				TestTrue(FString::Printf(TEXT("%s: the first foot, at x %.3f, is on the tread's width"), *Name, First.X), FMath::Abs(First.X) + StairRailRadius < 0.925);
			});
		});

		It(TEXT("close every edge of the landing but the way down the flight and the way onto the booth's riser"), [this]() {
			for (const int32 Side : {-1, 1})
			{
				const TArray<FVector> Inner = StairHandrail(Side, true).Rail;
				const TArray<FVector> Outer = StairHandrail(Side, false).Rail;
				const double RailHeight = Outer[2].Y;
				// The landing's outline from the flight round its back to the
				// riser's side, and beside the booth's block to the riser's front.
				const TArray<TArray<FVector2D>> Edges = {
					{FVector2D(0.93, 1.355), FVector2D(0.93, -2.115), FVector2D(-0.895, -2.115), FVector2D(-0.895, -2.225), FVector2D(-1.13, -2.225)},
					{FVector2D(-0.93, 1.355), FVector2D(-0.93, -0.025)},
				};

				for (const TArray<FVector2D>& Edge : Edges)
				{
					double Open = 0.0;
					double LongestOpen = 0.0;

					for (int32 Corner = 1; Corner < Edge.Num(); ++Corner)
					{
						const double Length = FVector2D::Distance(Edge[Corner - 1], Edge[Corner]);
						const int32 Steps = FMath::CeilToInt32(Length / 0.01);

						for (int32 Step = 0; Step < Steps; ++Step)
						{
							const FVector2D Point = FMath::Lerp(Edge[Corner - 1], Edge[Corner], static_cast<double>(Step) / Steps);
							const FVector Over(Side * Point.X, RailHeight, Point.Y);
							Open = FMath::Min(DistanceToRuns(Inner, Over), DistanceToRuns(Outer, Over)) < 0.2 ? 0.0 : Open + Length / Steps;
							LongestOpen = FMath::Max(LongestOpen, Open);
						}
					}

					TestTrue(FString::Printf(TEXT("The landing of side %d, from x %.2f on: %.2f m of its edge lie open"), Side, Edge[0].X, LongestOpen), LongestOpen < 0.2);
				}
			}
		});

		It(TEXT("end every post on its handrail's axis, on a straight run of it"), [this]() {
			ForEachHandrail([this](const FString& Name, const FStairHandrail& Handrail) {
				TestTrue(Name + TEXT(" has posts"), !Handrail.Posts.IsEmpty());

				for (const FStairPost& Post : Handrail.Posts)
				{
					const FString At = FString::Printf(TEXT("%s: the post at z %.3f"), *Name, Post.Top.Z);
					TestTrue(At + TEXT(" stands upright"), FVector2D(Post.Top.X - Post.Foot.X, Post.Top.Z - Post.Foot.Z).Size() < Millimetre);
					TestTrue(FString::Printf(TEXT("%s ends %.1f mm off the axis"), *At, 1000.0 * DistanceToRuns(Handrail.Rail, Post.Top)), DistanceToRuns(Handrail.Rail, Post.Top) < Millimetre);

					for (int32 Corner = 1; Corner + 1 < Handrail.Rail.Num(); ++Corner)
					{
						TestTrue(At + TEXT(" is clear of a bend"), FVector::Distance(Handrail.Rail[Corner], Post.Top) > StairRailBend);
					}
				}
			});
		});

		It(TEXT("stand two neighbouring supports of a handrail 1.2 m apart at most"), [this]() {
			ForEachHandrail([this](const FString& Name, const FStairHandrail& Handrail) {
				TArray<FVector> Feet = {Handrail.Rail[0]};

				for (const FStairPost& Post : Handrail.Posts)
				{
					Feet.Add(Post.Foot);
				}

				Feet.Add(Handrail.Rail.Last());

				for (int32 Foot = 1; Foot < Feet.Num(); ++Foot)
				{
					const double Apart = FVector::Distance(Feet[Foot - 1], Feet[Foot]);
					TestTrue(FString::Printf(TEXT("%s: %.2f m between the feet at z %.2f and %.2f"), *Name, Apart, Feet[Foot - 1].Z, Feet[Foot].Z), Apart > 0.3 && Apart <= 1.2);
				}
			});
		});

		It(TEXT("hold each handrail's top a metre over every tread's front edge and over the landing"), [this]() {
			ForEachHandrail([this](const FString& Name, const FStairHandrail& Handrail) {
				const TArray<FVector> Treads = StairTreads();

				for (int32 Tread = 1; Tread < Treads.Num(); ++Tread)
				{
					// A slanting tube's top lies its radius over its axis, measured square to it.
					const double Front = Treads[Tread].Z + 0.168;
					TestEqual(FString::Printf(TEXT("%s: over the front edge of tread %d"), *Name, Tread + 1), HeightAt(Handrail.Rail, Front) + StairRailRadius - Treads[Tread].Y, 1.0, 0.005);
				}

				TestEqual(Name + TEXT(": over the landing's front edge"), HeightAt(Handrail.Rail, 1.355) + StairRailRadius - 2.5595, 1.0, 0.005);
			});
		});

		It(TEXT("run a knee rail from leg to leg, with no gap over half a metre above or below it"), [this]() {
			ForEachHandrail([this](const FString& Name, const FStairHandrail& Handrail) {
				if (!TestTrue(Name + TEXT(" has a knee rail"), Handrail.KneeRail.Num() > 1))
				{
					return;
				}

				TestTrue(Name + TEXT(": it starts at the first leg"), DistanceToRuns(MakeConstArrayView(Handrail.Rail).Left(2), Handrail.KneeRail[0]) < Millimetre);
				TestTrue(Name + TEXT(": it ends at the last leg"), DistanceToRuns(MakeConstArrayView(Handrail.Rail).Right(2), Handrail.KneeRail.Last()) < Millimetre);

				const double KneeOverLanding = HeightAt(Handrail.KneeRail, 1.355);
				TestTrue(Name + TEXT(": the gap under the rail"), HeightAt(Handrail.Rail, 1.355) - StairRailRadius - (KneeOverLanding + StairKneeRailRadius) <= 0.5);
				TestTrue(Name + TEXT(": the gap over the landing"), KneeOverLanding - StairKneeRailRadius - 2.5595 <= 0.5);
			});
		});

		It(TEXT("leave the way from the landing onto the booth's riser open"), [this]() {
			for (const int32 Side : {-1, 1})
			{
				const double End = Stair(Side).Z + StairHandrail(Side, true).Rail.Last().Z;
				TestTrue(FString::Printf(TEXT("The inner rail of the stair of side %d ends at z %.3f, before the riser's front"), Side, End), End - StairRailRadius > BoothBox().Max.Z);

				for (const FVector& Corner : StairHandrail(Side, false).Rail)
				{
					const double Across = FMath::Abs(Stair(Side).X + Corner.X);
					TestTrue(FString::Printf(TEXT("The outer rail of the stair of side %d, at x %.3f, stands clear of the riser's side"), Side, Across), Across - StairRailRadius > BoothBox().Max.X);
				}
			}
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

		// Aimed at where his feet stand, they sounded past the back of a head that leans over the decks.
		It(TEXT("aims both monitor stacks' middle cabinets between the performer's ears, one the other's mirror image"), [this]() {
			const TArray<FTransform> Cabinets = MonitorCabinets();
			TestEqual(TEXT("Cabinets"), Cabinets.Num(), 6);

			for (const int32 Middle : {1, 4})
			{
				const FVector Grille = Cabinets[Middle].TransformVectorNoScale(FVector(0.0, 0.0, -1.0));
				const FVector ToEars = PerformerHead() - Cabinets[Middle].GetTranslation();
				const double Miss = (ToEars - Grille * FVector::DotProduct(ToEars, Grille)).Size();
				TestTrue(FString::Printf(TEXT("The stack at %.2f m across faces him"), Cabinets[Middle].GetTranslation().X), FVector::DotProduct(ToEars, Grille) > 1.0);
				TestTrue(FString::Printf(TEXT("Its middle axis passes his ears by %.3f m, under 0.01"), Miss), Miss < 0.01);
			}

			for (int32 Cabinet = 0; Cabinet < 3; ++Cabinet)
			{
				const FVector Mirrored(-1.0, 1.0, 1.0);
				TestPlace(TEXT("The other stack's cabinet, mirrored"), Cabinets[Cabinet + 3].GetTranslation(), Mirrored * Cabinets[Cabinet].GetTranslation());
				TestPlace(TEXT("Its axis"), Cabinets[Cabinet + 3].TransformVectorNoScale(FVector::ZAxisVector), Mirrored * Cabinets[Cabinet].TransformVectorNoScale(FVector::ZAxisVector));
			}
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
}

#endif
