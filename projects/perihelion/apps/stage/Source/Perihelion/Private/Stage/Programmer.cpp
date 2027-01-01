#include "Stage/Programmer.h"

#include "Algo/AnyOf.h"

#include "RigLayout.h"
#include "Score/Music.h"
#include "Score/PlaybackSource.h"
#include "Screens/ScreenUses.h"
#include "Stage/DrawingHolders.h"
#include "Stage/Mirrors.h"
#include "Stage/NamedPlaces.h"
#include "Stage/Selections.h"

namespace Perihelion
{
	namespace
	{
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

		/**
		 * Has the flashes and what travels along the pixel lines of a frame run on by a span, seconds.
		 */
		void RunOn(const double Seconds, FShowFrame& Frame)
		{
			for (FStrobeState& Strobe : Frame.Strobes)
			{
				Strobe.SinceStart += Seconds;
			}

			for (FPixelTubeState& Tube : Frame.PixelTubes)
			{
				Tube.SinceStart += Seconds;
			}
		}
	}

	FProgrammer::FProgrammer(TSharedRef<const IScoreSource> InScore) : Screens(MoveTemp(InScore))
	{
	}

	void FProgrammer::PlayOver(TSharedRef<const IScoreSource> Score, const double Before, const double Now)
	{
		Screens.PlayOver(MoveTemp(Score), Before, Now);
		LetGoOfDrawings();
	}

	void FProgrammer::RunUpTo(const TOptional<double> Beat)
	{
		Screens.RunUpTo(Beat);
	}

	void FProgrammer::Program(const FPerihelionShowParameters& Command)
	{
		Mirrors::Hold(Show, Command);
	}

	void FProgrammer::Program(const FPerihelionFixtures& Command, const TConstArrayView<FFixtureState> Shown)
	{
		for (const FPerihelionFixture& Entry : Command.Fixtures)
		{
			FHeldHead::Hold(Fixtures, Entry.Parameters, Entry.Selection, Selections::Of(NamedPlaces::HeadsOf(Entry), Entry.Selection));
		}

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			Fixtures[Id].KeepGobo(Shown[Id].RotatingGobo);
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

	void FProgrammer::Program(const FPerihelionStrobes& Command, const FDeviceSeconds DeviceSeconds)
	{
		for (const FPerihelionStrobe& Entry : Command.Strobes)
		{
			for (const int32 Strobe : NamedPlaces::StrobesOf(Entry))
			{
				Mirrors::Hold(Strobes[Strobe], Entry.Parameters);

				if (Entry.Parameters.Mode)
				{
					StrobesStartedAt[Strobe] = DeviceSeconds;
				}
			}
		}
	}

	void FProgrammer::Program(const FPerihelionPixelLines& Command, const FDeviceSeconds DeviceSeconds)
	{
		for (const FPerihelionPixelLine& Entry : Command.Lines)
		{
			for (const int32 Place : NamedPlaces::TubesOf(Entry))
			{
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
			return !FDrawingHolders::Of(Name, StoredScreens, Screens.Uses()).IsEmpty();
		});
	}

	TArray<FPerihelionScreenUse> FProgrammer::ScreenUses() const
	{
		TArray<FPerihelionScreenUse> Uses;

		for (const FPerihelionScreenUse* const Use : Screens.Uses())
		{
			Uses.Add(*Use);
		}

		return Uses;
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
		for (FDeviceSeconds& StartedAt : StrobesStartedAt)
		{
			StartedAt += By;
		}

		for (FDeviceSeconds& StartedAt : PixelTubesStartedAt)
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
				Screens.LetGo();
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

	FShowState FProgrammer::StateOver(FShowState State, const double Rate) const
	{
		if (State.bIsProgrammable)
		{
			Mirrors::LayOver(Show, Presets, Rate, State);
		}

		return State;
	}

	void FProgrammer::Hang(FShowState State, FShowFrame& Frame) const
	{
		// Not copied: threads that hang many moments at once would
		// wait for each other at the count of their one source.
		Frame.Show = MoveTemp(State);
		IPlaybackSource::Of(Frame.Show).Hang(Frame);

		if (!Frame.Show.bIsProgrammable)
		{
			return;
		}

		for (int32 Rail = 0; Rail < RailCount; ++Rail)
		{
			Mirrors::LayOver(Rails[Rail], Frame.Rails[Rail]);
		}

		for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
		{
			Mirrors::LayOver(Flown[Batten], Frame.Flown[Batten]);
		}
	}

	FShowFrame FProgrammer::FrameUnderHeads(const FShowState& State, const FDeviceSeconds DeviceSeconds, const double StoodSeconds, const FHoistMechanics::FHeights* const Hung) const
	{
		const IPlaybackSource& Source = IPlaybackSource::Of(State);
		FShowFrame Frame;
		Frame.DeviceSeconds = FDeviceSeconds(State.Clock.Seconds);
		Hang(State, Frame);

		/**
		 * Lights the frame by playback from where the trusses hang, and leaves them where they are asked to.
		 */
		const auto Light = [&Source, &Frame, Hung](const TConstArrayView<TOptional<int32>> WaitingGobos) {
			const auto Rails = Frame.Rails;
			const auto Flown = Frame.Flown;
			const double BafflesDown = Frame.Show.BafflesDown;

			if (Hung)
			{
				FHoistMechanics::ShowTravelling(*Hung, Frame);
			}

			Source.Light(Frame, WaitingGobos);
			Frame.Rails = Rails;
			Frame.Flown = Flown;
			Frame.Show.BafflesDown = BafflesDown;
		};

		if (!State.bIsProgrammable)
		{
			Light({});
			RunOn(StoodSeconds, Frame);

			return Frame;
		}

		TStaticArray<TOptional<int32>, FixtureCount> WaitingGobos;

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			WaitingGobos[Id] = Fixtures[Id].WaitingGobo();
		}

		Light(WaitingGobos);
		RunOn(StoodSeconds, Frame);

		const FDeskMoment Now{.Presets = Presets, .Palette = State.Palette, .Clock = {.Beat = State.Clock.Beat}};

		for (int32 Projector = 0; Projector < LaserProjectorCount; ++Projector)
		{
			Lasers[Projector].LayOver(Now, Frame.Lasers[Projector]);
		}

		const double BeatSeconds = 60.0 / Source.Music().TempoAt(State.RoofBeat);

		for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
		{
			FStrobeState& Look = Frame.Strobes[Strobe];
			Mirrors::LayOver(Strobes[Strobe], Presets, State.Palette, Look);
			Look.BeatSeconds = Strobes[Strobe].SpreadAlong || Strobes[Strobe].SpreadAcross ? BeatSeconds : Look.BeatSeconds;
			Look.SinceStart = Strobes[Strobe].Mode ? DeviceSeconds - StrobesStartedAt[Strobe] : Look.SinceStart;
		}

		for (int32 Place = 0; Place < PixelTubeCount; ++Place)
		{
			FPixelTubeState& Tube = Frame.PixelTubes[Place];
			Mirrors::LayOver(PixelTubes[Place], Presets, State.Palette, Tube);
			Tube.SinceStart = PixelTubes[Place].Source ? DeviceSeconds - PixelTubesStartedAt[Place] : Tube.SinceStart;
		}

		return Frame;
	}

	void FProgrammer::LayHeads(FShowFrame& Frame) const
	{
		if (Frame.Show.bIsProgrammable)
		{
			const FDeskMoment Now{.Presets = Presets, .Palette = Frame.Show.Palette, .Clock = {.Beat = Frame.Show.Clock.Beat}};

			for (int32 Id = 0; Id < FixtureCount; ++Id)
			{
				Fixtures[Id].LayOver(Now, Frame.Fixtures[Id]);
			}

			Frame.ScreenUses = ScreensAt(Frame.Show, Now.Clock.Beat);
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
		return Screens.At({.Presets = Presets, .Palette = State.Palette, .Clock = {.Beat = Beat}}, {State.Screens.Secondary, State.Screens.Primary}, Drawings);
	}
}
