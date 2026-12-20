#include "Stage/Desk.h"

#include "Algo/AnyOf.h"

namespace Perihelion
{
	namespace
	{
		/** The parameters' ranges, as the command headers document them. */
		constexpr int32 LastAct = 5;
		constexpr int32 LastCue = 11;
		constexpr double PanLimit = 270.0;
		constexpr double TiltLimit = 135.0;
		constexpr double NarrowestBeam = 2.0;
		constexpr double WidestBeam = 50.0;
		constexpr double FastestStrobe = 25.0;
		constexpr double LowestPitch = -75.0;
		constexpr double HighestPitch = 70.0;
		constexpr double ClosestZoom = 7.0;

		/** How far into the next act a jump lands, seconds. */
		constexpr double NextActEntrySeconds = 1.25;

		/** A value clamped into a range, if it is set. */
		template <typename ValueType> TOptional<ValueType> Clamped(const TOptional<ValueType>& Value, const ValueType Lowest, const ValueType Highest)
		{
			return Value.IsSet() ? TOptional<ValueType>(FMath::Clamp(Value.GetValue(), Lowest, Highest)) : TOptional<ValueType>();
		}

		/** A colour clamped into linear 0 to 1 per channel, with an opaque alpha, if it is set. */
		TOptional<FLinearColor> Clamped(const TOptional<FLinearColor>& Color)
		{
			return Color.IsSet() ? TOptional<FLinearColor>(FLinearColor(FMath::Clamp(Color->R, 0.0f, 1.0f), FMath::Clamp(Color->G, 0.0f, 1.0f), FMath::Clamp(Color->B, 0.0f, 1.0f), 1.0f)) : TOptional<FLinearColor>();
		}

		/** Writes a value into a held one where the command sets it. */
		template <typename ValueType> void Hold(TOptional<ValueType>& Held, const TOptional<ValueType>& Value)
		{
			if (Value.IsSet())
			{
				Held = Value;
			}
		}

		/** A moment wrapped into the timeline. */
		double Wrapped(const double Seconds)
		{
			const double Wrapped = FMath::Fmod(Seconds, FDesk::LoopSeconds);

			return Wrapped < 0.0 ? Wrapped + FDesk::LoopSeconds : Wrapped;
		}

		/** Whether any parameter of a fixture is held. */
		bool IsHeld(const FPerihelionFixtureParameters& Parameters)
		{
			return Parameters.Pan || Parameters.Tilt || Parameters.Target || Parameters.Dimmer || Parameters.Color || Parameters.Zoom || Parameters.Strobe;
		}

		/** Whether any parameter of a laser bank is held. */
		bool IsHeld(const FPerihelionLaserParameters& Parameters)
		{
			return Parameters.Dimmer || Parameters.Color || Parameters.Pattern;
		}

		/** Whether any of the show's global parameters is held. */
		bool IsHeld(const FPerihelionShowParameters& Parameters)
		{
			return Parameters.Act || Parameters.Cue || Parameters.CueLevel || Parameters.PrimaryColor || Parameters.SecondaryColor || Parameters.Master || Parameters.bIsPyroEnabled || Parameters.bIsCo2Enabled;
		}

		/** The source a channel's values come from, by whether any of them is held. */
		EPerihelionControlSource SourceOf(const bool bIsAnyHeld)
		{
			return bIsAnyHeld ? EPerihelionControlSource::Programmer : EPerihelionControlSource::Playback;
		}

		/** The fixture ids an entry names, none where it names no fixture of the rig. */
		TArray<int32, TInlineAllocator<FixtureGroups::FixtureCount>> IdsOf(const FPerihelionFixture& Fixture)
		{
			TArray<int32, TInlineAllocator<FixtureGroups::FixtureCount>> Ids;

			if (Fixture.Id.IsSet())
			{
				if (Fixture.Id.GetValue() >= 0 && Fixture.Id.GetValue() < FixtureGroups::FixtureCount)
				{
					Ids.Add(Fixture.Id.GetValue());
				}

				return Ids;
			}

			if (!Fixture.Group.IsSet() || static_cast<int32>(Fixture.Group.GetValue()) >= FixtureGroups::GroupCount)
			{
				return Ids;
			}

			const int32 First = FixtureGroups::FirstId(Fixture.Group.GetValue());
			const int32 Size = FixtureGroups::Sizes[static_cast<int32>(Fixture.Group.GetValue())];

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
	}

	void FDesk::SetTransport(const FPerihelionTransport& Command)
	{
		Transport.Seconds = Wrapped(Command.Seconds);
		Transport.bIsPlaying = Command.bIsPlaying;
		Transport.Rate = FMath::Max(0.0, Command.Rate);
	}

	void FDesk::Release(const FPerihelionRelease& Command)
	{
		const auto IsReleased = [&Command](const EPerihelionChannel Channel) {
			return Command.Channels.IsEmpty() || Command.Channels.Contains(Channel);
		};

		if (IsReleased(EPerihelionChannel::Show))
		{
			Programmed.Show = {};
		}

		if (IsReleased(EPerihelionChannel::Fixtures))
		{
			for (FPerihelionFixtureParameters& Fixture : Programmed.Fixtures)
			{
				Fixture = {};
			}
		}

		if (IsReleased(EPerihelionChannel::Lasers))
		{
			for (FPerihelionLaserParameters& Laser : Programmed.Lasers)
			{
				Laser = {};
			}
		}
	}

	void FDesk::SetShow(const FPerihelionShowParameters& Command)
	{
		FPerihelionShowParameters& Held = Programmed.Show;

		Hold(Held.Act, Clamped(Command.Act, 0, LastAct));
		Hold(Held.Cue, Clamped(Command.Cue, 0, LastCue));
		Hold(Held.CueLevel, Clamped(Command.CueLevel, 0.0, 1.0));
		Hold(Held.PrimaryColor, Clamped(Command.PrimaryColor));
		Hold(Held.SecondaryColor, Clamped(Command.SecondaryColor));
		Hold(Held.Master, Clamped(Command.Master, 0.0, 1.0));
		Hold(Held.bIsPyroEnabled, Command.bIsPyroEnabled);
		Hold(Held.bIsCo2Enabled, Command.bIsCo2Enabled);
	}

	void FDesk::SetFixtures(const FPerihelionFixtures& Command)
	{
		for (const FPerihelionFixture& Fixture : Command.Fixtures)
		{
			const FPerihelionFixtureParameters& Parameters = Fixture.Parameters;

			for (const int32 Id : IdsOf(Fixture))
			{
				FPerihelionFixtureParameters& Held = Programmed.Fixtures[Id];

				if (Parameters.Pan || Parameters.Tilt)
				{
					Held.Target.Reset();
				}

				if (Parameters.Target)
				{
					Held.Pan.Reset();
					Held.Tilt.Reset();
				}

				Hold(Held.Pan, Clamped(Parameters.Pan, -PanLimit, PanLimit));
				Hold(Held.Tilt, Clamped(Parameters.Tilt, -TiltLimit, TiltLimit));
				Hold(Held.Target, Parameters.Target);
				Hold(Held.Dimmer, Clamped(Parameters.Dimmer, 0.0, 1.0));
				Hold(Held.Color, Clamped(Parameters.Color));
				Hold(Held.Zoom, Clamped(Parameters.Zoom, NarrowestBeam, WidestBeam));
				Hold(Held.Strobe, Clamped(Parameters.Strobe, 0.0, FastestStrobe));
			}
		}
	}

	void FDesk::SetLasers(const FPerihelionLasers& Command)
	{
		for (const FPerihelionLaser& Laser : Command.Lasers)
		{
			if (Laser.Bank < 0 || Laser.Bank >= LaserBanks::BankCount)
			{
				continue;
			}

			FPerihelionLaserParameters& Held = Programmed.Lasers[Laser.Bank];

			Hold(Held.Dimmer, Clamped(Laser.Parameters.Dimmer, 0.0, 1.0));
			Hold(Held.Color, Clamped(Laser.Parameters.Color));
			Hold(Held.Pattern, Laser.Parameters.Pattern);
		}
	}

	void FDesk::SetView(const FPerihelionViewCommand& Command)
	{
		ViewCommand.View = Command.View;
		ViewCommand.Yaw = Command.Yaw;
		ViewCommand.Pitch = FMath::Clamp(Command.Pitch, LowestPitch, HighestPitch);
		ViewCommand.Zoom = FMath::Clamp(Command.Zoom, 1.0, ClosestZoom);
	}

	void FDesk::NextAct(const FPerihelionNextAct& Command)
	{
		const int32 CurrentAct = FMath::FloorToInt32(Transport.Seconds / ActSeconds);

		Transport.Seconds = Wrapped((CurrentAct + 1) * ActSeconds + NextActEntrySeconds);
	}

	void FDesk::Advance(const double RealSeconds)
	{
		if (Transport.bIsPlaying)
		{
			Transport.Seconds = Wrapped(Transport.Seconds + FMath::Min(RealSeconds, LongestStepSeconds) * Transport.Rate);
		}
	}

	double FDesk::Seconds() const
	{
		return Transport.Seconds;
	}

	int32 FDesk::Act() const
	{
		return Programmed.Show.Act.Get(FMath::FloorToInt32(Transport.Seconds / ActSeconds) % (LastAct + 1));
	}

	const FPerihelionViewCommand& FDesk::View() const
	{
		return ViewCommand;
	}

	const FProgrammer& FDesk::Programmer() const
	{
		return Programmed;
	}

	FPerihelionStageState FDesk::State() const
	{
		const bool bIsShowHeld = IsHeld(Programmed.Show);
		const bool bAreFixturesHeld = Algo::AnyOf(Programmed.Fixtures, [](const FPerihelionFixtureParameters& Fixture) {
			return IsHeld(Fixture);
		});
		const bool bAreLasersHeld = Algo::AnyOf(Programmed.Lasers, [](const FPerihelionLaserParameters& Laser) {
			return IsHeld(Laser);
		});

		FPerihelionStageState State;
		State.Seconds = Transport.Seconds;
		State.bIsPlaying = Transport.bIsPlaying;
		State.Rate = Transport.Rate;
		State.Tempo = BeatsPerMinute * Transport.Rate;
		State.Beat = Transport.Seconds * BeatsPerMinute / 60.0;
		State.Act = Act();
		State.View = ViewCommand.View;
		State.Yaw = ViewCommand.Yaw;
		State.Pitch = ViewCommand.Pitch;
		State.Zoom = ViewCommand.Zoom;
		State.ControlSource = SourceOf(bIsShowHeld || bAreFixturesHeld || bAreLasersHeld);
		State.ShowSource = SourceOf(bIsShowHeld);
		State.FixturesSource = SourceOf(bAreFixturesHeld);
		State.LasersSource = SourceOf(bAreLasersHeld);

		return State;
	}
}
