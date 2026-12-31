#include "Misc/AutomationTest.h"

#include "FixturePersonality.h"
#include "PropsLayout.h"
#include "RigLayout.h"
#include "ShowFrame.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Where the stage's smoke machines stand, and the room they leave everything round them.
 */
BEGIN_DEFINE_SPEC(FSmokeMachinesSpec, "Perihelion.SmokeMachines", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A hand's width, metres.
 */
static constexpr double HandsWidth = 0.1;

/**
 * How high a column stands, metres.
 */
static constexpr double ColumnHeight = 11.0;

/**
 * The box a machine fills as it stands, turned as it is.
 */
static FBox BoxOf(const Perihelion::SmokeMachines::FMachine& Machine)
{
	const FVector Size = Perihelion::PropsLayout::SmokeMachineSize(Machine.Kind);
	const FVector Ahead = Machine.Ahead();
	const FVector Side(Ahead.Z, 0.0, -Ahead.X);
	FBox Box(ForceInit);

	for (const double Across : {-0.5, 0.5})
	{
		for (const double Along : {-0.5, 0.5})
		{
			const FVector Corner = Machine.Foot + Across * Size.X * Side + Along * Size.Z * Ahead;
			Box += Corner;
			Box += Corner + FVector(0.0, Size.Y, 0.0);
		}
	}

	return Box;
}

/**
 * How far a point stands from a box, level.
 */
static double RoomTo(const FBox& Box, const FVector& Point)
{
	const double Across = FMath::Max3(Box.Min.X - Point.X, 0.0, Point.X - Box.Max.X);
	const double Along = FMath::Max3(Box.Min.Z - Point.Z, 0.0, Point.Z - Box.Max.Z);
	return FVector2D(Across, Along).Size();
}

/**
 * Tests that a machine stands where the design has it, to a millimetre.
 */
void TestFoot(const int32 Place, const FVector& Expected)
{
	const TConstArrayView<Perihelion::SmokeMachines::FMachine> Machines = Perihelion::PropsLayout::SmokeMachines();

	if (TestTrue(FString::Printf(TEXT("There is a machine %d"), Place), Machines.IsValidIndex(Place)))
	{
		TestTrue(FString::Printf(TEXT("Machine %d at %s, designed at %s"), Place, *Machines[Place].Foot.ToString(), *Expected.ToString()), Machines[Place].Foot.Equals(Expected, 0.001));
	}
}

END_DEFINE_SPEC(FSmokeMachinesSpec)

void FSmokeMachinesSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("stand twelve on the stage: six that throw a column at its lip, four with a fan before the risers and one in each wing"), [this]() {
		const TConstArrayView<SmokeMachines::FMachine> Machines = PropsLayout::SmokeMachines();
		TestEqual(TEXT("Smoke machines"), Machines.Num(), 12);
		TestEqual(TEXT("The channels they answer to"), Machines.Num(), SmokeMachineCount);
		TestFoot(0, FVector(-7.8, 1.47, 5.14));
		TestFoot(2, FVector(-29.4, 1.47, 5.14));
		TestFoot(5, FVector(29.4, 1.47, 5.14));
		TestFoot(6, FVector(-9.5, 1.47, -7.9));
		TestFoot(7, FVector(-25.4, 1.47, -7.4));
		TestFoot(9, FVector(25.4, 1.47, -7.4));
		TestFoot(10, FVector(-34.0, 1.47, -4.0));
		TestFoot(11, FVector(34.0, 1.47, -4.0));

		for (int32 Place = 0; Place < Machines.Num(); ++Place)
		{
			SmokeMachines::EKind Expected = SmokeMachines::EKind::FogMachine;

			if (Place < SmokeColumnCount)
			{
				Expected = SmokeMachines::EKind::VerticalFogger;
			}
			else if (Place < 10)
			{
				Expected = SmokeMachines::EKind::FanGenerator;
			}

			TestTrue(FString::Printf(TEXT("Machine %d's class"), Place), Machines[Place].Kind == Expected);
		}
	});

	It(TEXT("are as large as the touring machines of their classes"), [this]() {
		TestTrue(TEXT("The vertical fogger, m"), PropsLayout::SmokeMachineSize(SmokeMachines::EKind::VerticalFogger).Equals(FVector(0.38, 0.3, 0.36), 0.05));
		TestTrue(TEXT("The generator in its case, m"), PropsLayout::SmokeMachineSize(SmokeMachines::EKind::FanGenerator).Equals(FVector(0.47, 0.87, 0.94), 0.05));
		TestTrue(TEXT("The fog machine, m"), PropsLayout::SmokeMachineSize(SmokeMachines::EKind::FogMachine).Equals(FVector(0.39, 0.39, 0.6), 0.05));
	});

	It(TEXT("stand on the deck, clear of the risers, the booth, its stairs and the screens"), [this]() {
		for (const SmokeMachines::FMachine& Machine : PropsLayout::SmokeMachines())
		{
			const FBox Box = BoxOf(Machine);
			const FString Name = FString::Printf(TEXT("The machine at x %.1f, z %.1f"), Machine.Foot.X, Machine.Foot.Z);
			TestEqual(Name + TEXT(" on the deck"), Box.Min.Y, VenueLayout::DeckTop, 0.001);
			TestTrue(Name + TEXT(" within the platform"), FMath::Abs(Box.Min.X) < VenueLayout::PlatformWidth / 2.0 && FMath::Abs(Box.Max.X) < VenueLayout::PlatformWidth / 2.0 && Box.Max.Z < VenueLayout::ApronEdge);

			for (const PropsLayout::FRiserTier& Tier : PropsLayout::RiserTiers())
			{
				const FBox Riser = FBox::BuildAABB(FVector(0.0, VenueLayout::DeckTop, Tier.Z), FVector(Tier.Width, 4.0 * Tier.Height, 2.49) / 2.0);
				TestFalse(Name + TEXT(" in a riser"), Box.ExpandBy(HandsWidth).Intersect(Riser));
			}

			TestFalse(Name + TEXT(" in the booth"), Box.ExpandBy(0.5).Intersect(PropsLayout::BoothBox()));
			TestTrue(Name + TEXT(" clear of the stairs"), RoomTo(Box, PropsLayout::Stair(Machine.Foot.X < 0.0 ? -1 : 1)) > 1.5);

			for (const VenueLayout::FPanel& Wing : VenueLayout::Wings())
			{
				const bool bIsBeside = Box.Max.X < Wing.Centre.X - Wing.Width / 2.0 || Box.Min.X > Wing.Centre.X + Wing.Width / 2.0;
				TestTrue(Name + TEXT(" before the wings"), bIsBeside || Box.Min.Z > Wing.Centre.Z + 1.0);
			}
		}
	});

	It(TEXT("let every head turn all the way round, and every column rise clear of the heads beside it"), [this]() {
		const double Sweep = Personalities::Profile.PanSweepRadius();

		for (const SmokeMachines::FMachine& Machine : PropsLayout::SmokeMachines())
		{
			const FBox Box = BoxOf(Machine);
			const bool bIsColumn = Machine.Kind == SmokeMachines::EKind::VerticalFogger;

			for (const FRigFixture& Fixture : RigLayout::Fixtures())
			{
				const double Up = Fixture.PlanPosition.Y - Machine.Foot.Y;

				if (Fixture.Carrier.Kind != ECarrierKind::Fixed || Up > ColumnHeight)
				{
					continue;
				}

				if (Up < Box.GetSize().Y + Sweep)
				{
					TestTrue(FString::Printf(TEXT("The machine at x %.1f stands clear of the head at x %.2f"), Machine.Foot.X, Fixture.PlanPosition.X), RoomTo(Box, Fixture.PlanPosition) > Sweep);
				}

				if (bIsColumn)
				{
					// The column is a fifth as wide each way as it is tall, and a head it passes keeps its sweep.
					const double Room = FVector2D(Fixture.PlanPosition.X - Machine.Foot.X, Fixture.PlanPosition.Z - Machine.Foot.Z).Size();
					TestTrue(FString::Printf(TEXT("The column at x %.1f rises clear of the head at x %.2f"), Machine.Foot.X, Fixture.PlanPosition.X), Room > Sweep + HandsWidth);
				}
			}
		}
	});

	It(TEXT("stand clear of every CO2 jet, flame unit and laser projector, and blow into nothing solid over their first metres"), [this]() {
		for (const SmokeMachines::FMachine& Machine : PropsLayout::SmokeMachines())
		{
			const FBox Box = BoxOf(Machine);

			for (const FVector& Nozzle : PropsLayout::Co2Nozzles())
			{
				TestTrue(FString::Printf(TEXT("The machine at x %.1f stands %.2f m from the jet at x %.1f"), Machine.Foot.X, RoomTo(Box, Nozzle), Nozzle.X), RoomTo(Box, Nozzle) > 0.8);
			}

			for (const FVector& Unit : PropsLayout::PyroJets())
			{
				TestTrue(FString::Printf(TEXT("The machine at x %.1f stands %.2f m from the flame at x %.1f"), Machine.Foot.X, RoomTo(Box, Unit), Unit.X), RoomTo(Box, Unit) > 1.4);
			}

			for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
			{
				const FVector Outlet = Machine.Outlet();
				const FVector Blown = Outlet + 6.0 * Machine.Ahead() * (Machine.Kind == SmokeMachines::EKind::VerticalFogger ? 0.0 : 1.0) + FVector(0.0, Machine.Kind == SmokeMachines::EKind::VerticalFogger ? 6.0 : 1.3, 0.0);
				TestTrue(FString::Printf(TEXT("The machine at x %.1f blows clear of the projector at %s"), Machine.Foot.X, *Projector.Housing.ToString()), FMath::PointDistToSegment(Projector.Housing, Outlet, Blown) > 1.0);
			}
		}
	});
}

#endif
