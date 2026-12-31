#include "Stage/Mirrors.h"

#include "EffectDevices.h"
#include "PerihelionFixtureGroup.h"
#include "PerihelionLaserBank.h"
#include "PerihelionScreenUse.h"
#include "RigLayout.h"
#include "Score.h"
#include "ScreenContent.h"

namespace Perihelion::Mirrors
{
	namespace
	{
		/**
		 * Whether an enumerator of a mirror enum has the value of the model's enumerator of the same name.
		 */
		template <typename TMirror, typename TModel> constexpr bool IsSame(const TMirror Mirror, const TModel Model)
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
		static_assert(IsSame(EPerihelionLaserPattern::Line, ELaserPattern::Line) && IsSame(EPerihelionLaserPattern::Circle, ELaserPattern::Circle), "EPerihelionLaserPattern mirrors ELaserPattern.");
		static_assert(IsSame(EPerihelionFixtureGroup::Apron, EFixtureGroup::Apron) && IsSame(EPerihelionFixtureGroup::RearTruss, EFixtureGroup::RearTruss) && IsSame(EPerihelionFixtureGroup::Rails, EFixtureGroup::Rails) &&
						  IsSame(EPerihelionFixtureGroup::Ladders, EFixtureGroup::Ladders) && IsSame(EPerihelionFixtureGroup::BackRow, EFixtureGroup::BackRow) && IsSame(EPerihelionFixtureGroup::FlownFront, EFixtureGroup::FlownFront) &&
						  IsSame(EPerihelionFixtureGroup::FlownSecond, EFixtureGroup::FlownSecond) && IsSame(EPerihelionFixtureGroup::FlownThird, EFixtureGroup::FlownThird) && IsSame(EPerihelionFixtureGroup::FlownRear, EFixtureGroup::FlownRear) &&
						  IsSame(EPerihelionFixtureGroup::GapColumns, EFixtureGroup::GapColumns) && static_cast<int32>(EFixtureGroup::GapColumns) + 1 == FixtureGroupCount,
			"EPerihelionFixtureGroup mirrors EFixtureGroup.");
		static_assert(IsSame(EPerihelionLaserBank::Low, ELaserBank::Low) && IsSame(EPerihelionLaserBank::Wing, ELaserBank::Wing) && IsSame(EPerihelionLaserBank::Upper, ELaserBank::Upper) && IsSame(EPerihelionLaserBank::Gaps, ELaserBank::Gaps) &&
						  static_cast<int32>(ELaserBank::Gaps) + 1 == LaserBankCount,
			"EPerihelionLaserBank mirrors ELaserBank.");
		static_assert(IsSame(EPerihelionShutterMode::Steady, EShutterMode::Steady) && IsSame(EPerihelionShutterMode::Strobe, EShutterMode::Strobe) && IsSame(EPerihelionShutterMode::RandomStrobe, EShutterMode::RandomStrobe) &&
						  IsSame(EPerihelionShutterMode::PulseClose, EShutterMode::PulseClose) && IsSame(EPerihelionShutterMode::PulseOpen, EShutterMode::PulseOpen),
			"EPerihelionShutterMode mirrors EShutterMode.");
		static_assert(IsSame(EPerihelionStrobeMode::Steady, EStrobeMode::Steady) && IsSame(EPerihelionStrobeMode::Flash, EStrobeMode::Flash) && IsSame(EPerihelionStrobeMode::Sparkle, EStrobeMode::Sparkle), "EPerihelionStrobeMode mirrors EStrobeMode.");
		static_assert(IsSame(EPerihelionPixelLineSource::Plain, EPixelLineSource::Plain) && IsSame(EPerihelionPixelLineSource::Wave, EPixelLineSource::Wave) && IsSame(EPerihelionPixelLineSource::Runner, EPixelLineSource::Runner) &&
						  IsSame(EPerihelionPixelLineSource::Screens, EPixelLineSource::Screens),
			"EPerihelionPixelLineSource mirrors EPixelLineSource.");
		static_assert(IsSame(EPerihelionScreenGenerator::Lines, EScreenGenerator::Lines) && IsSame(EPerihelionScreenGenerator::Chevrons, EScreenGenerator::Chevrons) && IsSame(EPerihelionScreenGenerator::Rings, EScreenGenerator::Rings) &&
						  IsSame(EPerihelionScreenGenerator::Frames, EScreenGenerator::Frames) && IsSame(EPerihelionScreenGenerator::Polygon, EScreenGenerator::Polygon) && IsSame(EPerihelionScreenGenerator::Wires, EScreenGenerator::Wires) &&
						  IsSame(EPerihelionScreenGenerator::Gradient, EScreenGenerator::Gradient) && IsSame(EPerihelionScreenGenerator::Plasma, EScreenGenerator::Plasma) && IsSame(EPerihelionScreenGenerator::Aurora, EScreenGenerator::Aurora) &&
						  IsSame(EPerihelionScreenGenerator::Sweep, EScreenGenerator::Sweep) && IsSame(EPerihelionScreenGenerator::Smoke, EScreenGenerator::Smoke) && IsSame(EPerihelionScreenGenerator::Liquid, EScreenGenerator::Liquid) &&
						  IsSame(EPerihelionScreenGenerator::Filaments, EScreenGenerator::Filaments) && IsSame(EPerihelionScreenGenerator::Corona, EScreenGenerator::Corona) && IsSame(EPerihelionScreenGenerator::Cells, EScreenGenerator::Cells) &&
						  IsSame(EPerihelionScreenGenerator::Starfield, EScreenGenerator::Starfield) && IsSame(EPerihelionScreenGenerator::Embers, EScreenGenerator::Embers) && IsSame(EPerihelionScreenGenerator::Rain, EScreenGenerator::Rain) &&
						  IsSame(EPerihelionScreenGenerator::Burst, EScreenGenerator::Burst) && IsSame(EPerihelionScreenGenerator::Tunnel, EScreenGenerator::Tunnel) && IsSame(EPerihelionScreenGenerator::FloorGrid, EScreenGenerator::FloorGrid) &&
						  IsSame(EPerihelionScreenGenerator::Corridor, EScreenGenerator::Corridor) && IsSame(EPerihelionScreenGenerator::Columns, EScreenGenerator::Columns) && IsSame(EPerihelionScreenGenerator::Patchwork, EScreenGenerator::Patchwork) &&
						  IsSame(EPerihelionScreenGenerator::Stripes, EScreenGenerator::Stripes) && IsSame(EPerihelionScreenGenerator::Truchet, EScreenGenerator::Truchet) && IsSame(EPerihelionScreenGenerator::Dots, EScreenGenerator::Dots) &&
						  IsSame(EPerihelionScreenGenerator::Vortex, EScreenGenerator::Vortex) && IsSame(EPerihelionScreenGenerator::Scanner, EScreenGenerator::Scanner) && IsSame(EPerihelionScreenGenerator::Barcode, EScreenGenerator::Barcode) &&
						  IsSame(EPerihelionScreenGenerator::Static, EScreenGenerator::Static) && IsSame(EPerihelionScreenGenerator::Flash, EScreenGenerator::Flash) && IsSame(EPerihelionScreenGenerator::PanelChase, EScreenGenerator::PanelChase) &&
						  IsSame(EPerihelionScreenGenerator::Blinders, EScreenGenerator::Blinders) && IsSame(EPerihelionScreenGenerator::Waveform, EScreenGenerator::Waveform) && IsSame(EPerihelionScreenGenerator::Beams, EScreenGenerator::Beams) &&
						  IsSame(EPerihelionScreenGenerator::Horizon, EScreenGenerator::Horizon) && IsSame(EPerihelionScreenGenerator::Drawing, EScreenGenerator::Drawing),
			"EPerihelionScreenGenerator mirrors EScreenGenerator.");
		static_assert(IsSame(EPerihelionScreenDrawingPaint::Own, EScreenDrawingPaint::Own) && IsSame(EPerihelionScreenDrawingPaint::Palette, EScreenDrawingPaint::Palette) && IsSame(EPerihelionScreenDrawingPaint::Luminance, EScreenDrawingPaint::Luminance),
			"EPerihelionScreenDrawingPaint mirrors EScreenDrawingPaint.");
		static_assert(IsSame(EPerihelionScreenDrawOrder::Together, EScreenDrawOrder::Together) && IsSame(EPerihelionScreenDrawOrder::InTurn, EScreenDrawOrder::InTurn), "EPerihelionScreenDrawOrder mirrors EScreenDrawOrder.");
		static_assert(IsSame(EPerihelionScreenReveal::Across, EScreenReveal::Across) && IsSame(EPerihelionScreenReveal::FromCentre, EScreenReveal::FromCentre), "EPerihelionScreenReveal mirrors EScreenReveal.");
		static_assert(IsSame(EPerihelionScreenBlend::Add, EScreenBlend::Add) && IsSame(EPerihelionScreenBlend::Normal, EScreenBlend::Normal) && IsSame(EPerihelionScreenBlend::Max, EScreenBlend::Max) &&
						  IsSame(EPerihelionScreenBlend::Subtract, EScreenBlend::Subtract) && IsSame(EPerihelionScreenBlend::Multiply, EScreenBlend::Multiply) && IsSame(EPerihelionScreenBlend::Screen, EScreenBlend::Screen) &&
						  IsSame(EPerihelionScreenBlend::Mask, EScreenBlend::Mask),
			"EPerihelionScreenBlend mirrors EScreenBlend.");
		static_assert(IsSame(EPerihelionScreenDirection::Forward, EScreenDirection::Forward) && IsSame(EPerihelionScreenDirection::Backward, EScreenDirection::Backward) && IsSame(EPerihelionScreenDirection::Alternate, EScreenDirection::Alternate),
			"EPerihelionScreenDirection mirrors EScreenDirection.");
		static_assert(
			IsSame(EPerihelionScreenCurve::Linear, EScreenCurve::Linear) && IsSame(EPerihelionScreenCurve::Sine, EScreenCurve::Sine) && IsSame(EPerihelionScreenCurve::Snap, EScreenCurve::Snap) && IsSame(EPerihelionScreenCurve::Swing, EScreenCurve::Swing),
			"EPerihelionScreenCurve mirrors EScreenCurve.");
		static_assert(IsSame(EPerihelionScreenEffectKind::Pixelate, EScreenEffect::Pixelate) && IsSame(EPerihelionScreenEffectKind::Twirl, EScreenEffect::Twirl) && IsSame(EPerihelionScreenEffectKind::Warp, EScreenEffect::Warp) &&
						  IsSame(EPerihelionScreenEffectKind::Glitch, EScreenEffect::Glitch) && IsSame(EPerihelionScreenEffectKind::ZoomPulse, EScreenEffect::ZoomPulse) && IsSame(EPerihelionScreenEffectKind::HueShift, EScreenEffect::HueShift) &&
						  IsSame(EPerihelionScreenEffectKind::Threshold, EScreenEffect::Threshold) && IsSame(EPerihelionScreenEffectKind::Posterise, EScreenEffect::Posterise) && IsSame(EPerihelionScreenEffectKind::Invert, EScreenEffect::Invert) &&
						  IsSame(EPerihelionScreenEffectKind::Strobe, EScreenEffect::Strobe) && IsSame(EPerihelionScreenEffectKind::Echo, EScreenEffect::Echo) && IsSame(EPerihelionScreenEffectKind::Split, EScreenEffect::Split),
			"EPerihelionScreenEffectKind mirrors EScreenEffect.");
		static_assert(IsSame(EPerihelionScreenFrame::Canvas, EScreenFrame::Canvas) && IsSame(EPerihelionScreenFrame::Panel, EScreenFrame::Panel), "EPerihelionScreenFrame mirrors EScreenFrame.");
		static_assert(IsSame(EPerihelionScreenFit::Fill, EScreenFit::Fill) && IsSame(EPerihelionScreenFit::Fit, EScreenFit::Fit) && IsSame(EPerihelionScreenFit::Stretch, EScreenFit::Stretch) && IsSame(EPerihelionScreenFit::Repeat, EScreenFit::Repeat) &&
						  IsSame(EPerihelionScreenFit::Mirror, EScreenFit::Mirror),
			"EPerihelionScreenFit mirrors EScreenFit.");
		static_assert(IsSame(EPerihelionScreenCrossingKind::Cut, EScreenCrossing::Cut) && IsSame(EPerihelionScreenCrossingKind::Cross, EScreenCrossing::Cross) && IsSame(EPerihelionScreenCrossingKind::Dip, EScreenCrossing::Dip) &&
						  IsSame(EPerihelionScreenCrossingKind::Wipe, EScreenCrossing::Wipe) && IsSame(EPerihelionScreenCrossingKind::Iris, EScreenCrossing::Iris),
			"EPerihelionScreenCrossingKind mirrors EScreenCrossing.");
		static_assert(IsSame(EPerihelionPrism::None, EPrism::None) && IsSame(EPerihelionPrism::Circular, EPrism::Circular) && IsSame(EPerihelionPrism::Linear, EPrism::Linear), "EPerihelionPrism mirrors EPrism.");

		/**
		 * Holds a value where the command sets it.
		 */
		template <typename TValue> void Hold(TOptional<TValue>& Held, const TOptional<TValue>& Value)
		{
			if (Value.IsSet())
			{
				Held = Value;
			}
		}

		/**
		 * Gives a held colour that follows a removed preset the colour that had last.
		 */
		void HardenColor(TOptional<FPerihelionColor>& Held, const FPerihelionColorPreset& Removed)
		{
			if (Held)
			{
				FColorPresets::Harden(*Held, Removed);
			}
		}

		/**
		 * Writes a held value over the model's field, an enumerator as the model's enumerator of the same name.
		 */
		template <typename TMirror, typename TModel> void Lay(const TOptional<TMirror>& Held, TModel& Field)
		{
			if (Held.IsSet())
			{
				Field = static_cast<TModel>(Held.GetValue());
			}
		}

		/**
		 * Writes what a held colour is now over the model's.
		 */
		void LayColor(const TOptional<FPerihelionColor>& Held, const FColorPresets& Presets, const FShowPalette& Palette, FLinearColor& Field)
		{
			if (Held)
			{
				Field = Presets.ColorOf(*Held, Palette);
			}
		}

		/**
		 * Holds the fields a command sets on an effect's firing.
		 */
		void Hold(FPerihelionEffectCueParameters& Held, const FPerihelionEffectCueParameters& Command)
		{
			Hold(Held.bIsRunning, Command.bIsRunning);
			Hold(Held.StartSeconds, Command.StartSeconds);
			Hold(Held.DurationSeconds, Command.DurationSeconds);
			Hold(Held.Elapsed, Command.Elapsed);
		}

		/**
		 * Whether any field of an effect's firing is held.
		 */
		bool IsHeld(const FPerihelionEffectCueParameters& Held)
		{
			const auto& [bIsRunning, StartSeconds, DurationSeconds, Elapsed] = Held;

			return bIsRunning || StartSeconds || DurationSeconds || Elapsed;
		}

		/**
		 * Writes a held effect over playback's; one fired at a held
		 * start runs from it on the show time, as long as it lasts.
		 */
		void LayOver(const FPerihelionEffectCueParameters& Held, FEffectCue& Effect, const double ShowSeconds)
		{
			[[maybe_unused]] const auto& [bIsRunning, StartSeconds, DurationSeconds, Elapsed] = Effect;
			Lay(Held.StartSeconds, Effect.StartSeconds);
			Lay(Held.DurationSeconds, Effect.DurationSeconds);

			if (Held.StartSeconds.IsSet())
			{
				const double SinceStart = ShowSeconds - Effect.StartSeconds;
				Effect.Elapsed = SinceStart;
				Effect.bIsRunning = SinceStart >= 0.0 && SinceStart < Effect.DurationSeconds;
			}

			Lay(Held.Elapsed, Effect.Elapsed);
			Lay(Held.bIsRunning, Effect.bIsRunning);
		}
	}

	void Hold(FPerihelionShowParameters& Held, const FPerihelionShowParameters& Command)
	{
		Hold(Held.Clock.Seconds, Command.Clock.Seconds);
		Hold(Held.Clock.Tempo, Command.Clock.Tempo);
		Hold(Held.Clock.Beat, Command.Clock.Beat);
		Hold(Held.Clock.Pulse, Command.Clock.Pulse);
		Hold(Held.Clock.Bar, Command.Clock.Bar);
		Hold(Held.Clock.Phrase, Command.Clock.Phrase);
		Hold(Held.Clock.PhraseBeat, Command.Clock.PhraseBeat);
		Hold(Held.Clock.Act, Command.Clock.Act);

		Hold(Held.Palette.Primary, Command.Palette.Primary);
		Hold(Held.Palette.Secondary, Command.Palette.Secondary);

		Hold(Held.Cue.Cue.Focus, Command.Cue.Cue.Focus);
		Hold(Held.Cue.Cue.Motif, Command.Cue.Cue.Motif);
		Hold(Held.Cue.Cue.BackdropLevel, Command.Cue.Cue.BackdropLevel);
		Hold(Held.Cue.Cue.Laser, Command.Cue.Cue.Laser);
		Hold(Held.Cue.Cue.Gel, Command.Cue.Cue.Gel);
		Hold(Held.Cue.Level, Command.Cue.Level);
		Hold(Held.Cue.Beat, Command.Cue.Beat);

		Hold(Held.Screens.Look, Command.Screens.Look);
		Hold(Held.Screens.Motif, Command.Screens.Motif);
		Hold(Held.Screens.MotifLevel, Command.Screens.MotifLevel);
		Hold(Held.Screens.BackdropLevel, Command.Screens.BackdropLevel);
		Hold(Held.Screens.WallLevel, Command.Screens.WallLevel);
		Hold(Held.Screens.Primary, Command.Screens.Primary);
		Hold(Held.Screens.Secondary, Command.Screens.Secondary);

		Hold(Held.Effects.Flames, Command.Effects.Flames);
		Hold(Held.Effects.Sparks, Command.Effects.Sparks);
		Hold(Held.Effects.FlameLevel, Command.Effects.FlameLevel);
		Hold(Held.Effects.Jets, Command.Effects.Jets);
		Hold(Held.Effects.JetMask, Command.Effects.JetMask);
		Hold(Held.Effects.SmokeColumns, Command.Effects.SmokeColumns);
		Hold(Held.Effects.SmokeBed, Command.Effects.SmokeBed);
		Hold(Held.Effects.Confetti, Command.Effects.Confetti);
		Hold(Held.Effects.ConfettiPieces, Command.Effects.ConfettiPieces);

		Hold(Held.bAreBafflesFlownIn, Command.bAreBafflesFlownIn);
	}

	void Hold(FPerihelionTrussParameters& Held, const FPerihelionTrussParameters& Command)
	{
		Hold(Held.Height, Command.Height);
		Hold(Held.Tilt, Command.Tilt);
		Hold(Held.Travel, Command.Travel);
	}

	void Hold(FPerihelionStrobeParameters& Held, const FPerihelionStrobeParameters& Command)
	{
		Hold(Held.Intensity, Command.Intensity);
		Hold(Held.Plates, Command.Plates);
		Hold(Held.Color, Command.Color);
		Hold(Held.Segments, Command.Segments);
		Hold(Held.Mode, Command.Mode);
		Hold(Held.Rate, Command.Rate);
		Hold(Held.FlashSeconds, Command.FlashSeconds);
		Hold(Held.TailSeconds, Command.TailSeconds);
		Hold(Held.SpreadAlong, Command.SpreadAlong);
		Hold(Held.SpreadAcross, Command.SpreadAcross);
		Hold(Held.Density, Command.Density);
	}

	void Hold(FPerihelionPixelLineParameters& Held, const FPerihelionPixelLineParameters& Command)
	{
		Hold(Held.Level, Command.Level);
		Hold(Held.Color, Command.Color);
		Hold(Held.SecondColor, Command.SecondColor);
		Hold(Held.Source, Command.Source);
		Hold(Held.Length, Command.Length);
		Hold(Held.Spacing, Command.Spacing);
		Hold(Held.Speed, Command.Speed);
		Hold(Held.Tail, Command.Tail);
	}

	void Harden(FPerihelionShowParameters& Held, const FPerihelionColorPreset& Removed)
	{
		HardenColor(Held.Palette.Primary, Removed);
		HardenColor(Held.Palette.Secondary, Removed);
		HardenColor(Held.Cue.Cue.Gel, Removed);
		HardenColor(Held.Screens.Primary, Removed);
		HardenColor(Held.Screens.Secondary, Removed);
	}

	void Harden(FPerihelionStrobeParameters& Held, const FPerihelionColorPreset& Removed)
	{
		HardenColor(Held.Color, Removed);
	}

	void Harden(FPerihelionPixelLineParameters& Held, const FPerihelionColorPreset& Removed)
	{
		HardenColor(Held.Color, Removed);
		HardenColor(Held.SecondColor, Removed);
	}

	bool IsHeld(const FPerihelionShowParameters& Held)
	{
		const auto& [Clock, Palette, Cue, Screens, Effects, bAreBafflesFlownIn] = Held;
		const auto& [Seconds, Tempo, Beat, Pulse, Bar, Phrase, PhraseBeat, Act] = Clock;
		const auto& [Primary, Secondary] = Palette;
		const auto& [AnswerCue, CueLevel, CueBeat] = Cue;
		const auto& [Focus, Motif, BackdropLevel, Laser, Gel] = AnswerCue;
		const auto& [Look, ScreenMotif, MotifLevel, ScreenBackdropLevel, WallLevel, ScreenPrimary, ScreenSecondary] = Screens;
		const auto& [Flames, Sparks, FlameLevel, Jets, JetMask, SmokeColumns, SmokeBed, Confetti, ConfettiPieces] = Effects;

		return Seconds || Tempo || Beat || Pulse || Bar || Phrase || PhraseBeat || Act || Primary || Secondary || Focus || Motif || BackdropLevel || Laser || Gel || CueLevel || CueBeat || Look || ScreenMotif || MotifLevel || ScreenBackdropLevel || WallLevel ||
			   ScreenPrimary || ScreenSecondary || IsHeld(Flames) || IsHeld(Sparks) || FlameLevel || IsHeld(Jets) || JetMask || IsHeld(SmokeColumns) || IsHeld(SmokeBed) || IsHeld(Confetti) || ConfettiPieces || bAreBafflesFlownIn;
	}

	bool IsHeld(const FPerihelionTrussParameters& Held)
	{
		const auto& [Height, Tilt, Travel] = Held;

		return Height || Tilt || Travel;
	}

	bool IsHeld(const FPerihelionStrobeParameters& Held)
	{
		const auto& [Intensity, Plates, Color, Segments, Mode, Rate, FlashSeconds, TailSeconds, SpreadAlong, SpreadAcross, Density] = Held;

		return Intensity || Plates || Color || Segments || Mode || Rate || FlashSeconds || TailSeconds || SpreadAlong || SpreadAcross || Density;
	}

	bool IsHeld(const FPerihelionPixelLineParameters& Held)
	{
		const auto& [Level, Color, SecondColor, Source, Length, Spacing, Speed, Tail] = Held;

		return Level || Color || SecondColor || Source || Length || Spacing || Speed || Tail;
	}

	void LayOver(const FPerihelionShowParameters& Held, const FColorPresets& Presets, FShowState& State)
	{
		// Each mirror is written to the model's field of its own name. The bindings only
		// count the model's fields, so one added or removed stops the build here; whether the
		// act and the cue are held follows from what the programmer holds of them, below.
		[[maybe_unused]] const auto& [ClockField, PaletteField, CueField, ScreensField, EffectsField, BafflesField, ActHeldField, RoofBeatField, OpeningField, SourceField, ProgrammableField] = State;
		[[maybe_unused]] const auto& [Seconds, Tempo, Beat, Pulse, Bar, Phrase, PhraseBeat, Act] = State.Clock;
		[[maybe_unused]] const auto& [Primary, Secondary] = State.Palette;
		[[maybe_unused]] const auto& [AnswerCue, CueLevel, CueBeat, CueMarked] = State.Cue;
		[[maybe_unused]] const auto& [Focus, CueMotif, CueBackdropLevel, Laser, Gel] = State.Cue.Cue;
		[[maybe_unused]] const auto& [Look, NextLook, ActCross, Motif, MotifLevel, BackdropLevel, WallLevel, ScreenPrimary, ScreenSecondary, OpeningBeat, OpeningName] = State.Screens;
		[[maybe_unused]] const auto& [Flames, Sparks, FlameLevel, Jets, JetMask, SmokeColumns, SmokeBed, Confetti, ConfettiPieces, Devices] = State.Effects;

		Lay(Held.Clock.Seconds, State.Clock.Seconds);
		Lay(Held.Clock.Tempo, State.Clock.Tempo);
		Lay(Held.Clock.Beat, State.Clock.Beat);
		Lay(Held.Clock.Pulse, State.Clock.Pulse);
		Lay(Held.Clock.Bar, State.Clock.Bar);
		Lay(Held.Clock.Phrase, State.Clock.Phrase);
		Lay(Held.Clock.PhraseBeat, State.Clock.PhraseBeat);
		Lay(Held.Clock.Act, State.Clock.Act);
		// An act held without its beat has no last bar to cross into the next over.
		State.bIsActHeld = Held.Clock.Act.IsSet() && !Held.Clock.Beat.IsSet();

		// The palette is what the key and the accent are, so within it the two names mean playback's own.
		const FShowPalette Playback = State.Palette;
		LayColor(Held.Palette.Primary, Presets, Playback, State.Palette.Primary);
		LayColor(Held.Palette.Secondary, Presets, Playback, State.Palette.Secondary);

		Lay(Held.Cue.Cue.Focus, State.Cue.Cue.Focus);
		Lay(Held.Cue.Cue.Motif, State.Cue.Cue.Motif);
		Lay(Held.Cue.Cue.BackdropLevel, State.Cue.Cue.BackdropLevel);
		Lay(Held.Cue.Cue.Laser, State.Cue.Cue.Laser);
		LayColor(Held.Cue.Cue.Gel, Presets, State.Palette, State.Cue.Cue.Gel);
		Lay(Held.Cue.Level, State.Cue.Level);
		Lay(Held.Cue.Beat, State.Cue.Beat);
		// A cue levelled by hand has no beat to be marked for.
		State.Cue.bIsMarked = State.Cue.bIsMarked && (!Held.Cue.Level.IsSet() || Held.Cue.Beat.IsSet());

		Lay(Held.Screens.Look, State.Screens.Look);
		// A look the programmer holds crosses into none.
		State.Screens.ActCross = Held.Screens.Look.IsSet() ? 0.0 : State.Screens.ActCross;
		Lay(Held.Screens.Motif, State.Screens.Motif);
		Lay(Held.Screens.MotifLevel, State.Screens.MotifLevel);
		Lay(Held.Screens.BackdropLevel, State.Screens.BackdropLevel);
		Lay(Held.Screens.WallLevel, State.Screens.WallLevel);
		State.Screens.Primary = State.Palette.Primary;
		State.Screens.Secondary = State.Palette.Secondary;
		LayColor(Held.Screens.Primary, Presets, State.Palette, State.Screens.Primary);
		LayColor(Held.Screens.Secondary, Presets, State.Palette, State.Screens.Secondary);

		LayOver(Held.Effects.Flames, State.Effects.Flames, State.Clock.Seconds);
		LayOver(Held.Effects.Sparks, State.Effects.Sparks, State.Clock.Seconds);
		State.Effects.FlameLevel = Held.Effects.Flames.StartSeconds.IsSet() ? Score::FlameLevelAt(State.Effects.Flames.Elapsed) : State.Effects.FlameLevel;
		Lay(Held.Effects.FlameLevel, State.Effects.FlameLevel);
		LayOver(Held.Effects.Jets, State.Effects.Jets, State.Clock.Seconds);
		State.Effects.JetMask = Held.Effects.Jets.StartSeconds.IsSet() ? AllJets : State.Effects.JetMask;
		Lay(Held.Effects.JetMask, State.Effects.JetMask);
		LayOver(Held.Effects.SmokeColumns, State.Effects.SmokeColumns, State.Clock.Seconds);
		LayOver(Held.Effects.SmokeBed, State.Effects.SmokeBed, State.Clock.Seconds);
		LayOver(Held.Effects.Confetti, State.Effects.Confetti, State.Clock.Seconds);
		Lay(Held.Effects.ConfettiPieces, State.Effects.ConfettiPieces);

		// The effect devices follow the cues the desk holds: the blast's jets are the
		// held mask while the jets run, and otherwise those the score's blast fired.
		if (IsHeld(Held.Effects.Flames) || IsHeld(Held.Effects.Sparks) || IsHeld(Held.Effects.Jets) || Held.Effects.FlameLevel.IsSet() || Held.Effects.JetMask.IsSet() || IsHeld(Held.Effects.SmokeColumns) || IsHeld(Held.Effects.SmokeBed) ||
			IsHeld(Held.Effects.Confetti) || Held.Effects.ConfettiPieces.IsSet())
		{
			uint8 BlastJets = State.Effects.JetMask;

			if (!State.Effects.Jets.bIsRunning)
			{
				for (int32 Jet = 0; Jet < JetCount; ++Jet)
				{
					BlastJets |= State.Effects.Devices.Co2Jets[Jet].Shot.bHasFired ? static_cast<uint8>(1 << Jet) : 0;
				}
			}

			State.Effects.Devices = EffectDevices::Program(State.Effects, BlastJets);
		}

		// Flown in or out, the baffles are asked for whole: the desk's hoists take them there.
		if (Held.bAreBafflesFlownIn.IsSet())
		{
			State.BafflesDown = *Held.bAreBafflesFlownIn ? 1.0 : 0.0;
		}
	}

	void LayOver(const FPerihelionTrussParameters& Held, FTrussState& Truss)
	{
		[[maybe_unused]] const auto& [Height, Tilt, Travel] = Truss;
		Lay(Held.Height, Truss.Height);
		Lay(Held.Tilt, Truss.Tilt);
		Lay(Held.Travel, Truss.Travel);
	}

	void LayOver(const FPerihelionStrobeParameters& Held, const FColorPresets& Presets, const FShowPalette& Palette, FStrobeState& Strobe)
	{
		// Three are the desk's: how long a beat lasts, how long the
		// flashes have run, and what the limit on flicker lets pass.
		[[maybe_unused]] const auto& [Intensity, Plates, Color, Segments, Mode, Rate, FlashSeconds, TailSeconds, SpreadAlong, SpreadAcross, BeatSeconds, Density, SinceStart, Flashed] = Strobe;

		Lay(Held.Intensity, Strobe.Intensity);
		Lay(Held.Plates, Strobe.Plates);
		LayColor(Held.Color, Presets, Palette, Strobe.Color);
		Lay(Held.Segments, Strobe.Segments);
		Lay(Held.Mode, Strobe.Mode);
		Lay(Held.Rate, Strobe.Rate);
		Lay(Held.FlashSeconds, Strobe.FlashSeconds);
		Lay(Held.TailSeconds, Strobe.TailSeconds);
		Lay(Held.SpreadAlong, Strobe.SpreadAlong);
		Lay(Held.SpreadAcross, Strobe.SpreadAcross);
		Lay(Held.Density, Strobe.Density);
	}

	void LayOver(const FPerihelionPixelLineParameters& Held, const FColorPresets& Presets, const FShowPalette& Palette, FPixelTubeState& Tube)
	{
		// The last two are the desk's: how long what travels has, and what the limit on flicker lets pass.
		[[maybe_unused]] const auto& [Level, Color, SecondColor, Source, Length, Spacing, Speed, Tail, SinceStart, Passed] = Tube;

		Lay(Held.Level, Tube.Level);
		LayColor(Held.Color, Presets, Palette, Tube.Color);
		LayColor(Held.SecondColor, Presets, Palette, Tube.SecondColor);
		Lay(Held.Source, Tube.Source);
		Lay(Held.Length, Tube.Length);
		Lay(Held.Spacing, Tube.Spacing);
		Lay(Held.Speed, Tube.Speed);
		Lay(Held.Tail, Tube.Tail);
	}
}
