#include "Stage/Programmer.h"

#include "Algo/AnyOf.h"

#include "PixelLines.h"
#include "RigLayout.h"
#include "Score.h"
#include "Score/ScoreSteps.h"
#include "Stage/Mirrors.h"
#include "StrobeField.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * An id for each fixture group, held in a struct so it can be worked out at compile time.
		 */
		struct FGroupFirstIds
		{
			/**
			 * The ids, by `EFixtureGroup`.
			 */
			int32 Ids[FixtureGroupCount] = {};
		};

		/**
		 * The id of each group's first head: the ids run through the groups in their order.
		 */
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

		/**
		 * The id of a group's first head.
		 */
		int32 FirstIdOf(const int32 Group)
		{
			return GroupFirstIds.Ids[Group];
		}

		/**
		 * The head ids an entry names, none where it names no head of the rig.
		 */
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

		/**
		 * The projector indices an entry names: its bank's and gap's where either is set, else its index's; none where
		 * it names no projector of the rig.
		 */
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

		/**
		 * Whether an entry names a strobe: by its index, or by the row and the column it gives, the whole field where
		 * it gives none.
		 */
		bool Names(const FPerihelionStrobe& Entry, const int32 Strobe)
		{
			return (!Entry.Index || *Entry.Index == Strobe) && (!Entry.Row || *Entry.Row == StrobeField::RowOf(Strobe)) && (!Entry.Column || *Entry.Column == StrobeField::ColumnOf(Strobe));
		}

		/**
		 * Whether an entry names a tube, by its place among all lines': on the line it gives, or any, with its middle
		 * in the stretch it gives, or anywhere.
		 */
		bool Names(const FPerihelionPixelLine& Entry, const int32 Place)
		{
			const double Middle = Place % PixelTubesPerLine + 0.5;

			return (!Entry.Line || *Entry.Line == Place / PixelTubesPerLine) && Middle >= Entry.From.Get(0.0) && Middle <= Entry.To.Get(PixelLines::LineLength);
		}

		/**
		 * Holds each truss entry's fields on the truss it names, skipping one outside the range.
		 */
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

		/**
		 * Gives what follows a removed preset, in every entry of a held array, the colour it had last.
		 */
		template <typename HeldType, uint32 Count> void HardenAll(TStaticArray<HeldType, Count>& Held, const FPerihelionColorPreset& Removed)
		{
			for (HeldType& Entry : Held)
			{
				Mirrors::Harden(Entry, Removed);
			}
		}

		/**
		 * Whether any entry of a held array holds a value.
		 */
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

	void FProgrammer::Program(const FPerihelionStrobes& Command, const double DeviceSeconds)
	{
		for (const FPerihelionStrobe& Entry : Command.Strobes)
		{
			for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
			{
				if (!Names(Entry, Strobe))
				{
					continue;
				}

				Mirrors::Hold(Strobes[Strobe], Entry.Parameters);

				if (Entry.Parameters.Mode)
				{
					StrobesStartedAt[Strobe] = DeviceSeconds;
				}
			}
		}
	}

	void FProgrammer::Program(const FPerihelionPixelLines& Command, const double DeviceSeconds)
	{
		for (const FPerihelionPixelLine& Entry : Command.Lines)
		{
			for (int32 Place = 0; Place < PixelTubeCount; ++Place)
			{
				if (!Names(Entry, Place))
				{
					continue;
				}

				Mirrors::Hold(PixelTubes[Place], Entry.Parameters);

				if (Entry.Parameters.Source)
				{
					PixelTubesStartedAt[Place] = DeviceSeconds;
				}
			}
		}
	}

	void FProgrammer::Store(const FPerihelionColorPresets& Command)
	{
		for (const FPerihelionColorPreset& Preset : Command.Presets)
		{
			Presets.Store(Preset);
		}
	}

	void FProgrammer::Remove(const FPerihelionColorPresetRemoval& Command)
	{
		for (const FString& Name : Command.Names)
		{
			if (const TOptional<FPerihelionColorPreset> Removed = Presets.Remove(Name))
			{
				Mirrors::Harden(Show, *Removed);
				HardenAll(Fixtures, *Removed);
				HardenAll(Lasers, *Removed);
				HardenAll(Strobes, *Removed);
				HardenAll(PixelTubes, *Removed);
			}
		}
	}

	const FColorPresets& FProgrammer::ColorPresets() const
	{
		return Presets;
	}

	void FProgrammer::OnClockSet(const double By)
	{
		for (double& StartedAt : StrobesStartedAt)
		{
			StartedAt += By;
		}

		for (double& StartedAt : PixelTubesStartedAt)
		{
			StartedAt += By;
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
			case EPerihelionChannel::Strobes:
				Strobes = {};
				return;
			case EPerihelionChannel::PixelLines:
				PixelTubes = {};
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
			case EPerihelionChannel::Strobes:
				return HoldsAny(Strobes);
			case EPerihelionChannel::PixelLines:
				return HoldsAny(PixelTubes);
		}

		return false;
	}

	FShowState FProgrammer::StateOver(const FShowState& Playback) const
	{
		FShowState State = Playback;
		Mirrors::LayOver(Show, Presets, State);

		return State;
	}

	FShowFrame FProgrammer::FrameOver(const FShowState& State, const double DeviceSeconds, const double StoodSeconds) const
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

			Mirrors::LayOver(Fixtures[Id], Presets, State.Palette, Frame.Fixtures[Id]);
		}

		for (int32 Projector = 0; Projector < LaserProjectorCount; ++Projector)
		{
			Mirrors::LayOver(Lasers[Projector], Presets, State.Palette, Frame.Lasers[Projector]);
		}

		for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
		{
			Mirrors::LayOver(Strobes[Strobe], Presets, State.Palette, Frame.Strobes[Strobe]);

			Frame.Strobes[Strobe].SinceStart = Strobes[Strobe].Mode ? DeviceSeconds - StrobesStartedAt[Strobe] : Frame.Strobes[Strobe].SinceStart + StoodSeconds;
		}

		for (int32 Place = 0; Place < PixelTubeCount; ++Place)
		{
			FPixelTubeState& Tube = Frame.PixelTubes[Place];
			Mirrors::LayOver(PixelTubes[Place], Presets, State.Palette, Tube);
			Tube.SinceStart = PixelTubes[Place].Source ? DeviceSeconds - PixelTubesStartedAt[Place] : Tube.SinceStart + StoodSeconds;
		}

		return Frame;
	}
}
