#include "Stage/Programmer.h"

#include "Algo/AnyOf.h"

#include "RigLayout.h"
#include "Score.h"
#include "Score/ScoreSteps.h"
#include "Stage/Mirrors.h"

namespace Perihelion
{
	namespace
	{
		/** The id of each group's first head: the ids run through the groups in their order. */
		struct FGroupFirstIds
		{
			int32 Ids[FixtureGroupCount] = {};
		};

		constexpr FGroupFirstIds GroupFirstIds = [] {
			FGroupFirstIds First;
			int32 Id = 0;

			for (int32 Group = 0; Group < FixtureGroupCount; ++Group)
			{
				First.Ids[Group] = Id;
				Id += FixtureGroupSizes[Group];
			}

			return First;
		}();

		int32 FirstIdOf(const int32 Group)
		{
			return GroupFirstIds.Ids[Group];
		}

		/** The head ids an entry names, none where it names no head of the rig. */
		TArray<int32, TInlineAllocator<FixtureCount>> IdsOf(const FPerihelionFixture& Fixture)
		{
			TArray<int32, TInlineAllocator<FixtureCount>> Ids;

			if (Fixture.Id.IsSet())
			{
				if (Fixture.Id.GetValue() >= 0 && Fixture.Id.GetValue() < FixtureCount)
				{
					Ids.Add(Fixture.Id.GetValue());
				}

				return Ids;
			}

			const int32 Group = Fixture.Group.IsSet() ? static_cast<int32>(Fixture.Group.GetValue()) : FixtureGroupCount;

			if (Group >= FixtureGroupCount)
			{
				return Ids;
			}

			const int32 First = FirstIdOf(Group);
			const int32 Size = FixtureGroupSizes[Group];

			if (!Fixture.Index.IsSet())
			{
				for (int32 Index = 0; Index < Size; ++Index)
				{
					Ids.Add(First + Index);
				}
			}
			else if (Fixture.Index.GetValue() >= 0 && Fixture.Index.GetValue() < Size)
			{
				Ids.Add(First + Fixture.Index.GetValue());
			}

			return Ids;
		}

		/** The projector indices an entry names: its bank's and gap's where either is set, else its index's; none where it names no projector of the rig. */
		TArray<int32, TInlineAllocator<LaserProjectorCount>> ProjectorsOf(const FPerihelionLaser& Laser)
		{
			TArray<int32, TInlineAllocator<LaserProjectorCount>> Indices;

			if (!Laser.Bank.IsSet() && !Laser.Gap.IsSet())
			{
				if (Laser.Index >= 0 && Laser.Index < LaserProjectorCount)
				{
					Indices.Add(Laser.Index);
				}

				return Indices;
			}

			for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
			{
				const bool bIsInBank = !Laser.Bank.IsSet() || static_cast<int32>(Laser.Bank.GetValue()) == static_cast<int32>(Projector.Bank);
				const bool bIsInGap = !Laser.Gap.IsSet() || Projector.Gap == Laser.Gap;

				if (bIsInBank && bIsInGap)
				{
					Indices.Add(Projector.Index);
				}
			}

			return Indices;
		}

		/** Holds each truss entry's fields on the truss it names, skipping one outside the range. */
		template <uint32 Count> void ProgramTrusses(TStaticArray<FPerihelionTrussParameters, Count>& Held, const TArray<FPerihelionTruss>& Entries)
		{
			for (const FPerihelionTruss& Entry : Entries)
			{
				if (Entry.Index >= 0 && Entry.Index < static_cast<int32>(Count))
				{
					Mirrors::Hold(Held[Entry.Index], Entry.Parameters);
				}
			}
		}

		/** Whether any entry of a held array holds a value. */
		template <typename HeldType, uint32 Count> bool HoldsAny(const TStaticArray<HeldType, Count>& Held)
		{
			return Algo::AnyOf(Held, [](const HeldType& Entry) {
				return Mirrors::IsHeld(Entry);
			});
		}
	}

	void FProgrammer::Program(const FPerihelionShowParameters& Command)
	{
		Mirrors::Hold(Show, Command);
	}

	void FProgrammer::Program(const FPerihelionFixtures& Command)
	{
		for (const FPerihelionFixture& Entry : Command.Fixtures)
		{
			for (const int32 Id : IdsOf(Entry))
			{
				Mirrors::Hold(Fixtures[Id], Entry.Parameters);
			}
		}
	}

	void FProgrammer::Program(const FPerihelionTrusses& Command)
	{
		ProgramTrusses(Rails, Command.Rails);
		ProgramTrusses(Flown, Command.Flown);
	}

	void FProgrammer::Program(const FPerihelionLasers& Command)
	{
		for (const FPerihelionLaser& Entry : Command.Lasers)
		{
			for (const int32 Index : ProjectorsOf(Entry))
			{
				Mirrors::Hold(Lasers[Index], Entry.Parameters);
			}
		}
	}

	void FProgrammer::Release(const EPerihelionChannel Channel)
	{
		switch (Channel)
		{
			case EPerihelionChannel::Show:
				Show = {};
				return;
			case EPerihelionChannel::Fixtures:
				Fixtures = {};
				return;
			case EPerihelionChannel::Trusses:
				Rails = {};
				Flown = {};
				return;
			case EPerihelionChannel::Lasers:
				Lasers = {};
				return;
		}
	}

	bool FProgrammer::Holds(const EPerihelionChannel Channel) const
	{
		switch (Channel)
		{
			case EPerihelionChannel::Show:
				return Mirrors::IsHeld(Show);
			case EPerihelionChannel::Fixtures:
				return HoldsAny(Fixtures);
			case EPerihelionChannel::Trusses:
				return HoldsAny(Rails) || HoldsAny(Flown);
			case EPerihelionChannel::Lasers:
				return HoldsAny(Lasers);
		}

		return false;
	}

	FShowState FProgrammer::StateOver(const FShowState& Playback) const
	{
		FShowState State = Playback;
		Mirrors::LayOver(Show, State);

		return State;
	}

	FShowFrame FProgrammer::FrameOver(const FShowState& State) const
	{
		FShowFrame Frame = Score::FrameFrom(State);

		for (int32 Rail = 0; Rail < RailCount; ++Rail)
		{
			Mirrors::LayOver(Rails[Rail], Frame.Rails[Rail]);
		}

		for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
		{
			Mirrors::LayOver(Flown[Batten], Frame.Flown[Batten]);
		}

		const TConstArrayView<FRigFixture> RigFixtures = RigLayout::Fixtures();

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const FRigFixture& Fixture = RigFixtures[Id];
			const bool bIsOnRail = Fixture.Carrier == ECarrier::Rail;
			const bool bIsOnBatten = Fixture.Carrier == ECarrier::FlownBatten;

			if ((bIsOnRail && Mirrors::IsHeld(Rails[Fixture.CarrierIndex])) || (bIsOnBatten && Mirrors::IsHeld(Flown[Fixture.CarrierIndex])))
			{
				Frame.Fixtures[Id] = Score::FixtureAt(State, Fixture, bIsOnRail ? &Frame.Rails[Fixture.CarrierIndex] : &Frame.Flown[Fixture.CarrierIndex]);
			}

			Mirrors::LayOver(Fixtures[Id], Frame.Fixtures[Id]);
		}

		for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
		{
			if (!Mirrors::IsHeld(Lasers[Projector.Index]))
			{
				continue;
			}

			Mirrors::LayOver(Lasers[Projector.Index], Frame.Lasers[Projector.Index]);

			for (int32 Beam = 0; Beam < Projector.Beams; ++Beam)
			{
				Frame.LaserBeams[Projector.FirstBeam + Beam] = Score::LaserBeamAt(Frame.Lasers[Projector.Index], Projector, Beam);
			}
		}

		return Frame;
	}
}
