#include "Stage/Programmer.h"

#include "Algo/AnyOf.h"

#include "PixelLines.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "Score.h"
#include "Score/Opening.h"
#include "Score/ScoreSteps.h"
#include "Score/Wheels.h"
#include "Screens/ScreenUses.h"
#include "Stage/Mirrors.h"
#include "Stage/NamedPlaces.h"
#include "Stage/Selections.h"
#include "StrobeField.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * Whether an entry names a strobe: by its index, or by the row
		 * and the column it gives, the whole field where it gives none.
		 */
		bool Names(const FPerihelionStrobe& Entry, const int32 Strobe)
		{
			return (!Entry.Index || *Entry.Index == Strobe) && (!Entry.Row || *Entry.Row == StrobeField::RowOf(Strobe)) && (!Entry.Column || *Entry.Column == StrobeField::ColumnOf(Strobe));
		}

		/**
		 * Whether an entry names a tube, by its place among all lines': on the line
		 * it gives, or any, with its middle in the stretch it gives, or anywhere.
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

	void FProgrammer::Program(const FPerihelionFixtures& Command, const double Beat)
	{
		for (const FPerihelionFixture& Entry : Command.Fixtures)
		{
			FHeldHead::Hold(Fixtures, Entry.Parameters, Entry.Selection, Selections::Of(NamedPlaces::HeadsOf(Entry), Entry.Selection));
		}

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			Fixtures[Id].KeepGobo(Score::WheelsAt(Beat, RigLayout::Fixtures()[Id]).Gobo);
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
			FHeldLaser::Hold(Lasers, Entry.Parameters, Entry.Selection, Selections::Of(NamedPlaces::ProjectorsOf(Entry), Entry.Selection));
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
				FHardenedPhasers Phasers(*Removed);

				for (FHeldHead& Head : Fixtures)
				{
					Head.Harden(Phasers);
				}

				for (FHeldLaser& Laser : Lasers)
				{
					Laser.Harden(Phasers);
				}

				HardenAll(Strobes, *Removed);
				HardenAll(PixelTubes, *Removed);
				StoredScreens.Harden(*Removed);
				Screens.Harden(*Removed);
			}
		}
	}

	const FColorPresets& FProgrammer::ColorPresets() const
	{
		return Presets;
	}

	void FProgrammer::Program(const FPerihelionScreens& Command, const double Beat)
	{
		Screens.Hold(Command, StoredScreens, Beat);
		LetGoOfDrawings();
	}

	void FProgrammer::Store(const FPerihelionScreenPresets& Command, const double Beat)
	{
		for (const FPerihelionScreenPreset& Preset : Command.Presets)
		{
			StoredScreens.Store(Preset);
			Screens.Follow(Preset, Beat);
		}

		LetGoOfDrawings();
	}

	void FProgrammer::Remove(const FPerihelionScreenPresetRemoval& Command)
	{
		for (const FString& Name : Command.Names)
		{
			if (const TOptional<FPerihelionScreenPreset> Removed = StoredScreens.Remove(Name))
			{
				Screens.Harden(*Removed);
			}
		}

		LetGoOfDrawings();
	}

	const FScreenPresets& FProgrammer::ScreenPresets() const
	{
		return StoredScreens;
	}

	void FProgrammer::Store(const TConstArrayView<FScreenDrawings::FBuilt> Built)
	{
		for (const FScreenDrawings::FBuilt& Drawing : Built)
		{
			Drawings.Store(Drawing);
		}
	}

	void FProgrammer::Remove(const FPerihelionScreenDrawingRemoval& Command)
	{
		for (const FString& Name : Command.Names)
		{
			Drawings.Remove(Name);
		}

		LetGoOfDrawings();
	}

	const FScreenDrawings& FProgrammer::ScreenDrawings() const
	{
		return Drawings;
	}

	void FProgrammer::LetGoOfDrawings()
	{
		Drawings.LetGo([this](const FString& Name) {
			return StoredScreens.Shows(Name) || Screens.Shows(Name);
		});
	}

	TArray<FPerihelionScreenUse> FProgrammer::ScreenUses() const
	{
		return Screens.Uses();
	}

	TArray<FPerihelionScreenUseState> FProgrammer::ScreenUsesAt(const double Beat) const
	{
		return Screens.StatesAt(Beat);
	}

	void FProgrammer::SettleScreens(const double Beat)
	{
		Screens.Settle(Beat);
		LetGoOfDrawings();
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
			case EPerihelionChannel::Screens:
				Screens = {};
				LetGoOfDrawings();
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
				return Algo::AnyOf(Fixtures, &FHeldHead::IsHeld);
			case EPerihelionChannel::Trusses:
				return HoldsAny(Rails) || HoldsAny(Flown);
			case EPerihelionChannel::Lasers:
				return Algo::AnyOf(Lasers, &FHeldLaser::IsHeld);
			case EPerihelionChannel::Strobes:
				return HoldsAny(Strobes);
			case EPerihelionChannel::PixelLines:
				return HoldsAny(PixelTubes);
			case EPerihelionChannel::Screens:
				return Screens.IsHeld();
		}

		return false;
	}

	FShowState FProgrammer::StateAt(const FShowMoment& Moment, const double Rate) const
	{
		FShowState State = Moment.OpeningSeconds ? Opening::StateAt(*Moment.OpeningSeconds) : Score::StateAt(Moment.Seconds);

		if (Opening::IsPlaying(State))
		{
			return State;
		}

		State.Clock.Tempo = Score::Tempo * Rate;
		Mirrors::LayOver(Show, Presets, State);

		return State;
	}

	FShowFrame FProgrammer::FrameUnderHeads(const FShowState& State, const double DeviceSeconds, const double StoodSeconds) const
	{
		FShowFrame Frame = Score::RigFrom(State);

		if (Opening::IsPlaying(State))
		{
			for (FPixelTubeState& Tube : Frame.PixelTubes)
			{
				Tube.SinceStart += StoodSeconds;
			}

			return Frame;
		}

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
			const bool bIsOnHeldRail = Fixture.Carrier == ECarrier::Rail && Mirrors::IsHeld(Rails[Fixture.CarrierIndex]);
			const bool bIsOnHeldBatten = Fixture.Carrier == ECarrier::FlownBatten && Mirrors::IsHeld(Flown[Fixture.CarrierIndex]);
			const TOptional<int32> WaitingGobo = Fixtures[Id].WaitingGobo();
			const bool bIsWaiting = WaitingGobo && *WaitingGobo != Frame.Fixtures[Id].RotatingGobo;

			if (bIsOnHeldRail || bIsOnHeldBatten || bIsWaiting)
			{
				Frame.Fixtures[Id] = Score::FixtureAt(State, Fixture, RigLights::CarrierState(Frame, Fixture), WaitingGobo);
			}
		}

		// Once every head stands on its carrier as held, so that one on a held truss strikes with the others.
		Opening::RingOn(Frame);

		const FDeskMoment Now{.Presets = Presets, .Palette = State.Palette, .Beat = State.Clock.Beat};

		for (int32 Projector = 0; Projector < LaserProjectorCount; ++Projector)
		{
			Lasers[Projector].LayOver(Now, Frame.Lasers[Projector]);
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

	void FProgrammer::LayHeads(FShowFrame& Frame) const
	{
		if (!Opening::IsPlaying(Frame.Show))
		{
			const FDeskMoment Now{.Presets = Presets, .Palette = Frame.Show.Palette, .Beat = Frame.Show.Clock.Beat};

			for (int32 Id = 0; Id < FixtureCount; ++Id)
			{
				Fixtures[Id].LayOver(Now, Frame.Fixtures[Id]);
			}

			Frame.ScreenUses = ScreensAt(Frame.Show, Now.Beat);
		}
	}

	void FProgrammer::LayHeadsAndScreens(FShowFrame& Frame, FMeasuredPicture& Measured) const
	{
		LayHeads(Frame);
		Frame.Picture = Measured.Of(Frame);
	}

	bool FProgrammer::DoesLightRun() const
	{
		return Algo::AnyOf(Fixtures, &FHeldHead::DoesLightRun);
	}

	void FProgrammer::RunLight(const FShowFrame& Under, const double Beat, FShowFrame& Frame) const
	{
		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			Fixtures[Id].RunLight(Under.Fixtures[Id], Beat, Frame.Fixtures[Id]);
		}
	}

	bool FProgrammer::DoPicturesRun(const double Beat) const
	{
		return !Screens.PanelsChangingFrom(Beat).IsEmpty();
	}

	FProgrammer::FPictureAt FProgrammer::PicturesFrom(const FShowState& State) const
	{
		const double Now = State.Clock.Beat;

		return [this, &State, Light = ScreenUses::LightFrom(State, ScreensAt(State, Now), Now, Screens.PanelsChangingFrom(Now))](const double Beat) {
			return Light(ScreensAt(State, Beat), Beat);
		};
	}

	TArray<FScreenUse> FProgrammer::ScreensAt(const FShowState& State, const double Beat) const
	{
		return Screens.At({.Presets = Presets, .Palette = State.Palette, .Beat = Beat}, {State.Screens.Secondary, State.Screens.Primary}, Drawings);
	}
}
