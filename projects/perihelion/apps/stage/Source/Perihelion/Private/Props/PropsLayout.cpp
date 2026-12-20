#include "Props/PropsLayout.h"

#include "Algo/AnyOf.h"

#include "ShowFrame.h"

namespace Perihelion::PropsLayout
{
	namespace
	{
		/** A turn about an axis of the stage plan, degrees, right-handed. */
		FQuat Turn(const FVector& Axis, const double Degrees)
		{
			return FQuat(Axis, FMath::DegreesToRadians(Degrees));
		}

		/** The pyro jets' x either side of the centre line. */
		constexpr double PyroJetX[] = {6.0, 13.2, 15.6, 20.4, 25.2};

		/** The flown battens' offsets from the centre line: the banks nearer the stage and the third have three a side, the others two. */
		constexpr double WideOffsets[] = {5.0, 15.0, 25.0};
		constexpr double NarrowOffsets[] = {10.0, 20.0};

		/** The first bank's depth and the spacing of the banks toward the hall's back, metres; the battens fly 16 m up. */
		constexpr double FirstBankZ = 8.0;
		constexpr double BankSpacing = 18.0;
		constexpr double FlownHeight = 16.0;

		/** The rails: 10 m apart, 18 m up, the middle one at z 2.4 and each further one 1.75 m upstage. */
		constexpr double RailSpacing = 10.0;
		constexpr double RailHeight = 18.0;

		void AddRow(TArray<FFixturePlace>& Places, const int32 Group, const EFixtureParent Parent, const int32 ParentIndex, const int32 First, const int32 Last, const double Pitch, const double Offset, const FVector& Origin, const EFixtureMount Mount)
		{
			for (int32 Slot = First; Slot <= Last; ++Slot)
			{
				Places.Add({.Group = Group, .Parent = Parent, .ParentIndex = ParentIndex, .Position = Origin + FVector(Pitch * (Slot + Offset), 0.0, 0.0), .Mount = Mount});
			}
		}
	}

	TConstArrayView<double> PyroX()
	{
		return PyroJetX;
	}

	TArray<int32> ApronSlots()
	{
		TArray<int32> Slots;

		for (int32 Slot = -32; Slot <= 32; ++Slot)
		{
			const double X = FMath::Abs(Slot) * ApronPitch;

			if (!Algo::AnyOf(PyroJetX, [X](const double Jet) {
				return FMath::Abs(Jet - X) < 0.8;
			}))
			{
				Slots.Add(Slot);
			}
		}

		return Slots;
	}

	TArray<FFixturePlace> FixturePlaces()
	{
		TArray<FFixturePlace> Places;

		for (const int32 Slot : ApronSlots())
		{
			Places.Add({.Group = 0, .Position = FVector(ApronPitch * Slot, 2.025, 5.0), .Mount = EFixtureMount::Pad});
		}

		AddRow(Places, 1, EFixtureParent::Stage, 0, -32, 32, 1.2, 0.0, FVector(0.0, 18.19, -8.0), EFixtureMount::Clamp);

		for (int32 Rail = 0; Rail < RailCount; ++Rail)
		{
			AddRow(Places, 2, EFixtureParent::Rail, Rail, -3, 3, 1.29, 0.0, FVector(0.0, -HangDrop, 0.0), EFixtureMount::Clamp);
		}

		for (const double Side : {-1.0, 1.0})
		{
			for (int32 Rung = 0; Rung < 13; ++Rung)
			{
				Places.Add({.Group = 3, .Position = FVector(Side * LadderX, 2.4 + 1.067 * Rung, 1.0), .Mount = EFixtureMount::Shelf});
			}
		}

		AddRow(Places, 4, EFixtureParent::Stage, 0, -14, 14, 1.16, 0.0, FVector(0.0, 3.285, -14.53), EFixtureMount::Pad);

		for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
		{
			const int32 Bank = FMath::RoundToInt32((FlownBattenPosition(Batten).Z - FirstBankZ) / BankSpacing);
			AddRow(Places, 5 + Bank, EFixtureParent::FlownBatten, Batten, -4, 3, 1.09, 0.5, FVector(0.0, -HangDrop, 0.0), EFixtureMount::Clamp);
		}

		return Places;
	}

	FVector RailPosition(const int32 Rail)
	{
		const int32 FromCentre = Rail - RailCount / 2;
		return FVector(RailSpacing * FromCentre, RailHeight, 2.4 - 1.75 * FMath::Abs(FromCentre));
	}

	FVector FlownBattenPosition(const int32 Batten)
	{
		int32 Remaining = Batten;

		for (int32 Bank = 0; Bank < FlownBankCount; ++Bank)
		{
			const TConstArrayView<double> Offsets = Bank % 2 == 0 ? TConstArrayView<double>(WideOffsets) : TConstArrayView<double>(NarrowOffsets);

			if (Remaining < 2 * Offsets.Num())
			{
				const double Side = Remaining % 2 == 0 ? -1.0 : 1.0;
				return FVector(Side * Offsets[Remaining / 2], FlownHeight, FirstBankZ + BankSpacing * Bank);
			}

			Remaining -= 2 * Offsets.Num();
		}

		return FVector::ZeroVector;
	}

	TArray<FVector> BasePads()
	{
		TArray<FVector> Pads;

		for (const FFixturePlace& Place : FixturePlaces())
		{
			if (Place.Mount == EFixtureMount::Pad)
			{
				Pads.Add(Place.Position - FVector(0.0, PadDrop, 0.0));
			}
		}

		return Pads;
	}

	TArray<FVector> LadderShelves()
	{
		TArray<FVector> Shelves;

		for (const FFixturePlace& Place : FixturePlaces())
		{
			if (Place.Mount == EFixtureMount::Shelf)
			{
				Shelves.Add(FVector(Place.Position.X, Place.Position.Y + 0.595, 0.729));
			}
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
			for (const double X : {3.65, 8.35, 16.3})
			{
				Nozzles.Add(FVector(Side * X, DeckHeight, 5.14));
			}
		}

		return Nozzles;
	}

	TArray<FVector> PyroJets()
	{
		TArray<FVector> Jets;

		for (const double Side : {-1.0, 1.0})
		{
			for (const double X : PyroJetX)
			{
				Jets.Add(FVector(Side * X, 1.63, 5.3));
			}
		}

		return Jets;
	}

	TArray<FVector> LaserProjectors()
	{
		TArray<FVector> Projectors;

		for (const FVector& Bank : {FVector(8.4, 4.7, 1.8), FVector(21.9, 9.75, 1.0), FVector(13.9, 19.61, -8.0)})
		{
			Projectors.Add(FVector(-Bank.X, Bank.Y, Bank.Z));
			Projectors.Add(Bank);
		}

		return Projectors;
	}

	FVector LaserBase(const FVector& Projector)
	{
		return Projector - FVector(0.0, 0.355, 0.0);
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

	TArray<FTransform> BoothPlayers()
	{
		TArray<FTransform> Players;

		for (const double X : {-0.958, -0.476, 0.476, 0.958})
		{
			Players.Add(FTransform(FQuat::Identity, FVector(X, 3.459, -2.576), FVector(0.835, 1.0, 0.94)));
		}

		return Players;
	}

	bool IsOuterPlayer(const int32 Player)
	{
		return Player == 0 || Player == 3;
	}

	FVector Console()
	{
		return FVector(0.0, 3.47, -2.57);
	}

	FMonitorStack MonitorStack(const int32 Side)
	{
		return {.Position = FVector(1.78 * Side, 2.447, -3.79), .Yaw = 107.902 * Side, .RackPosition = FVector(0.0, 0.618, 0.022), .RackTilt = 11.902};
	}

	TArray<FTransform> MonitorCabinets()
	{
		TArray<FTransform> Cabinets;

		for (const int32 Side : {-1, 1})
		{
			const FMonitorStack Stack = MonitorStack(Side);
			const FTransform Frame(Turn(FVector::YAxisVector, Stack.Yaw), Stack.Position);
			const FTransform Rack(Turn(FVector::XAxisVector, Stack.RackTilt), Stack.RackPosition);

			for (int32 Cabinet = 0; Cabinet < 3; ++Cabinet)
			{
				Cabinets.Add(FTransform(FVector(0.0, 0.167 + 0.339 * Cabinet, 0.0)) * Rack * Frame);
			}
		}

		return Cabinets;
	}

	FBox BoothBox()
	{
		return FBox::BuildAABB(FVector(0.0, 1.944, -4.13), 0.5 * FVector(9.0, 1.006, 2.21));
	}

	FBox Desk()
	{
		return FBox::BuildAABB(FVector(0.0, 3.39725, -2.352), 0.5 * FVector(8.94, 0.0195, 1.29));
	}

	TArray<FTrussPlacement> MountTrusses()
	{
		TArray<FTrussPlacement> Trusses;
		const FQuat Upright = Turn(FVector::ZAxisVector, 90.0);

		for (const double Side : {-1.0, 1.0})
		{
			Trusses.Add({.Length = 16.0, .Placement = FTransform(Upright, FVector(Side * LadderX, 9.47, 0.18))});
		}

		for (const double Side : {-1.0, 1.0})
		{
			Trusses.Add({.Length = 3.0, .Placement = FTransform(Upright, FVector(Side * 8.4, 2.94, 1.8), FVector(0.958, 0.78, 0.76))});
		}

		return Trusses;
	}

	TArray<FTrussPlacement> SoloTrusses()
	{
		const FTransform Bar = SoloBar();
		TArray<FTrussPlacement> Trusses = {{.Length = 26.0, .Placement = Bar}};

		for (const double Side : {-1.0, 1.0})
		{
			Trusses.Add({.Length = 10.0, .Placement = FTransform(Turn(FVector::ZAxisVector, 90.0), FVector(12.48 * Side, -4.95, 0.0), FVector(0.954, 1.0, 1.0)) * Bar});
		}

		return Trusses;
	}

	FTransform SoloBar()
	{
		return FTransform(Turn(FVector::YAxisVector, 15.47), FVector(0.0, 11.25, 4.0));
	}

	FTransform SoloFixture()
	{
		return FTransform(Turn(FVector::ZAxisVector, 180.0), FVector(0.0, 11.25 - HangDrop, 4.0));
	}
}
