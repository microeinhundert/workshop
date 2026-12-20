#include "Stage/Mirrors.h"

#include "PerihelionFixtureGroup.h"
#include "RigLayout.h"
#include "Score.h"

namespace Perihelion::Mirrors
{
	namespace
	{
		/** Whether an enumerator of a mirror enum has the value of the model's enumerator of the same name. */
		template <typename MirrorType, typename ModelType> constexpr bool IsSame(const MirrorType Mirror, const ModelType Model)
		{
			return static_cast<uint8>(Mirror) == static_cast<uint8>(Model);
		}

		static_assert(IsSame(EPerihelionCueFocus::Open, ECueFocus::Open) && IsSame(EPerihelionCueFocus::Cross, ECueFocus::Cross) && IsSame(EPerihelionCueFocus::Halo, ECueFocus::Halo) && IsSame(EPerihelionCueFocus::Relay, ECueFocus::Relay) &&
						  IsSame(EPerihelionCueFocus::Blade, ECueFocus::Blade) && IsSame(EPerihelionCueFocus::Iris, ECueFocus::Iris),
			"EPerihelionCueFocus mirrors ECueFocus.");
		static_assert(IsSame(EPerihelionLaserCue::Sheet, ELaserCue::Sheet) && IsSame(EPerihelionLaserCue::Split, ELaserCue::Split) && IsSame(EPerihelionLaserCue::Off, ELaserCue::Off) && IsSame(EPerihelionLaserCue::Orbit, ELaserCue::Orbit),
			"EPerihelionLaserCue mirrors ELaserCue.");
		static_assert(IsSame(EPerihelionScreenLook::Corona, EScreenLook::Corona) && IsSame(EPerihelionScreenLook::Horizon, EScreenLook::Horizon) && IsSame(EPerihelionScreenLook::Rings, EScreenLook::Rings) &&
						  IsSame(EPerihelionScreenLook::Chevron, EScreenLook::Chevron) && IsSame(EPerihelionScreenLook::AmberStripes, EScreenLook::AmberStripes) && IsSame(EPerihelionScreenLook::MagentaStripes, EScreenLook::MagentaStripes),
			"EPerihelionScreenLook mirrors EScreenLook.");
		static_assert(IsSame(EPerihelionScreenMotif::Wipe, EScreenMotif::Wipe) && IsSame(EPerihelionScreenMotif::Diamond, EScreenMotif::Diamond) && IsSame(EPerihelionScreenMotif::Ripple, EScreenMotif::Ripple) &&
						  IsSame(EPerihelionScreenMotif::Wave, EScreenMotif::Wave) && IsSame(EPerihelionScreenMotif::Diagonals, EScreenMotif::Diagonals) && IsSame(EPerihelionScreenMotif::Box, EScreenMotif::Box),
			"EPerihelionScreenMotif mirrors EScreenMotif.");
		static_assert(IsSame(EPerihelionLaserPattern::Sway, ELaserPattern::Sway) && IsSame(EPerihelionLaserPattern::Comb, ELaserPattern::Comb) && IsSame(EPerihelionLaserPattern::Tunnel, ELaserPattern::Tunnel) &&
						  IsSame(EPerihelionLaserPattern::Ladder, ELaserPattern::Ladder),
			"EPerihelionLaserPattern mirrors ELaserPattern.");
		static_assert(IsSame(EPerihelionFixtureGroup::Apron, EFixtureGroup::Apron) && IsSame(EPerihelionFixtureGroup::RearTruss, EFixtureGroup::RearTruss) && IsSame(EPerihelionFixtureGroup::Rails, EFixtureGroup::Rails) &&
						  IsSame(EPerihelionFixtureGroup::Ladders, EFixtureGroup::Ladders) && IsSame(EPerihelionFixtureGroup::BackRow, EFixtureGroup::BackRow) && IsSame(EPerihelionFixtureGroup::FlownFront, EFixtureGroup::FlownFront) &&
						  IsSame(EPerihelionFixtureGroup::FlownSecond, EFixtureGroup::FlownSecond) && IsSame(EPerihelionFixtureGroup::FlownThird, EFixtureGroup::FlownThird) && IsSame(EPerihelionFixtureGroup::FlownRear, EFixtureGroup::FlownRear),
			"EPerihelionFixtureGroup mirrors EFixtureGroup.");

		/** The ranges of the fields, as the command headers document them. */
		constexpr double LastBeat = Score::BeatsPerAct * ActCount;
		constexpr int32 LastBar = ActCount * Score::BeatsPerAct / Score::BeatsPerBar - 1;
		constexpr int32 LastPhrase = ActCount * Score::BeatsPerAct / Score::BeatsPerPhrase - 1;
		constexpr double CueBeats = Score::BeatsPerPhrase / 2.0;
		constexpr double WidestPan = 180.0;
		constexpr double WidestTilt = 180.0;
		constexpr double WidestZoom = 90.0;
		constexpr double HighestTruss = 30.0;
		constexpr double SteepestTruss = 45.0;
		constexpr uint8 AllJets = (1 << JetCount) - 1;

		/** Holds a value where the command sets it. */
		template <typename ValueType> void Hold(TOptional<ValueType>& Held, const TOptional<ValueType>& Value)
		{
			if (Value.IsSet())
			{
				Held = Value;
			}
		}

		/** Holds a value clamped into a range where the command sets it. */
		template <typename ValueType> void Hold(TOptional<ValueType>& Held, const TOptional<ValueType>& Value, const ValueType Lowest, const ValueType Highest)
		{
			if (Value.IsSet())
			{
				Held = FMath::Clamp(Value.GetValue(), Lowest, Highest);
			}
		}

		/** Holds a colour clamped into linear 0 to 1 per channel, with an opaque alpha, where the command sets it. */
		void Hold(TOptional<FLinearColor>& Held, const TOptional<FLinearColor>& Value)
		{
			if (Value.IsSet())
			{
				Held = FLinearColor(FMath::Clamp(Value->R, 0.0f, 1.0f), FMath::Clamp(Value->G, 0.0f, 1.0f), FMath::Clamp(Value->B, 0.0f, 1.0f), 1.0f);
			}
		}

		/** Writes a held value over the model's field, an enumerator as the model's enumerator of the same name. */
		template <typename MirrorType, typename ModelType> void Lay(const TOptional<MirrorType>& Held, ModelType& Field)
		{
			if (Held.IsSet())
			{
				Field = static_cast<ModelType>(Held.GetValue());
			}
		}

		void Hold(FPerihelionEffectCueParameters& Held, const FPerihelionEffectCueParameters& Command)
		{
			Hold(Held.bIsRunning, Command.bIsRunning);
			Hold(Held.StartSeconds, Command.StartSeconds, 0.0, Score::LoopSeconds);
			Hold(Held.DurationSeconds, Command.DurationSeconds, 0.0, Score::LoopSeconds);
			Hold(Held.Elapsed, Command.Elapsed, 0.0, Score::LoopSeconds);
		}

		bool IsHeld(const FPerihelionEffectCueParameters& Held)
		{
			const auto& [bIsRunning, StartSeconds, DurationSeconds, Elapsed] = Held;

			return bIsRunning || StartSeconds || DurationSeconds || Elapsed;
		}

		/** Writes a held effect over playback's; one fired at a held start runs from it on the show time, as long as it lasts. */
		void LayOver(const FPerihelionEffectCueParameters& Held, FEffectCue& Effect, const double ShowSeconds)
		{
			auto& [bIsRunning, StartSeconds, DurationSeconds, Elapsed] = Effect;
			Lay(Held.StartSeconds, StartSeconds);
			Lay(Held.DurationSeconds, DurationSeconds);

			if (Held.StartSeconds.IsSet())
			{
				const double SinceStart = ShowSeconds - StartSeconds;
				Elapsed = FMath::Max(SinceStart, 0.0);
				bIsRunning = SinceStart >= 0.0 && SinceStart < DurationSeconds;
			}

			Lay(Held.Elapsed, Elapsed);
			Lay(Held.bIsRunning, bIsRunning);
		}
	}

	void Hold(FPerihelionShowParameters& Held, const FPerihelionShowParameters& Command)
	{
		Hold(Held.Clock.Seconds, Command.Clock.Seconds, 0.0, Score::LoopSeconds);
		Hold(Held.Clock.Tempo, Command.Clock.Tempo, 0.0, TNumericLimits<double>::Max());
		Hold(Held.Clock.Beat, Command.Clock.Beat, 0.0, LastBeat);
		Hold(Held.Clock.Pulse, Command.Clock.Pulse, 0.0, 1.0);
		Hold(Held.Clock.Bar, Command.Clock.Bar, 0, LastBar);
		Hold(Held.Clock.Phrase, Command.Clock.Phrase, 0, LastPhrase);
		Hold(Held.Clock.PhraseBeat, Command.Clock.PhraseBeat, 0.0, static_cast<double>(Score::BeatsPerPhrase));
		Hold(Held.Clock.Act, Command.Clock.Act, 0, ActCount - 1);

		Hold(Held.Palette.Primary, Command.Palette.Primary);
		Hold(Held.Palette.Secondary, Command.Palette.Secondary);

		Hold(Held.Cue.Cue.Focus, Command.Cue.Cue.Focus);
		Hold(Held.Cue.Cue.Motif, Command.Cue.Cue.Motif);
		Hold(Held.Cue.Cue.BackdropLevel, Command.Cue.Cue.BackdropLevel, 0.0, 1.0);
		Hold(Held.Cue.Cue.Laser, Command.Cue.Cue.Laser);
		Hold(Held.Cue.Cue.Gel, Command.Cue.Cue.Gel);
		Hold(Held.Cue.Level, Command.Cue.Level, 0.0, 1.0);
		Hold(Held.Cue.Beat, Command.Cue.Beat, -CueBeats, CueBeats);

		Hold(Held.Screens.Look, Command.Screens.Look);
		Hold(Held.Screens.Motif, Command.Screens.Motif);
		Hold(Held.Screens.MotifLevel, Command.Screens.MotifLevel, 0.0, 1.0);
		Hold(Held.Screens.BackdropLevel, Command.Screens.BackdropLevel, 0.0, 1.0);

		Hold(Held.Effects.Flames, Command.Effects.Flames);
		Hold(Held.Effects.Sparks, Command.Effects.Sparks);
		Hold(Held.Effects.FlameLevel, Command.Effects.FlameLevel, 0.0, 1.0);
		Hold(Held.Effects.Jets, Command.Effects.Jets);
		Hold(Held.Effects.JetMask, Command.Effects.JetMask, static_cast<uint8>(0), AllJets);

		Hold(Held.bAreBafflesFlownIn, Command.bAreBafflesFlownIn);
	}

	void Hold(FPerihelionFixtureParameters& Held, const FPerihelionFixtureParameters& Command)
	{
		Hold(Held.Pan, Command.Pan, -WidestPan, WidestPan);
		Hold(Held.Tilt, Command.Tilt, 0.0, WidestTilt);
		Hold(Held.Dimmer, Command.Dimmer, 0.0, 1.0);
		Hold(Held.Color, Command.Color);
		Hold(Held.Zoom, Command.Zoom, 0.0, WidestZoom);
		Hold(Held.Shutter, Command.Shutter, 0.0, 1.0);
	}

	void Hold(FPerihelionTrussParameters& Held, const FPerihelionTrussParameters& Command)
	{
		Hold(Held.Height, Command.Height, 0.0, HighestTruss);
		Hold(Held.Tilt, Command.Tilt, -SteepestTruss, SteepestTruss);
		Hold(Held.Travel, Command.Travel, 0.0, 1.0);
	}

	void Hold(FPerihelionLaserParameters& Held, const FPerihelionLaserParameters& Command)
	{
		Hold(Held.Pattern, Command.Pattern);
		Hold(Held.Phase, Command.Phase);
		Hold(Held.Color, Command.Color);
		Hold(Held.Level, Command.Level, 0.0, 1.0);
		Hold(Held.bIsCued, Command.bIsCued);
		Hold(Held.CueLevel, Command.CueLevel, 0.0, 1.0);
		Hold(Held.Cue, Command.Cue);
		Hold(Held.CuePhase, Command.CuePhase);
	}

	bool IsHeld(const FPerihelionShowParameters& Held)
	{
		const auto& [Clock, Palette, Cue, Screens, Effects, bAreBafflesFlownIn] = Held;
		const auto& [Seconds, Tempo, Beat, Pulse, Bar, Phrase, PhraseBeat, Act] = Clock;
		const auto& [Primary, Secondary] = Palette;
		const auto& [AnswerCue, CueLevel, CueBeat] = Cue;
		const auto& [Focus, Motif, BackdropLevel, Laser, Gel] = AnswerCue;
		const auto& [Look, ScreenMotif, MotifLevel, ScreenBackdropLevel] = Screens;
		const auto& [Flames, Sparks, FlameLevel, Jets, JetMask] = Effects;

		return Seconds || Tempo || Beat || Pulse || Bar || Phrase || PhraseBeat || Act || Primary || Secondary || Focus || Motif || BackdropLevel || Laser || Gel || CueLevel || CueBeat || Look || ScreenMotif || MotifLevel || ScreenBackdropLevel ||
			   IsHeld(Flames) || IsHeld(Sparks) || FlameLevel || IsHeld(Jets) || JetMask || bAreBafflesFlownIn;
	}

	bool IsHeld(const FPerihelionFixtureParameters& Held)
	{
		const auto& [Pan, Tilt, Dimmer, Color, Zoom, Shutter] = Held;

		return Pan || Tilt || Dimmer || Color || Zoom || Shutter;
	}

	bool IsHeld(const FPerihelionTrussParameters& Held)
	{
		const auto& [Height, Tilt, Travel] = Held;

		return Height || Tilt || Travel;
	}

	bool IsHeld(const FPerihelionLaserParameters& Held)
	{
		const auto& [Pattern, Phase, Color, Level, bIsCued, CueLevel, Cue, CuePhase] = Held;

		return Pattern || Phase || Color || Level || bIsCued || CueLevel || Cue || CuePhase;
	}

	void LayOver(const FPerihelionShowParameters& Held, FShowState& State)
	{
		// Whether the solo set shows is the View's, which the desk sets before this.
		[[maybe_unused]] auto& [Clock, Palette, Cue, Screens, Effects, bAreBafflesFlownIn, bIsSolo] = State;

		auto& [Seconds, Tempo, Beat, Pulse, Bar, Phrase, PhraseBeat, Act] = Clock;
		Lay(Held.Clock.Seconds, Seconds);
		Lay(Held.Clock.Tempo, Tempo);
		Lay(Held.Clock.Beat, Beat);
		Lay(Held.Clock.Pulse, Pulse);
		Lay(Held.Clock.Bar, Bar);
		Lay(Held.Clock.Phrase, Phrase);
		Lay(Held.Clock.PhraseBeat, PhraseBeat);
		Lay(Held.Clock.Act, Act);

		auto& [Primary, Secondary] = Palette;
		Lay(Held.Palette.Primary, Primary);
		Lay(Held.Palette.Secondary, Secondary);

		auto& [AnswerCue, CueLevel, CueBeat] = Cue;
		auto& [Focus, CueMotif, CueBackdropLevel, Laser, Gel] = AnswerCue;
		Lay(Held.Cue.Cue.Focus, Focus);
		Lay(Held.Cue.Cue.Motif, CueMotif);
		Lay(Held.Cue.Cue.BackdropLevel, CueBackdropLevel);
		Lay(Held.Cue.Cue.Laser, Laser);
		Lay(Held.Cue.Cue.Gel, Gel);
		Lay(Held.Cue.Level, CueLevel);
		Lay(Held.Cue.Beat, CueBeat);

		auto& [Look, Motif, MotifLevel, BackdropLevel] = Screens;
		Lay(Held.Screens.Look, Look);
		Lay(Held.Screens.Motif, Motif);
		Lay(Held.Screens.MotifLevel, MotifLevel);
		Lay(Held.Screens.BackdropLevel, BackdropLevel);

		auto& [Flames, Sparks, FlameLevel, Jets, JetMask] = Effects;
		LayOver(Held.Effects.Flames, Flames, Seconds);
		LayOver(Held.Effects.Sparks, Sparks, Seconds);
		Lay(Held.Effects.FlameLevel, FlameLevel);
		LayOver(Held.Effects.Jets, Jets, Seconds);
		Lay(Held.Effects.JetMask, JetMask);

		Lay(Held.bAreBafflesFlownIn, bAreBafflesFlownIn);
	}

	void LayOver(const FPerihelionFixtureParameters& Held, FFixtureState& Fixture)
	{
		auto& [Pan, Tilt, Dimmer, Color, Zoom, Shutter] = Fixture;
		Lay(Held.Pan, Pan);
		Lay(Held.Tilt, Tilt);
		Lay(Held.Dimmer, Dimmer);
		Lay(Held.Color, Color);
		Lay(Held.Zoom, Zoom);
		Lay(Held.Shutter, Shutter);
	}

	void LayOver(const FPerihelionTrussParameters& Held, FTrussState& Truss)
	{
		auto& [Height, Tilt, Travel] = Truss;
		Lay(Held.Height, Height);
		Lay(Held.Tilt, Tilt);
		Lay(Held.Travel, Travel);
	}

	void LayOver(const FPerihelionLaserParameters& Held, FLaserState& Laser)
	{
		auto& [Pattern, Phase, Color, Level, bIsCued, CueLevel, Cue, CuePhase] = Laser;
		Lay(Held.Pattern, Pattern);
		Lay(Held.Phase, Phase);
		Lay(Held.Color, Color);
		Lay(Held.Level, Level);
		Lay(Held.bIsCued, bIsCued);
		Lay(Held.CueLevel, CueLevel);
		Lay(Held.Cue, Cue);
		Lay(Held.CuePhase, CuePhase);
	}
}
