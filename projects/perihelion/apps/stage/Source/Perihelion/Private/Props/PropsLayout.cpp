#include "PropsLayout.h"

#include "EffectDevices.h"
#include "StageSpace.h"

namespace Perihelion::PropsLayout
{
	using StageSpace::PlanTurn;
	using VenueLayout::BoothDeskTop;
	using VenueLayout::BoothRiserTop;
	using VenueLayout::DeckTop;

	namespace
	{
		/**
		 * A gap column's mast: the slim tower section, which hides behind the heads' sweep.
		 */
		constexpr VenueLayout::ETrussSection ColumnMastSection = VenueLayout::ETrussSection::Tower;

		/**
		 * How far behind its mast's centre line a head's shelf reaches, metres.
		 */
		constexpr double ShelfBehindMast = 0.022;

		/**
		 * How far in front of the head's pivot the shelf reaches, metres.
		 */
		constexpr double ShelfAheadOfHead = 0.3;

		/**
		 * How high over its rack's pivot the middle of a monitor cabinet lies, counted from the lowest, metres.
		 */
		constexpr double CabinetHeight(const int32 Cabinet)
		{
			return 0.167 + 0.339 * Cabinet;
		}
	}

	EFixtureMount MountOf(const FRigFixture& Fixture)
	{
		if (Fixture.Mounting == EMounting::Upright)
		{
			return EFixtureMount::Pad;
		}

		return Fixture.Group == EFixtureGroup::Ladders || Fixture.Group == EFixtureGroup::GapColumns ? EFixtureMount::Shelf : EFixtureMount::Clamp;
	}

	TArray<int32> ApronSlots()
	{
		TArray<int32> Slots;

		for (const FRigFixture& Fixture : RigLayout::Fixtures())
		{
			if (Fixture.Group == EFixtureGroup::Apron)
			{
				Slots.Add(FMath::RoundToInt32(Fixture.Cell));
			}
		}

		return Slots;
	}

	TArray<FVector> BasePads()
	{
		TArray<FVector> Pads;

		for (const FRigFixture& Fixture : RigLayout::Fixtures())
		{
			if (MountOf(Fixture) == EFixtureMount::Pad)
			{
				Pads.Add(Fixture.PlanPosition - FVector(0.0, PadDrop, 0.0));
			}
		}

		return Pads;
	}

	double ColumnMastSetBack()
	{
		return Personalities::Profile.PanSweepRadius() + VenueLayout::TrussSection(ColumnMastSection).Depth / 2.0;
	}

	TArray<FHeadShelf> HeadShelves()
	{
		TArray<FHeadShelf> Shelves;

		for (const FRigFixture& Fixture : RigLayout::Fixtures())
		{
			if (MountOf(Fixture) != EFixtureMount::Shelf)
			{
				continue;
			}

			const bool bIsLadder = Fixture.Group == EFixtureGroup::Ladders;
			const double MastZ = Fixture.PlanPosition.Z - (bIsLadder ? LadderMastSetBack : ColumnMastSetBack());
			const double MastHalfDepth = VenueLayout::TrussSection(bIsLadder ? VenueLayout::ETrussSection::Standard : ColumnMastSection).Depth / 2.0;
			const double Back = MastZ - ShelfBehindMast;
			const double Front = Fixture.PlanPosition.Z + ShelfAheadOfHead;

			Shelves.Add({.Centre = FVector(Fixture.PlanPosition.X, Fixture.PlanPosition.Y + Backdrop::ShelfRise, (Back + Front) / 2.0), .Depth = Front - Back, .MastFace = MastZ + MastHalfDepth});
		}

		return Shelves;
	}

	TArray<FVector> PitUnits()
	{
		TArray<FVector> Units;

		for (int32 Unit = 0; Unit < 40; ++Unit)
		{
			Units.Add(FVector(2.0 * Unit - 39.0, 0.0, 5.08));
		}

		return Units;
	}

	TArray<FVector> Barricades()
	{
		TArray<FVector> Sections;

		for (int32 Section = 0; Section < 54; ++Section)
		{
			Sections.Add(FVector(1.18 * (Section - 26.5), 0.0, 6.51));
		}

		return Sections;
	}

	TArray<FVector> Co2Nozzles()
	{
		TArray<FVector> Nozzles;

		for (const double Side : {-1.0, 1.0})
		{
			for (const double Slot : Co2NozzleSlots)
			{
				Nozzles.Add(FVector(Side * Slot * ApronPitch, DeckTop, 5.14));
			}
		}

		return Nozzles;
	}

	TArray<FVector> Co2Outlets()
	{
		TArray<FVector> Outlets = Co2Nozzles();

		for (FVector& Outlet : Outlets)
		{
			Outlet.Y += EffectDevices::Co2Jet.OutletHeightMetres;
		}

		return Outlets;
	}

	TArray<FVector> PyroJets()
	{
		TArray<FVector> Jets;

		for (const double Side : {-1.0, 1.0})
		{
			for (const double X : RigLayout::FlameUnitOffsets)
			{
				Jets.Add(FVector(Side * X, DeckTop + PyroJetHeight / 2.0, 5.3));
			}
		}

		return Jets;
	}

	FVector SmokeMachineSize(const SmokeMachines::EKind Kind)
	{
		switch (Kind)
		{
			case SmokeMachines::EKind::FanGenerator:
				return FVector(0.47, 0.87, 0.94);
			case SmokeMachines::EKind::FogMachine:
				return FVector(0.39, 0.4, 0.6);
			case SmokeMachines::EKind::VerticalFogger:
				break;
		}

		return FVector(0.38, 0.31, 0.35);
	}

	TConstArrayView<SmokeMachines::FMachine> SmokeMachines()
	{
		static const TArray<SmokeMachines::FMachine> Machines = [] {
			TArray<SmokeMachines::FMachine> Placed;

			for (const double Side : {-1.0, 1.0})
			{
				for (const double Slot : SmokeColumnSlots)
				{
					Placed.Add({.Kind = SmokeMachines::EKind::VerticalFogger, .Foot = FVector(Side * Slot * ApronPitch, DeckTop, 5.14)});
				}
			}

			// The generators blow downstage past what stands in the middle: the inner pair, before the lowest riser,
			// a little outward past the booth and the low lasers, the outer pair straight past the risers' ends.
			for (const double Side : {-1.0, 1.0})
			{
				Placed.Add({.Kind = SmokeMachines::EKind::FanGenerator, .Foot = FVector(Side * 9.5, DeckTop, -7.9), .YawDegrees = Side * 10.0});
				Placed.Add({.Kind = SmokeMachines::EKind::FanGenerator, .Foot = FVector(Side * 25.4, DeckTop, -7.4)});
			}

			for (const double Side : {-1.0, 1.0})
			{
				Placed.Add({.Kind = SmokeMachines::EKind::FogMachine, .Foot = FVector(Side * 34.0, DeckTop, -4.0), .YawDegrees = Side * -90.0});
			}

			return Placed;
		}();

		return Machines;
	}

	TArray<FTransform> LaserProjectors()
	{
		TArray<FTransform> Projectors;

		for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
		{
			const FQuat Over = PlanTurn(FVector::ZAxisVector, Projector.Mounting == EMounting::Hung ? 180.0 : 0.0);
			Projectors.Add(FTransform(Projector.Mount * Over, Projector.Housing));
		}

		return Projectors;
	}

	FVector LaserBase(const FLaserProjector& Projector)
	{
		return Projector.Housing + FVector(0.0, Projector.Mounting == EMounting::Hung ? 0.38 : -0.38, 0.0);
	}

	TArray<FRiserTier> RiserTiers()
	{
		TArray<FRiserTier> Tiers;

		for (int32 Tier = 0; Tier < 3; ++Tier)
		{
			Tiers.Add({.Z = -9.85 - 2.49 * Tier, .Width = 46.0 - 5.0 * Tier, .Height = 0.42 * (Tier + 1)});
		}

		return Tiers;
	}

	FVector Stair(const int32 Side)
	{
		return FVector(5.63 * Side, 0.0, -3.0);
	}

	TArray<FVector> StairTreads()
	{
		constexpr int32 Count = 6;
		// The landing is the last step up, so the flight has one rise more than it has treads.
		constexpr double Rise = (BoothRiserTop - DeckTop) / (Count + 1);
		TArray<FVector> Treads;

		for (int32 Tread = 0; Tread < Count; ++Tread)
		{
			Treads.Add(FVector(0.0, DeckTop + Rise * (Tread + 1), 3.12 - 0.322 * Tread));
		}

		return Treads;
	}

	FStairHandrail StairHandrail(const int32 Side, const bool bIsInner)
	{
		constexpr double AxisHeight = StairRailHeight - StairRailRadius;
		// The post up the flight stands on the fourth tread, the first one on the landing 15 cm behind its edge.
		constexpr int32 PostTread = 3;
		constexpr double FirstOnLanding = 1.2;
		const TArray<FVector> Treads = StairTreads();
		const double X = 0.87 * (bIsInner ? -Side : Side);
		const double Slope = (Treads[1].Y - Treads[0].Y) / (Treads[0].Z - Treads[1].Z);
		const double FirstZ = Treads[0].Z;
		const double FrontZ = FirstZ + 0.5 * StairTreadDepth;
		// Beside the booth's block, short of the way onto its riser; or along the landing's back edge.
		const double LastZ = bIsInner ? 0.05 : -2.055;

		/**
		 * How high a line through the treads' front edges, raised by a height, lies at a depth.
		 */
		const auto Along = [&Treads, Slope, FrontZ](const double Height, const double Z) {
			return Treads[0].Y + Height + Slope * (FrontZ - Z);
		};

		// Where that line has climbed to the same height over the landing.
		const double TurnZ = FrontZ - (BoothRiserTop - Treads[0].Y) / Slope;
		const double KneeHeight = 0.5 * AxisHeight;
		// The rails' corners over the landing, and the feet that hold them there up
		// to the last leg's: the posts share the way from one to the next out evenly.
		TArray<FVector> Corners = {FVector(X, BoothRiserTop, TurnZ), FVector(X, BoothRiserTop, LastZ)};
		TArray<FVector> Feet = {FVector(X, BoothRiserTop, FirstOnLanding)};

		if (!bIsInner)
		{
			// Round the corner to a leg on the riser's side, 6 cm short of it. A
			// post cannot stand in the corner's bend, so one stands before it.
			constexpr double BeforeCorner = 0.25;
			const double GuardX = Side * (BoothBox().Max.X + 0.06) - Stair(Side).X;
			Corners.Add(FVector(GuardX, BoothRiserTop, LastZ));
			Feet.Append({FVector(X, BoothRiserTop, LastZ + BeforeCorner), FVector(0.5 * (X + GuardX), BoothRiserTop, LastZ)});
		}

		Feet.Add(Corners.Last());
		FStairHandrail Handrail;
		Handrail.Rail = {FVector(X, Treads[0].Y, FirstZ), FVector(X, Along(AxisHeight, FirstZ), FirstZ)};
		Handrail.KneeRail = {FVector(X, Along(KneeHeight, FirstZ), FirstZ)};

		for (const FVector& Corner : Corners)
		{
			Handrail.Rail.Add(Corner + AxisHeight * FVector::YAxisVector);
			Handrail.KneeRail.Add(Corner + KneeHeight * FVector::YAxisVector);
		}

		Handrail.Rail.Add(Corners.Last());
		Handrail.Posts.Add({.Foot = FVector(X, Treads[PostTread].Y, Treads[PostTread].Z), .Top = FVector(X, Along(AxisHeight, Treads[PostTread].Z), Treads[PostTread].Z)});

		for (int32 Foot = 1; Foot < Feet.Num(); ++Foot)
		{
			const int32 Bays = FMath::CeilToInt32(FVector::Distance(Feet[Foot - 1], Feet[Foot]) / StairPostSpacing);

			for (int32 Bay = 0; Bay < Bays; ++Bay)
			{
				const FVector Place = FMath::Lerp(Feet[Foot - 1], Feet[Foot], static_cast<double>(Bay) / Bays);
				Handrail.Posts.Add({.Foot = Place, .Top = Place + AxisHeight * FVector::YAxisVector});
			}
		}

		return Handrail;
	}

	TArray<FTransform> BoothPlayers()
	{
		TArray<FTransform> Players;

		for (const double X : {-0.958, -0.476, 0.476, 0.958})
		{
			Players.Add(FTransform(FQuat::Identity, FVector(X, BoothDeskTop + 0.059, -2.576), FVector(0.835, 1.0, 0.94)));
		}

		return Players;
	}

	bool IsOuterPlayer(const int32 Player)
	{
		return Player == 0 || Player == 3;
	}

	FVector Console()
	{
		return FVector(0.0, BoothDeskTop + 0.07, -2.57);
	}

	FVector PerformerHead()
	{
		return FVector(0.0, BoothRiserTop + 1.623, -3.093);
	}

	FMonitorStack MonitorStack(const int32 Side)
	{
		FMonitorStack Stack{.Position = FVector(1.78 * Side, BoothRiserTop, -3.79), .RackPosition = FVector(0.0, 0.618, 0.022)};
		const FVector ToEars = PerformerHead() - Stack.Position;
		Stack.Yaw = FMath::RadiansToDegrees(FMath::Atan2(-ToEars.X, -ToEars.Z));

		// Seen from the side, the middle cabinet's axis lies its height off the pivot whatever the tilt, so the ears
		// are on it where the way to them, turned by the tilt, is that high.
		const double Ahead = FVector2D(ToEars.X, ToEars.Z).Size() + Stack.RackPosition.Z;
		const double Above = ToEars.Y - Stack.RackPosition.Y;
		Stack.RackTilt = FMath::RadiansToDegrees(FMath::Acos(CabinetHeight(1) / FMath::Sqrt(Ahead * Ahead + Above * Above)) - FMath::Atan2(Ahead, Above));

		return Stack;
	}

	TArray<FTransform> MonitorCabinets()
	{
		TArray<FTransform> Cabinets;

		for (const int32 Side : {-1, 1})
		{
			const FMonitorStack Stack = MonitorStack(Side);
			const FTransform Frame(PlanTurn(FVector::YAxisVector, Stack.Yaw), Stack.Position);
			const FTransform Rack(PlanTurn(FVector::XAxisVector, Stack.RackTilt), Stack.RackPosition);

			for (int32 Cabinet = 0; Cabinet < 3; ++Cabinet)
			{
				Cabinets.Add(FTransform(FVector(0.0, CabinetHeight(Cabinet), 0.0)) * Rack * Frame);
			}
		}

		return Cabinets;
	}

	FBox BoothBox()
	{
		return FBox(FVector(-4.5, DeckTop, -5.235), FVector(4.5, BoothRiserTop, -3.025));
	}

	FBox Desk()
	{
		return FBox::BuildAABB(FVector(0.0, BoothDeskTop - 0.00275, -2.352), 0.5 * FVector(8.94, 0.0195, 1.29));
	}

	TArray<FTrussPlacement> MountTrusses()
	{
		TArray<FTrussPlacement> Trusses;
		const FQuat Upright = PlanTurn(FVector::ZAxisVector, 90.0);

		constexpr double LadderMastLength = 16.0;

		for (const double Side : {-1.0, 1.0})
		{
			Trusses.Add({.Type = {.Length = LadderMastLength}, .Placement = FTransform(Upright, FVector(Side * RigLayout::LadderX, DeckTop + LadderMastLength / 2.0, RigLayout::LadderZ - LadderMastSetBack))});
		}

		// The low pair's lasers stand on them, so each stand rises
		// under its projector's housing to 2.94 m at its centre.
		for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
		{
			if (Projector.Bank == ELaserBank::Low)
			{
				Trusses.Add({.Type = {.Length = 2.874, .Section = VenueLayout::ETrussSection::Stand}, .Placement = FTransform(Upright, FVector(Projector.Housing.X, 2.94, Projector.Housing.Z))});
			}
		}

		for (const FGapColumn& Column : RigLayout::GapColumns())
		{
			const double Top = Column.PlaceAt(Column.Places - 1).Y + Backdrop::ShelfRise + Backdrop::ShelfThickness / 2.0;
			const double Length = Top - DeckTop;
			Trusses.Add({.Type = {.Length = Length, .Section = ColumnMastSection}, .Placement = FTransform(Upright, FVector(Column.FirstPlace.X, DeckTop + Length / 2.0, Column.FirstPlace.Z - ColumnMastSetBack()))});
		}

		return Trusses;
	}
}
