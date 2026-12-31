#include "Misc/AutomationTest.h"

#include "Crowd/CrowdLayout.h"
#include "HallLayout.h"
#include "PixelLines.h"
#include "RigLayout.h"
#include "StageAssets.h"
#include "StageHaze.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The building round the stage: what its roof carries the rig from, that nothing of the show stands in its walls, and
 * that its stands and exits keep the ordinance on places of assembly the design sheet follows.
 */
BEGIN_DEFINE_SPEC(FHallLayoutSpec, "Perihelion.HallLayout", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How close a measure must be to the design sheet's, metres: a millimetre.
 */
static constexpr double Millimetre = 0.001;

/**
 * The hall's piece of a name, none where it has none.
 */
static const Perihelion::HallLayout::FPiece* FindPiece(const FString& Name)
{
	return Perihelion::HallLayout::Pieces().FindByPredicate([&Name](const Perihelion::HallLayout::FPiece& Piece) {
		return Piece.Name == Name;
	});
}

/**
 * How many instances of a mesh the hall has.
 */
static int32 Count(const FString& Mesh)
{
	int32 Instances = 0;

	for (const Perihelion::HallLayout::FPiece& Piece : Perihelion::HallLayout::Pieces())
	{
		Instances += Piece.Mesh == Mesh ? Piece.Places.Num() : 0;
	}

	return Instances;
}

/**
 * How many people a stand's rows seat, whole and short rows alike.
 */
static int32 Seats()
{
	return 13 * Count(Perihelion::StageAssets::SeatRowMesh) + 4 * Count(Perihelion::StageAssets::ShortSeatRowMesh);
}

/**
 * Whether a point of the rigging grid lies under one of its beams.
 */
static bool IsUnderBeam(const FVector& Point)
{
	return Perihelion::HallLayout::RiggingBeams().ContainsByPredicate([&Point](const double X) {
		return FMath::IsNearlyEqual(X, Point.X, Millimetre);
	}) && FMath::IsNearlyEqual(Point.Y, 24.0, Millimetre) &&
		   Point.Z > Perihelion::VenueLayout::UpstageEnd && Point.Z < Perihelion::VenueLayout::HallEnd;
}

/**
 * Places on the audience floor 2 m apart, across the hall and toward the audience.
 */
static TArray<FVector2D> FloorPlaces()
{
	TArray<FVector2D> Places;

	for (int32 X = -30; X <= 30; X += 2)
	{
		for (int32 Z = 8; Z <= 72; Z += 2)
		{
			Places.Add(FVector2D(X, Z));
		}
	}

	return Places;
}

/**
 * What each working light throws straight onto a place on the floor, lux, by the engine's spot light: its lumens over
 * the whole cone, full inside the even angle and eased to nothing at the spread, over the distance squared.
 */
static TArray<double> LuxAt(const FVector2D& Place)
{
	using namespace Perihelion::HallLayout;

	const double Edge = FMath::Cos(FMath::DegreesToRadians(HouseLightSpread));
	const double Even = FMath::Cos(FMath::DegreesToRadians(HouseLightEven));
	const double Candelas = (1.0 - HouseLightSpill) * HouseLightLumens / (UE_DOUBLE_TWO_PI * (1.0 - Edge));
	TArray<double> Lux;

	for (const FVector& Light : WorkingLights())
	{
		const double Distance = FVector::Distance(Light, FVector(Place.X, 0.0, Place.Y));
		const double Cosine = Light.Y / Distance;
		Lux.Add(Candelas * FMath::Square(FMath::Clamp((Cosine - Edge) / (Even - Edge), 0.0, 1.0)) * Cosine / FMath::Square(Distance));
	}

	return Lux;
}

END_DEFINE_SPEC(FHallLayoutSpec)

void FHallLayoutSpec::Define()
{
	using namespace Perihelion;
	using namespace Perihelion::HallLayout;

	Describe(TEXT("The roof"), [this]() {
		It(TEXT("spans the hall on 12 trusses 7.4 m deep, every 8 m from z -14 to 74, one over each roof truss of the rig"), [this]() {
			const TConstArrayView<double> Zs = MainTrusses();

			if (TestEqual(TEXT("Main trusses"), Zs.Num(), 12))
			{
				TestEqual(TEXT("First"), Zs[0], -14.0, Millimetre);
				TestEqual(TEXT("Last"), Zs.Last(), 74.0, Millimetre);
			}

			TestEqual(TEXT("Between the chords' axes"), TopChord - BottomChord, 7.4, Millimetre);
			TestTrue(TEXT("Ten to fifteen times as long as deep"), 2.0 * ColumnAxis / (TopChord - BottomChord) >= 10.0 && 2.0 * ColumnAxis / (TopChord - BottomChord) <= 15.0);

			for (const VenueLayout::FTruss& Truss : VenueLayout::Trusses())
			{
				if (FMath::IsNearlyEqual(Truss.Type.Length, VenueLayout::RoofTrussLength, Millimetre))
				{
					TestTrue(FString::Printf(TEXT("A main truss over the roof truss at z %.1f"), Truss.Centre.Z), Zs.Contains(Truss.Centre.Z));
				}
			}
		});

		It(TEXT("leaves 24 m clear under a grid of 15 beams, every 6 m across the hall"), [this]() {
			TestEqual(TEXT("Clear height"), GridUnderside, 24.0, Millimetre);

			if (TestEqual(TEXT("Beams"), RiggingBeams().Num(), 15))
			{
				TestEqual(TEXT("House left's"), RiggingBeams()[0], -42.0, Millimetre);
				TestEqual(TEXT("The next"), RiggingBeams()[1], -36.0, Millimetre);
			}
		});

		It(TEXT("holds every roof truss of the rig on eight slings and every carrier beam on seven rods, each from a beam of the grid"), [this]() {
			const TConstArrayView<double> Carriers = VenueLayout::Carriers();
			TestEqual(TEXT("Slings"), RoofTrussSlings().Num(), 11 * 8);
			TestEqual(TEXT("Rods"), CarrierRods().Num(), Carriers.Num() * 7);

			for (const TConstArrayView<FVector> Points : {RoofTrussSlings(), CarrierRods(), SpineWires(), PixelLines::Wires()})
			{
				for (const FVector& Point : Points)
				{
					TestTrue(FString::Printf(TEXT("%s is under a beam"), *Point.ToCompactString()), IsUnderBeam(Point));
				}
			}

			for (int32 Row = 0; Row < VenueLayout::RoofTrussCount; ++Row)
			{
				const double Z = VenueLayout::FirstRoofTrussZ + VenueLayout::RoofTrussSpacing * Row;
				TestEqual(FString::Printf(TEXT("Slings of the roof truss at z %.1f"), Z),
					RoofTrussSlings()
						.FilterByPredicate([Z](const FVector& Point) {
					return FMath::IsNearlyEqual(Point.Z, Z, Millimetre);
				}).Num(),
					8);
			}
		});

		It(TEXT("hangs the spine LEDs clear of every carrier beam and roof truss their wires pass"), [this]() {
			TestTrue(TEXT("There are wires"), SpineWires().Num() > 0);

			for (const FVector& Wire : SpineWires())
			{
				for (const double Z : VenueLayout::Carriers())
				{
					TestTrue(FString::Printf(TEXT("The wire at z %.2f beside the carrier at %.2f"), Wire.Z, Z), FMath::Abs(Wire.Z - Z) > 0.25);
				}

				TestFalse(FString::Printf(TEXT("The wire at z %.2f in a roof truss"), Wire.Z), VenueLayout::HangsFromRoofTruss(Wire.Z));
			}
		});

		It(TEXT("lays a deck over the whole hall, its vents at least one of 1.5 square metres to every 400 of floor"), [this]() {
			double Area = 0.0;

			for (const TCHAR* const Mesh : {StageAssets::RoofDeckMesh, StageAssets::RoofVentMesh})
			{
				if (const FPiece* const Piece = FindPiece(Mesh); TestNotNull(Mesh, Piece))
				{
					for (const FTransform& Place : Piece->Places)
					{
						Area += PanelWidth * Place.GetScale3D().X * DeckBayDepth;
					}
				}
			}

			TestEqual(TEXT("Square metres of deck"), Area, 99.0 * 99.0, 0.1);
			TestTrue(TEXT("A vent's opening"), VentWidth * VentDepth >= 1.5);
			TestTrue(TEXT("Vents"), Count(StageAssets::RoofVentMesh) >= FMath::CeilToInt32(99.0 * 99.0 / 400.0));
		});
	});

	Describe(TEXT("What the roof carries"), [this]() {
		It(TEXT("passes through the main trusses' open panels: no catwalk and no duct meets a post or a diagonal"), [this]() {
			/**
			 * How far a point across a main truss lies from the nearest of its posts and diagonals, metres.
			 */
			const auto ToSteel = [](const FVector2D& Point) {
				double Nearest = TNumericLimits<double>::Max();

				for (int32 Panel = 0; Panel < PostsPerSide; ++Panel)
				{
					const FVector2D Low(Panel * PanelWidth, BottomChord);
					const FVector2D High((Panel + 1) * PanelWidth, TopChord);

					for (const TPair<FVector2D, FVector2D>& Member : {TPair<FVector2D, FVector2D>(Low, High), TPair<FVector2D, FVector2D>(Low, FVector2D(Low.X, TopChord)), TPair<FVector2D, FVector2D>(FVector2D(High.X, BottomChord), High)})
					{
						Nearest = FMath::Min(Nearest, FVector2D::Distance(Point, FMath::ClosestPointOnSegment2D(Point, Member.Key, Member.Value)) - MemberSize / 2.0);
					}
				}

				return Nearest;
			};

			int32 Along = 0;

			for (const FCatwalk& Way : Catwalks())
			{
				if (Way.Start.X != Way.End.X)
				{
					// One across the hall runs midway between two trusses.
					for (const double Truss : MainTrusses())
					{
						TestTrue(FString::Printf(TEXT("The catwalk at z %.0f beside the truss at %.0f"), Way.Start.Z, Truss), FMath::Abs(Way.Start.Z - Truss) > 2.0);
					}

					continue;
				}

				++Along;

				for (const double Side : {-0.5, 0.5})
				{
					for (const double Up : {0.0, GuardHeight, 2.0})
					{
						const FVector2D Point(FMath::Abs(Way.Start.X) + Side * (CatwalkWidth + 0.1), CatwalkHeight + Up);
						TestTrue(FString::Printf(TEXT("The catwalk at x %.1f, %.1f m over its floor"), Way.Start.X, Up), ToSteel(Point) > 0.0);
					}
				}
			}

			TestEqual(TEXT("Catwalks along the hall"), Along, 4);

			for (const bool bIsBlack : {false, true})
			{
				if (const FPiece* const Ducts = FindPiece(StageAssets::DuctMesh(bIsBlack)); TestNotNull(TEXT("Ducts"), Ducts))
				{
					const FVector Middle = Ducts->Places[0].GetTranslation();
					const double Clear = ToSteel(FVector2D(FMath::Abs(Middle.X), Middle.Y)) - DuctDiameter / 2.0;
					TestTrue(FString::Printf(TEXT("The duct at x %.1f, %.3f m clear"), Middle.X, Clear), Clear > 0.02);
					TestTrue(TEXT("Over the catwalks' rails"), Middle.Y - DuctDiameter / 2.0 > CatwalkHeight + GuardHeight);
				}
			}
		});
	});

	Describe(TEXT("The walls"), [this]() {
		It(TEXT("stand clear of the platform, the hang bars and every truss of the rig"), [this]() {
			const double Room = ColumnAxis - 0.3;
			TestTrue(TEXT("The platform"), VenueLayout::PlatformWidth / 2.0 < Room);
			TestTrue(TEXT("The platform's back"), VenueLayout::PlatformCentreZ - VenueLayout::PlatformDepth / 2.0 > UpstageDrapeZ);

			for (const VenueLayout::FTruss& Truss : VenueLayout::Trusses())
			{
				TestTrue(FString::Printf(TEXT("A truss of %.1f m"), Truss.Type.Length), FMath::Abs(Truss.Centre.X) + (Truss.RollDegrees == 0.0 ? Truss.Type.Length / 2.0 : 0.0) < Room);
			}
		});

		It(TEXT("close the hall on all four sides and hold the haze to them"), [this]() {
			TestEqual(TEXT("Outer walls"), Count(StageAssets::OuterWallMesh), 4);
			TestEqual(TEXT("As long as wide"), VenueLayout::HallLength, 2.0 * OuterWall, Millimetre);
			TestEqual(TEXT("The haze"), StageHaze::BoxSize, FVector(99.0, 32.4, 99.0), Millimetre);
			TestEqual(TEXT("The haze's middle"), StageHaze::BoxCentre, FVector(0.0, 16.2, 28.9), Millimetre);
		});

		It(TEXT("hang the drapes outside the whole stage: past its platform, every head and every truss lower than their tops"), [this]() {
			// The cloth's folds stand 12 cm out of its plane.
			constexpr double Inside = SideDrape - 0.12;
			TestTrue(TEXT("The platform"), VenueLayout::PlatformWidth / 2.0 < Inside);

			for (const FRigFixture& Fixture : RigLayout::Fixtures())
			{
				// A head's pan sweep is 38 cm.
				TestTrue(FString::Printf(TEXT("The head at %s"), *Fixture.PlanPosition.ToCompactString()), FMath::Abs(Fixture.PlanPosition.X) + 0.38 < Inside && Fixture.PlanPosition.Z - 0.38 > UpstageDrapeZ + 0.12);
			}

			for (const VenueLayout::FTruss& Truss : VenueLayout::Trusses())
			{
				const bool bIsRail = Truss.Carrier.Kind == ECarrierKind::Rail;
				const double Across = bIsRail ? RigLayout::Rails()[Truss.Carrier.Index].Position.X : Truss.Centre.X;

				if (bIsRail || (Truss.Carrier.Kind == ECarrierKind::Fixed && Truss.Centre.Y < DrapeTop && Truss.RollDegrees == 0.0))
				{
					TestTrue(FString::Printf(TEXT("The truss of %.0f m at x %.1f"), Truss.Type.Length, Across), FMath::Abs(Across) + Truss.Type.Length / 2.0 < Inside);
				}
			}

			TestEqual(TEXT("Panels of drape"), Count(StageAssets::DrapeMesh(0)) + Count(StageAssets::DrapeMesh(1)) + Count(StageAssets::DrapeMesh(2)), 28 + 2 * 8);
		});
	});

	Describe(TEXT("The stands"), [this]() {
		It(TEXT("rise in rows and steps the ordinance allows"), [this]() {
			for (const FStand& Stand : {Balcony, UpperTier})
			{
				const double Step = Stand.RowRise / Stand.StepsPerRow;
				TestTrue(FString::Printf(TEXT("A step of %.3f m, from 0.10 to 0.19"), Step), Step >= 0.1 && Step <= 0.19);
				TestTrue(FString::Printf(TEXT("A tread of %.3f m, at least 0.26"), RowDepth / Stand.StepsPerRow), RowDepth / Stand.StepsPerRow >= 0.26);
				TestTrue(TEXT("At most 30 rows"), Stand.Rows <= 30);
			}

			TestTrue(TEXT("An aisle of at least 1.2 m"), AisleWidth >= 1.2);
			TestTrue(TEXT("The first row's guard, 0.9 m of fascia"), FasciaHeight / 2.0 + FirstRowDrop >= 0.9 - Millimetre);
			TestTrue(TEXT("A row as deep as 0.8 m"), RowDepth >= 0.8);
		});

		It(TEXT("keep the three fascias where the balconies' strips are: 4, 8 and 12 m up, 32 m off the centre line"), [this]() {
			const FPiece* const Bays = FindPiece(StageAssets::BalconyBayMesh);
			const FPiece* const Tiers = FindPiece(StageAssets::UpperTierBayMesh);

			if (TestNotNull(TEXT("Balconies"), Bays) && TestNotNull(TEXT("Upper tier"), Tiers))
			{
				TestEqual(TEXT("House right's first bay"), Bays->Places[0].GetTranslation(), FVector(32.0, 4.0, 12.1), Millimetre);
				TestEqual(TEXT("Its second balcony"), Bays->Places[1].GetTranslation(), FVector(32.0, 8.0, 12.1), Millimetre);
				TestEqual(TEXT("The upper tier"), Tiers->Places[0].GetTranslation().Y, 12.0, Millimetre);
			}

			TestTrue(TEXT("The upper tier ends inside the outer wall"), StandFront + UpperTier.Back() + 1.7 < OuterWall);
			TestTrue(TEXT("The back stands end inside the outer wall"), BackStandFront + Balcony.Back() < VenueLayout::HallEnd);
		});

		It(TEXT("seat 5,800 to 6,100 people, no one twice in a place"), [this]() {
			TestTrue(FString::Printf(TEXT("%d seats"), Seats()), Seats() >= 5800 && Seats() <= 6100);
			TSet<FVector> Taken;

			for (const TCHAR* const Mesh : {StageAssets::SeatRowMesh, StageAssets::ShortSeatRowMesh})
			{
				if (const FPiece* const Rows = FindPiece(Mesh); TestNotNull(Mesh, Rows))
				{
					for (const FTransform& Row : Rows->Places)
					{
						bool bIsTaken = false;
						Taken.Add(Row.GetTranslation().GridSnap(0.01), &bIsTaken);
						TestFalse(FString::Printf(TEXT("Two rows at %s"), *Row.GetTranslation().ToCompactString()), bIsTaken);
					}
				}
			}
		});
	});

	Describe(TEXT("The exits"), [this]() {
		It(TEXT("let the floor's people out through 1.2 m for every 200 of them"), [this]() {
			double Width = 0.0;

			for (const FExit& Exit : FloorExits())
			{
				Width += Exit.Width;
			}

			TestTrue(FString::Printf(TEXT("%.1f m for %d people"), Width, CrowdLayout::PeopleCount), Width >= 1.2 * CrowdLayout::PeopleCount / 200.0);
		});

		It(TEXT("lie within 30 m of every place on the floor"), [this]() {
			constexpr double Apart = 0.5;
			double Farthest = 0.0;

			for (int32 Row = 0; Row <= FMath::FloorToInt32((CrowdLayout::BackEdge - CrowdLayout::FrontEdge) / Apart); ++Row)
			{
				for (int32 Column = 0; Column <= FMath::FloorToInt32(2.0 * CrowdLayout::HalfWidth / Apart); ++Column)
				{
					const FVector2D Place(Apart * Column - CrowdLayout::HalfWidth, CrowdLayout::FrontEdge + Apart * Row);
					double Nearest = TNumericLimits<double>::Max();

					for (const FExit& Exit : FloorExits())
					{
						Nearest = FMath::Min(Nearest, FVector2D::Distance(Place, FVector2D(Exit.Threshold.X, Exit.Threshold.Z)));
					}

					Farthest = FMath::Max(Farthest, Nearest);
				}
			}

			TestTrue(FString::Printf(TEXT("The farthest, %.1f m"), Farthest), Farthest <= 34.0);
		});

		It(TEXT("have a sign each, over the head of whoever walks out under it"), [this]() {
			TestEqual(TEXT("Signs: 16 exits of the floor, 6 vomitories, 18 doors of the balconies and 2 ways off the stage"), ExitSigns().Num(), 16 + 6 + 18 + 2);

			for (const FExit& Exit : FloorExits())
			{
				const FTransform* const Sign = ExitSigns().FindByPredicate([&Exit](const FTransform& Each) {
					return FVector2D::Distance(FVector2D(Each.GetTranslation().X, Each.GetTranslation().Z), FVector2D(Exit.Threshold.X, Exit.Threshold.Z)) < 0.5;
				});

				if (TestNotNull(*FString::Printf(TEXT("The sign at %s"), *Exit.Threshold.ToCompactString()), Sign))
				{
					TestTrue(TEXT("Over two metres up"), Sign->GetTranslation().Y - VenueLayout::ExitSignTall / 2.0 - Exit.Threshold.Y > 2.0);
				}
			}
		});
	});

	Describe(TEXT("The catwalks"), [this]() {
		It(TEXT("meet edge to edge: no way lies in another's floor, and each way across ends at a way along the hall"), [this]() {
			const TConstArrayView<FCatwalk> Ways = Catwalks();

			/**
			 * What a way covers of the plan, across the hall and toward the audience.
			 */
			const auto FloorOf = [](const FCatwalk& Way) {
				const FVector Half = (Way.Start.X == Way.End.X ? FVector::XAxisVector : FVector::ZAxisVector) * CatwalkWidth / 2.0;
				return FBox(FVector::Min(Way.Start, Way.End) - Half, FVector::Max(Way.Start, Way.End) + Half);
			};

			for (int32 One = 0; One < Ways.Num(); ++One)
			{
				const FBox Floor = FloorOf(Ways[One]);
				int32 Joins = 0;

				for (int32 Other = 0; Other < Ways.Num(); ++Other)
				{
					const FBox Beside = FloorOf(Ways[Other]);
					const bool bOverlap = One != Other && Floor.Min.X < Beside.Max.X && Beside.Min.X < Floor.Max.X && Floor.Min.Z < Beside.Max.Z && Beside.Min.Z < Floor.Max.Z;
					TestFalse(FString::Printf(TEXT("Ways %d and %d in one another"), One, Other), bOverlap);
					Joins += One != Other && Floor.ExpandBy(0.05).Intersect(Beside) ? 1 : 0;
				}

				TestTrue(FString::Printf(TEXT("Way %d joins %d others"), One, Joins), Joins >= 2);
			}
		});
	});

	Describe(TEXT("The control room"), [this]() {
		It(TEXT("hangs over the way behind the last back balcony, 2.1 m clear over whoever walks there"), [this]() {
			const FPiece* const Room = FindPiece(StageAssets::ControlRoomMesh);

			if (TestNotNull(TEXT("The room"), Room))
			{
				const double Way = Balcony.Floor(Balcony.Rows - 1);
				TestTrue(FString::Printf(TEXT("%.2f m over the way"), ControlRoomUnderside - Way), ControlRoomUnderside - Way >= 2.1);
				TestTrue(TEXT("Between the doors under it"), ControlRoomWidth / 2.0 < 12.0 - 1.0);
				TestTrue(TEXT("Under the clear height"), Room->Places[0].TransformPosition(FVector(0.0, ControlRoomTop, 0.0)).Y < GridUnderside);
				TestEqual(TEXT("Its lamps"), ControlRoomLights().Num(), 3);
			}
		});
	});

	Describe(TEXT("The wear"), [this]() {
		It(TEXT("sets every instance of a mesh apart from the ones beside it, the same in every run"), [this]() {
			for (const FString& Mesh : {FString(StageAssets::BalconyBayMesh), FString(StageAssets::SeatRowMesh), FString(StageAssets::ExitDoorMesh)})
			{
				for (int32 Instance = 0; Instance < 7; ++Instance)
				{
					const double Own = Variety(Mesh, Instance);
					TestTrue(FString::Printf(TEXT("%s %d, %.2f, from the next"), *Mesh, Instance, Own), FMath::Abs(Own - Variety(Mesh, Instance + 1)) > 0.05);
					TestTrue(TEXT("From 0 to 1"), Own >= 0.0 && Own < 1.0);
					TestEqual(TEXT("Asked again"), Variety(Mesh, Instance), Own);
				}
			}
		});
	});

	Describe(TEXT("The concourse"), [this]() {
		It(TEXT("shows through some of the balconies' 18 doors, on both sides and both levels, and the others are shut"), [this]() {
			TSet<TPair<bool, bool>> Runs;

			for (const FTransform& Door : OpenDoors())
			{
				Runs.Add({Door.GetTranslation().X > 0.0, Door.GetTranslation().Y > 6.0});
				TestEqual(TEXT("In the wall's face"), FMath::Abs(Door.GetTranslation().X), 37.4, Millimetre);
			}

			TestEqual(TEXT("Sides and levels with an open door"), Runs.Num(), 4);
			TestTrue(FString::Printf(TEXT("%d open"), OpenDoors().Num()), OpenDoors().Num() >= 6 && OpenDoors().Num() <= 9);
			TestEqual(TEXT("Doors, open and shut"), Count(StageAssets::BalconyDoorMesh) + OpenDoors().Num(), 18);
			TestEqual(TEXT("Pieces of concourse"), Count(StageAssets::ConcourseMesh), OpenDoors().Num());
		});

		It(TEXT("is lit as a corridor is, 100 lux at least under its lamp and not twice that"), [this]() {
			// A flat panel throws its lumens over pi straight down.
			const double Lux = ConcourseLightLumens / UE_DOUBLE_PI / FMath::Square(ConcourseLightPlace.Y);
			TestTrue(FString::Printf(TEXT("%.0f lx"), Lux), Lux >= 100.0 && Lux < 200.0);
		});
	});

	Describe(TEXT("The working light"), [this]() {
		It(TEXT("hangs over the rigging grid along the catwalks"), [this]() {
			for (const FVector& Light : WorkingLights())
			{
				TestTrue(TEXT("Is a house light"), HouseLights().Contains(Light));
				TestTrue(TEXT("Over the grid"), Light.Y > GridUnderside + RiggingBeamSize);
				TestTrue(TEXT("Under the deck"), Light.Y < DeckHeight);
			}
		});

		It(TEXT("falls on the audience floor in pools, 50 lux on the mean and four times as much in a tenth of it as in another"), [this]() {
			TArray<double> Levels;
			double Sum = 0.0;

			for (const FVector2D& Place : FloorPlaces())
			{
				double Level = 0.0;

				for (const double Lux : LuxAt(Place))
				{
					Level += Lux;
				}

				Levels.Add(Level);
				Sum += Level;
			}

			Levels.Sort();
			const double Mean = Sum / Levels.Num();
			const double Dark = Levels[Levels.Num() / 10];
			const double Bright = Levels[9 * Levels.Num() / 10];
			TestTrue(FString::Printf(TEXT("%.0f lx on the mean"), Mean), Mean >= 50.0);
			TestTrue(FString::Printf(TEXT("%.0f lx in the pools, %.0f between them"), Bright, Dark), Bright >= 4.0 * Dark);
		});

		It(TEXT("comes from one lamp more than from the others where it is bright, so what stands there throws a shadow"), [this]() {
			TArray<double> Shares;

			for (const FVector2D& Place : FloorPlaces())
			{
				double Level = 0.0;
				double Strongest = 0.0;

				for (const double Lux : LuxAt(Place))
				{
					Level += Lux;
					Strongest = FMath::Max(Strongest, Lux);
				}

				if (Level > 0.0)
				{
					Shares.Add(Strongest / Level);
				}
			}

			Shares.Sort();
			const double Median = Shares[Shares.Num() / 2];
			TestTrue(FString::Printf(TEXT("%.0f %% from the strongest lamp"), 100.0 * Median), Median >= 0.4);
		});
	});
}

#endif
