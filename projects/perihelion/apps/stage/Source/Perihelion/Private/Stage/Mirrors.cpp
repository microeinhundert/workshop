#include "Stage/Mirrors.h"

#include "Concepts/SameAs.h"
#include "Templates/Tuple.h"

#include "EffectDevices.h"
#include "PerihelionFixtureGroup.h"
#include "PerihelionLaserBank.h"
#include "PerihelionScreenUse.h"
#include "RigLayout.h"
#include "Score/EffectCues.h"
#include "Score/Music.h"
#include "Score/PlaybackSource.h"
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

		/**
		 * Whether an enumerator of a mirror enum is the last of the model's
		 * enum, whose enumerators end at a count: the mirror then lacks none.
		 */
		template <typename TMirror, typename TCount> constexpr bool IsLast(const TMirror Mirror, const TCount Count)
		{
			return static_cast<int32>(Mirror) + 1 == static_cast<int32>(Count);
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
						  IsSame(EPerihelionFixtureGroup::GapColumns, EFixtureGroup::GapColumns) && IsLast(EPerihelionFixtureGroup::GapColumns, EFixtureGroup::Count),
			"EPerihelionFixtureGroup mirrors EFixtureGroup.");
		static_assert(IsSame(EPerihelionLaserBank::Low, ELaserBank::Low) && IsSame(EPerihelionLaserBank::Wing, ELaserBank::Wing) && IsSame(EPerihelionLaserBank::Upper, ELaserBank::Upper) && IsSame(EPerihelionLaserBank::Gaps, ELaserBank::Gaps) &&
						  IsLast(EPerihelionLaserBank::Gaps, ELaserBank::Count),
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
						  IsSame(EPerihelionScreenGenerator::Horizon, EScreenGenerator::Horizon) && IsSame(EPerihelionScreenGenerator::Drawing, EScreenGenerator::Drawing) && IsLast(EPerihelionScreenGenerator::Drawing, ProgrammedGeneratorCount),
			"EPerihelionScreenGenerator mirrors EScreenGenerator.");
		static_assert(IsSame(EPerihelionScreenDrawingPaint::Own, EScreenDrawingPaint::Own) && IsSame(EPerihelionScreenDrawingPaint::Palette, EScreenDrawingPaint::Palette) && IsSame(EPerihelionScreenDrawingPaint::Luminance, EScreenDrawingPaint::Luminance),
			"EPerihelionScreenDrawingPaint mirrors EScreenDrawingPaint.");
		static_assert(IsSame(EPerihelionScreenDrawOrder::Together, EScreenDrawOrder::Together) && IsSame(EPerihelionScreenDrawOrder::InTurn, EScreenDrawOrder::InTurn), "EPerihelionScreenDrawOrder mirrors EScreenDrawOrder.");
		static_assert(IsSame(EPerihelionScreenReveal::Across, EScreenReveal::Across) && IsSame(EPerihelionScreenReveal::FromCentre, EScreenReveal::FromCentre), "EPerihelionScreenReveal mirrors EScreenReveal.");
		static_assert(IsSame(EPerihelionScreenBlend::Add, EScreenBlend::Add) && IsSame(EPerihelionScreenBlend::Normal, EScreenBlend::Normal) && IsSame(EPerihelionScreenBlend::Max, EScreenBlend::Max) &&
						  IsSame(EPerihelionScreenBlend::Subtract, EScreenBlend::Subtract) && IsSame(EPerihelionScreenBlend::Multiply, EScreenBlend::Multiply) && IsSame(EPerihelionScreenBlend::Screen, EScreenBlend::Screen) &&
						  IsSame(EPerihelionScreenBlend::Mask, EScreenBlend::Mask) && IsLast(EPerihelionScreenBlend::Mask, EScreenBlend::Count),
			"EPerihelionScreenBlend mirrors EScreenBlend.");
		static_assert(IsSame(EPerihelionScreenDirection::Forward, EScreenDirection::Forward) && IsSame(EPerihelionScreenDirection::Backward, EScreenDirection::Backward) && IsSame(EPerihelionScreenDirection::Alternate, EScreenDirection::Alternate),
			"EPerihelionScreenDirection mirrors EScreenDirection.");
		static_assert(
			IsSame(EPerihelionScreenCurve::Linear, EScreenCurve::Linear) && IsSame(EPerihelionScreenCurve::Sine, EScreenCurve::Sine) && IsSame(EPerihelionScreenCurve::Snap, EScreenCurve::Snap) && IsSame(EPerihelionScreenCurve::Swing, EScreenCurve::Swing),
			"EPerihelionScreenCurve mirrors EScreenCurve.");
		static_assert(IsSame(EPerihelionScreenEffectKind::Pixelate, EScreenEffect::Pixelate) && IsSame(EPerihelionScreenEffectKind::Twirl, EScreenEffect::Twirl) && IsSame(EPerihelionScreenEffectKind::Warp, EScreenEffect::Warp) &&
						  IsSame(EPerihelionScreenEffectKind::Glitch, EScreenEffect::Glitch) && IsSame(EPerihelionScreenEffectKind::ZoomPulse, EScreenEffect::ZoomPulse) && IsSame(EPerihelionScreenEffectKind::HueShift, EScreenEffect::HueShift) &&
						  IsSame(EPerihelionScreenEffectKind::Threshold, EScreenEffect::Threshold) && IsSame(EPerihelionScreenEffectKind::Posterise, EScreenEffect::Posterise) && IsSame(EPerihelionScreenEffectKind::Invert, EScreenEffect::Invert) &&
						  IsSame(EPerihelionScreenEffectKind::Strobe, EScreenEffect::Strobe) && IsSame(EPerihelionScreenEffectKind::Echo, EScreenEffect::Echo) && IsSame(EPerihelionScreenEffectKind::Split, EScreenEffect::Split) &&
						  IsLast(EPerihelionScreenEffectKind::Split, EScreenEffect::Count),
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
		 * Stands for a field of any type while the fields of a struct are counted.
		 */
		struct FAnyField
		{
			/**
			 * Never made: only whether a field takes it is asked.
			 */
			// NOLINTNEXTLINE(misc-explicit-constructor): a braced list turns it into each field's type by itself.
			template <typename TField> operator TField() const;
		};

		/**
		 * How many fields a struct has: as many as it can be made of.
		 */
		template <typename TStruct, typename... TFields> consteval int32 FieldCountOf()
		{
			if constexpr (requires { TStruct{TFields()..., FAnyField()}; })
			{
				return FieldCountOf<TStruct, TFields..., FAnyField>();
			}
			else
			{
				return sizeof...(TFields);
			}
		}

		/**
		 * The fields of held values as one tuple. A binding stops the build at
		 * a field it does not name, and the count at one it names and leaves out here.
		 */
		template <typename TParameters, typename... TFields> auto AllOf(TFields&... Fields)
		{
			static_assert(sizeof...(TFields) == FieldCountOf<TParameters>(), "Every field is among the held ones.");

			return Tie(Fields...);
		}

		/**
		 * Held values of a struct, to be read or written.
		 */
		template <typename THeld, typename TParameters>
		concept CHeld = UE::CSameAs<std::remove_const_t<THeld>, TParameters>;

		/**
		 * The fields of a clock.
		 */
		auto FieldsOf(CHeld<FPerihelionClockParameters> auto& Held)
		{
			auto& [Seconds, Tempo, Beat, Pulse, Bar, Phrase, PhraseBeat, Act] = Held;

			return AllOf<FPerihelionClockParameters>(Seconds, Tempo, Beat, Pulse, Bar, Phrase, PhraseBeat, Act);
		}

		/**
		 * The fields of a palette.
		 */
		auto FieldsOf(CHeld<FPerihelionPaletteParameters> auto& Held)
		{
			auto& [Primary, Secondary] = Held;

			return AllOf<FPerihelionPaletteParameters>(Primary, Secondary);
		}

		/**
		 * The fields of what answers a cue.
		 */
		auto FieldsOf(CHeld<FPerihelionAnswerCueParameters> auto& Held)
		{
			auto& [Focus, Motif, BackdropLevel, Laser, Gel] = Held;

			return AllOf<FPerihelionAnswerCueParameters>(Focus, Motif, BackdropLevel, Laser, Gel);
		}

		/**
		 * The fields of a cue.
		 */
		auto FieldsOf(CHeld<FPerihelionCueParameters> auto& Held)
		{
			auto& [Cue, Level, Beat] = Held;

			return AllOf<FPerihelionCueParameters>(Cue, Level, Beat);
		}

		/**
		 * The fields of the show's own pictures.
		 */
		auto FieldsOf(CHeld<FPerihelionScreenParameters> auto& Held)
		{
			auto& [Look, Motif, MotifLevel, BackdropLevel, WallLevel, Primary, Secondary] = Held;

			return AllOf<FPerihelionScreenParameters>(Look, Motif, MotifLevel, BackdropLevel, WallLevel, Primary, Secondary);
		}

		/**
		 * The fields of an effect's firing.
		 */
		auto FieldsOf(CHeld<FPerihelionEffectCueParameters> auto& Held)
		{
			auto& [bIsRunning, StartSeconds, DurationSeconds, Elapsed] = Held;

			return AllOf<FPerihelionEffectCueParameters>(bIsRunning, StartSeconds, DurationSeconds, Elapsed);
		}

		/**
		 * The fields of the effects.
		 */
		auto FieldsOf(CHeld<FPerihelionEffectsParameters> auto& Held)
		{
			auto& [Flames, Sparks, FlameLevel, Jets, JetMask, SmokeColumns, SmokeBed, Confetti, ConfettiPieces] = Held;

			return AllOf<FPerihelionEffectsParameters>(Flames, Sparks, FlameLevel, Jets, JetMask, SmokeColumns, SmokeBed, Confetti, ConfettiPieces);
		}

		/**
		 * The fields of the show.
		 */
		auto FieldsOf(CHeld<FPerihelionShowParameters> auto& Held)
		{
			auto& [Clock, Palette, Cue, Screens, Effects, bAreBafflesFlownIn] = Held;

			return AllOf<FPerihelionShowParameters>(Clock, Palette, Cue, Screens, Effects, bAreBafflesFlownIn);
		}

		/**
		 * The fields of a truss.
		 */
		auto FieldsOf(CHeld<FPerihelionTrussParameters> auto& Held)
		{
			auto& [Height, Tilt, Travel] = Held;

			return AllOf<FPerihelionTrussParameters>(Height, Tilt, Travel);
		}

		/**
		 * The fields of a strobe.
		 */
		auto FieldsOf(CHeld<FPerihelionStrobeParameters> auto& Held)
		{
			auto& [Intensity, Plates, Color, Segments, Mode, Rate, FlashSeconds, TailSeconds, SpreadAlong, SpreadAcross, Density] = Held;

			return AllOf<FPerihelionStrobeParameters>(Intensity, Plates, Color, Segments, Mode, Rate, FlashSeconds, TailSeconds, SpreadAlong, SpreadAcross, Density);
		}

		/**
		 * The fields of a pixel line.
		 */
		auto FieldsOf(CHeld<FPerihelionPixelLineParameters> auto& Held)
		{
			auto& [Level, Color, SecondColor, Source, Length, Spacing, Speed, Tail] = Held;

			return AllOf<FPerihelionPixelLineParameters>(Level, Color, SecondColor, Source, Length, Spacing, Speed, Tail);
		}

		/**
		 * Holds a value where the command sets it.
		 */
		template <typename TValue> void HoldAll(TOptional<TValue>& Held, const TOptional<TValue>& Value)
		{
			if (Value.IsSet())
			{
				Held = Value;
			}
		}

		/**
		 * Holds every value the command sets among the fields of a struct and of those within it.
		 */
		template <typename TParameters> void HoldAll(TParameters& Held, const TParameters& Command)
		{
			VisitTupleElements([](auto& HeldField, const auto& Field) {
				HoldAll(HeldField, Field);
			}, FieldsOf(Held), FieldsOf(Command));
		}

		/**
		 * Whether a value is held.
		 */
		template <typename TValue> bool IsAnyHeld(const TOptional<TValue>& Held)
		{
			return Held.IsSet();
		}

		/**
		 * Whether any value is held among the fields of a struct and of those within it.
		 */
		template <typename TParameters> bool IsAnyHeld(const TParameters& Held)
		{
			return FieldsOf(Held).ApplyAfter([](const auto&... Fields) {
				return (IsAnyHeld(Fields) || ...);
			});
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
		 * Has a clock that is held past the end of the music that plays read as the music's last act, bar, phrase and
		 * so on: it was held over a longer one, or by the limits, which are wider than any music. Its time and its
		 * beat are those of the last step, since the end itself is where the music begins again.
		 */
		void KeepWithin(const FMusic& Music, FShowClock& Clock)
		{
			Clock.Seconds = Clock.Seconds < Music.LengthSeconds() ? Clock.Seconds : Music.LastSeconds();
			Clock.Beat = Clock.Beat < Music.EndBeat() ? Clock.Beat : Music.BeatAt(Music.LastSeconds());
			Clock.Bar = FMath::Min(Clock.Bar, Music.LastBar());
			Clock.Phrase = FMath::Min(Clock.Phrase, Music.LastPhrase());
			Clock.Act = FMath::Min(Clock.Act, Music.LastAct());
			Clock.PhraseBeat = FMath::Min(Clock.PhraseBeat, static_cast<double>(Music.Act(Clock.Act).PhraseBeats));
		}

		/**
		 * Writes a held effect over playback's; one fired at a held
		 * start runs from it on the show time, as long as it lasts.
		 */
		void LayOver(const FPerihelionEffectCueParameters& Held, FEffectCue& Effect, const double ShowSeconds)
		{
			[[maybe_unused]] const auto& [bIsRunning, StartSeconds, DurationSeconds, Elapsed, ValveSeconds] = Effect;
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

		/**
		 * The same for a burst of smoke, which the machines blow for as long as their cue runs.
		 */
		void LayOverSmoke(const FPerihelionEffectCueParameters& Held, FEffectCue& Effect, const double ShowSeconds)
		{
			LayOver(Held, Effect, ShowSeconds);
			Lay(Held.DurationSeconds, Effect.ValveSeconds);
		}

		/**
		 * The jets that playback's last blast fired. Others may have
		 * fired in one before it, and their fog is as old as that.
		 */
		uint8 LastJetsOf(const FEffectsState& Effects)
		{
			uint8 LastJets = 0;

			for (int32 Jet = 0; Jet < JetCount; ++Jet)
			{
				const FDeviceShot& Shot = Effects.Devices.Co2Jets[Jet].Shot;
				LastJets |= Shot.bHasFired && FMath::IsNearlyEqual(Shot.SinceFiredSeconds, Effects.Jets.Elapsed) ? static_cast<uint8>(1 << Jet) : 0;
			}

			return LastJets;
		}

		/**
		 * Writes the held effects over playback's. The devices follow each
		 * that is held, and those of the others stay as playback has them.
		 */
		void LayOver(const FPerihelionEffectsParameters& Held, FEffectsState& Effects, const double ShowSeconds)
		{
			const FEffectsState Unfired = EffectCues::Unfired();
			const uint8 LastJets = LastJetsOf(Effects);
			const TStaticArray<FCo2JetState, JetCount> JetsBefore = Effects.Devices.Co2Jets;

			/**
			 * Takes what playback fired last out of an effect that is held from a start of its
			 * own, which alone says nothing of how long it lasts. Answers whether it is.
			 */
			const auto Renew = [](const FPerihelionEffectCueParameters& Cue, const FEffectCue& Fresh, FEffectCue& Effect) {
				Effect = Cue.StartSeconds ? Fresh : Effect;

				return Cue.StartSeconds.IsSet();
			};

			Renew(Held.Flames, Unfired.Flames, Effects.Flames);
			Renew(Held.Sparks, Unfired.Sparks, Effects.Sparks);
			Renew(Held.Jets, Unfired.Jets, Effects.Jets);
			Renew(Held.SmokeColumns, Unfired.SmokeColumns, Effects.SmokeColumns);
			Renew(Held.SmokeBed, Unfired.SmokeBed, Effects.SmokeBed);
			Effects.ConfettiPieces = Renew(Held.Confetti, Unfired.Confetti, Effects.Confetti) ? Unfired.ConfettiPieces : Effects.ConfettiPieces;

			LayOver(Held.Flames, Effects.Flames, ShowSeconds);
			LayOver(Held.Sparks, Effects.Sparks, ShowSeconds);

			if (Held.Flames.StartSeconds.IsSet())
			{
				Effects.KeptFlameLevel.Reset();
				Effects.FlameLevel = EffectCues::FlameLevelOf(Effects);
			}

			Lay(Held.FlameLevel, Effects.FlameLevel);
			Effects.KeptFlameLevel = Held.FlameLevel ? Held.FlameLevel : Effects.KeptFlameLevel;
			LayOver(Held.Jets, Effects.Jets, ShowSeconds);
			Effects.JetMask = Held.Jets.StartSeconds.IsSet() ? AllJets : Effects.JetMask;
			Lay(Held.JetMask, Effects.JetMask);
			LayOverSmoke(Held.SmokeColumns, Effects.SmokeColumns, ShowSeconds);
			LayOverSmoke(Held.SmokeBed, Effects.SmokeBed, ShowSeconds);
			LayOver(Held.Confetti, Effects.Confetti, ShowSeconds);
			Lay(Held.ConfettiPieces, Effects.ConfettiPieces);

			const TTuple<EEffect, bool> AreHeld[] = {
				{EEffect::Flames, IsAnyHeld(Held.Flames) || Held.FlameLevel.IsSet()},
				{EEffect::Sparks, IsAnyHeld(Held.Sparks)},
				{EEffect::Jets, IsAnyHeld(Held.Jets) || Held.JetMask.IsSet()},
				{EEffect::SmokeColumns, IsAnyHeld(Held.SmokeColumns)},
				{EEffect::SmokeBed, IsAnyHeld(Held.SmokeBed)},
				{EEffect::Confetti, IsAnyHeld(Held.Confetti) || Held.ConfettiPieces.IsSet()},
			};

			for (const auto& [Effect, bIsHeld] : AreHeld)
			{
				if (bIsHeld)
				{
					EffectDevices::Program(Effect, Effects, Effects.JetMask | (Effects.Jets.bIsRunning ? 0 : LastJets), Effects.Devices);
				}
			}

			// The fog of a blast before the last hangs on over the jets that the command does not fire.
			for (int32 Jet = 0; Jet < JetCount; ++Jet)
			{
				FCo2JetState& State = Effects.Devices.Co2Jets[Jet];
				const bool bFiredBefore = JetsBefore[Jet].Shot.bHasFired && (LastJets & (1U << Jet)) == 0U;
				State.Shot = bFiredBefore && !State.Shot.bHasFired ? JetsBefore[Jet].Shot : State.Shot;
			}
		}
	}

	void Hold(FPerihelionShowParameters& Held, const FPerihelionShowParameters& Command)
	{
		HoldAll(Held, Command);
	}

	void Hold(FPerihelionTrussParameters& Held, const FPerihelionTrussParameters& Command)
	{
		HoldAll(Held, Command);
	}

	void Hold(FPerihelionStrobeParameters& Held, const FPerihelionStrobeParameters& Command)
	{
		HoldAll(Held, Command);
	}

	void Hold(FPerihelionPixelLineParameters& Held, const FPerihelionPixelLineParameters& Command)
	{
		HoldAll(Held, Command);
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
		return IsAnyHeld(Held);
	}

	bool IsHeld(const FPerihelionTrussParameters& Held)
	{
		return IsAnyHeld(Held);
	}

	bool IsHeld(const FPerihelionStrobeParameters& Held)
	{
		return IsAnyHeld(Held);
	}

	bool IsHeld(const FPerihelionPixelLineParameters& Held)
	{
		return IsAnyHeld(Held);
	}

	void LayOver(const FPerihelionShowParameters& Held, const FColorPresets& Presets, const double Rate, FShowState& State)
	{
		// Each mirror is written to the model's field of its own name. The bindings only
		// count the model's fields, so one added or removed stops the build here; whether the
		// act and the cue are held follows from what the programmer holds of them, below.
		[[maybe_unused]] const auto& [ClockField, PaletteField, CueField, ScreensField, EffectsField, BafflesField, ActHeldField, OwnActsField, OverField, RoofBeatField, OpeningField, SourceField, ProgrammableField] = State;
		[[maybe_unused]] const auto& [Seconds, Tempo, Beat, Pulse, Bar, Phrase, PhraseBeat, Act] = State.Clock;
		[[maybe_unused]] const auto& [Primary, Secondary] = State.Palette;
		[[maybe_unused]] const auto& [AnswerCue, CueLevel, CueBeat, CueMarked] = State.Cue;
		[[maybe_unused]] const auto& [Focus, CueMotif, CueBackdropLevel, Laser, Gel] = State.Cue.Cue;
		[[maybe_unused]] const auto& [Look, NextLook, ActCross, Motif, MotifLevel, BackdropLevel, WallLevel, ScreenPrimary, ScreenSecondary, OpeningBeat, OpeningName] = State.Screens;
		[[maybe_unused]] const auto& [Flames, Sparks, FlameLevel, KeptFlameLevel, Jets, JetMask, SmokeColumns, SmokeBed, Confetti, ConfettiPieces, Devices] = State.Effects;

		const IPlaybackSource& Source = IPlaybackSource::Of(State);

		if (Held.Clock.Beat.IsSet())
		{
			Lay(Held.Clock.Beat, State.Clock.Beat);
			KeepWithin(Source.Music(), State.Clock);
			Source.FollowBeat(State);
		}

		State.Clock.Tempo *= Rate;

		Lay(Held.Clock.Seconds, State.Clock.Seconds);
		Lay(Held.Clock.Tempo, State.Clock.Tempo);
		Lay(Held.Clock.Pulse, State.Clock.Pulse);
		Lay(Held.Clock.Bar, State.Clock.Bar);
		Lay(Held.Clock.Phrase, State.Clock.Phrase);
		Lay(Held.Clock.PhraseBeat, State.Clock.PhraseBeat);
		Lay(Held.Clock.Act, State.Clock.Act);
		KeepWithin(Source.Music(), State.Clock);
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

		LayOver(Held.Effects, State.Effects, State.Clock.Seconds);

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
