#include "Score.h"

#include "EffectDevices.h"
#include "Score/EffectCues.h"
#include "Score/Envelope.h"
#include "Score/Music.h"
#include "Score/Phrasing.h"
#include "Score/ScoreColors.h"
#include "Score/ScoreSource.h"
#include "Score/ScoreSteps.h"
#include "Screens/ScreenPictures.h"
#include "Screens/ScreenUses.h"

namespace Perihelion::Score
{
	namespace
	{
		/**
		 * The time from one blast of the CO2 jets to the next, seconds.
		 */
		constexpr double JetPeriodSeconds = 7.5;

		/**
		 * The beat the bed of smoke starts on: the build's first, so the rig comes up in it.
		 */
		constexpr int32 SmokeBedBeat = 2 * BeatsPerAct;

		/**
		 * The beat the columns of smoke stand up on: the drop's.
		 */
		constexpr int32 SmokeColumnsBeat = 3 * BeatsPerAct;

		/**
		 * The beat the confetti flies on, the show's peak: the drop's. The act that
		 * follows is the brightest there is, and a piece shows where light meets it.
		 */
		constexpr int32 ConfettiBeat = 3 * BeatsPerAct;

		/**
		 * Whether an act's phrases open with a burst of flames.
		 */
		bool IsFlameAct(const int32 Act)
		{
			return Act == 0 || Act == 3;
		}

		/**
		 * Whether an act is one of the finale's, which blast the jets.
		 */
		bool IsFinaleAct(const int32 Act)
		{
			return Act >= 4;
		}

		/**
		 * The score's answer cues, one for each of its twelve phrases.
		 */
		TStaticArray<FAnswerCue, 12> MakeAnswerCues()
		{
			/**
			 * One phrase's cue, its gel given in sRGB hex.
			 */
			const auto Answer = [](const ECueFocus Focus, const EScreenMotif Motif, const double BackdropLevel, const ELaserCue Laser, const uint32 Gel) {
				return FAnswerCue{Focus, Motif, BackdropLevel, Laser, ScoreColors::FromHex(Gel)};
			};

			TStaticArray<FAnswerCue, 12> Answers;
			Answers[0] = Answer(ECueFocus::Open, EScreenMotif::Wipe, 0.26, ELaserCue::Sheet, 0xc2ffff);
			Answers[1] = Answer(ECueFocus::Cross, EScreenMotif::Diamond, 0.16, ELaserCue::Split, 0xb28aff);
			Answers[2] = Answer(ECueFocus::Halo, EScreenMotif::Ripple, 0.07, ELaserCue::Off, 0x69ffdf);
			Answers[3] = Answer(ECueFocus::Relay, EScreenMotif::Wave, 0.23, ELaserCue::Off, 0xb4eaff);
			Answers[4] = Answer(ECueFocus::Blade, EScreenMotif::Diagonals, 0.29, ELaserCue::Split, 0xffe6db);
			Answers[5] = Answer(ECueFocus::Iris, EScreenMotif::Box, 0.08, ELaserCue::Orbit, 0xff396a);
			Answers[6] = Answer(ECueFocus::Cross, EScreenMotif::Wave, 0.34, ELaserCue::Sheet, 0xffd685);
			Answers[7] = Answer(ECueFocus::Open, EScreenMotif::Ripple, 0.18, ELaserCue::Orbit, 0xfffaf0);
			Answers[8] = Answer(ECueFocus::Relay, EScreenMotif::Wipe, 0.12, ELaserCue::Off, 0xffb562);
			Answers[9] = Answer(ECueFocus::Halo, EScreenMotif::Box, 0.05, ELaserCue::Off, 0xffe9cf);
			Answers[10] = Answer(ECueFocus::Blade, EScreenMotif::Diamond, 0.11, ELaserCue::Sheet, 0xff72ce);
			Answers[11] = Answer(ECueFocus::Iris, EScreenMotif::Diagonals, 0.15, ELaserCue::Split, 0xe8ecff);

			return Answers;
		}

		/**
		 * One of an act's two colours, crossing into the next act's as the score does.
		 */
		FLinearColor ColorOf(const uint32 (&Colors)[ActCount], const FActChange& Change)
		{
			return FMath::Lerp(ScoreColors::FromHex(Colors[Change.Leaving]), ScoreColors::FromHex(Colors[Change.Entering]), static_cast<float>(Change.Light));
		}

		/**
		 * The special effects the score fires at a moment, with the devices' channels they program.
		 */
		FEffectsState EffectsAt(const FShowClock& Clock)
		{
			FEffectsState Effects = EffectCues::Unfired();
			uint8 BlastJets = 0;

			if (IsFlameAct(Clock.Act))
			{
				const double PhraseStart = Clock.Phrase * BeatsPerPhrase * 60.0 / Tempo;
				Effects.Flames = EffectCues::FiredAt(Effects.Flames, Clock.Seconds, PhraseStart);
				Effects.Sparks = EffectCues::FiredAt(Effects.Sparks, Clock.Seconds, PhraseStart);
				Effects.FlameLevel = EffectCues::FlameLevelOf(Effects);
			}

			if (IsFinaleAct(Clock.Act))
			{
				Effects.Jets = EffectCues::FiredAt(Effects.Jets, Clock.Seconds, FMath::Floor(Clock.Seconds / JetPeriodSeconds) * JetPeriodSeconds);

				for (int32 Jet = 0; Jet < JetCount; ++Jet)
				{
					// The last act keeps only the two jets nearest the centre, the first of each side.
					if (Clock.Act == 4 || Jet % 3 == 0)
					{
						BlastJets |= static_cast<uint8>(1 << Jet);
					}
				}

				Effects.JetMask = Effects.Jets.bIsRunning ? BlastJets : 0;
			}

			// The machines need a minute to come back to heat, so each plays one burst a show.
			Effects.SmokeBed = EffectCues::FiredAt(Effects.SmokeBed, Clock.Seconds, SmokeBedBeat * 60.0 / Tempo);
			Effects.SmokeColumns = EffectCues::FiredAt(Effects.SmokeColumns, Clock.Seconds, SmokeColumnsBeat * 60.0 / Tempo);
			Effects.Confetti = EffectCues::FiredAt(Effects.Confetti, Clock.Seconds, ConfettiBeat * 60.0 / Tempo);
			Effects.Devices = EffectDevices::Program(Effects, BlastJets);

			return Effects;
		}

		/**
		 * Its music, act by act. The quiet acts 1 and 4 give the crowd little energy, and their
		 * drops less than moves anyone to bounce; the performer keeps to the decks in act 1.
		 * The cameras open for the dark acts: those at the LED wall less in the finale's first,
		 * which is dark but for the wall, whose stripes are as bright as any act's.
		 */
		FMusic MakeMusic()
		{
			constexpr double Drop = 0.2;
			constexpr double QuietDrop = 0.1;
			TArray<FMusicAct> Acts = {
				{.Energy = 0.6, .DropLift = Drop, .FlamePhrases = {0, 1}, .bIsCheered = true},
				{.Energy = 0.3, .DropLift = QuietDrop, .WallRide = 1.0, .AudienceRide = 1.0},
				{.Energy = 0.62, .DropLift = Drop, .bIsCheered = true},
				{.Energy = 0.66, .DropLift = Drop, .FlamePhrases = {0, 1}, .bIsCheered = true},
				{.Energy = 0.32, .DropLift = QuietDrop, .bIsCheered = true, .WallRide = 0.5, .AudienceRide = 1.0},
				{.Energy = 0.75, .DropLift = Drop, .bIsCheered = true, .WallRide = 1.0, .AudienceRide = 1.0},
			};
			check(Acts.Num() == ActCount);

			for (FMusicAct& Act : Acts)
			{
				Act.Beats = BeatsPerAct;
				Act.PhraseBeats = BeatsPerPhrase;
				Act.DropBeat = BeatsPerPhrase / 2.0;
			}

			return FMusic({{.Beat = 0.0, .Tempo = Tempo}}, MoveTemp(Acts));
		}

		/**
		 * The built-in score as a source.
		 */
		class FBuiltInScore final : public IScoreSource
		{
		public:
			/**
			 * Its one tempo and its acts.
			 */
			const FMusic& Music() const override
			{
				return Played;
			}

			/**
			 * Its rails and flown battens at the beat of the frame's clock.
			 */
			void Hang(FShowFrame& Frame) const override
			{
				const double Beat = Frame.Show.Clock.Beat;

				for (const FRail& Rail : RigLayout::Rails())
				{
					Frame.Rails[Rail.Index] = RailAt(Beat, Rail);
				}

				for (const FFlownBatten& Batten : RigLayout::FlownBattens())
				{
					Frame.Flown[Batten.Index] = FlownAt(Beat, Batten);
				}
			}

			/**
			 * Its looks, cues and chases at the frame's state.
			 */
			void Light(FShowFrame& Frame, const TConstArrayView<TOptional<int32>> WaitingGobos) const override
			{
				const FShowState& State = Frame.Show;
				const TConstArrayView<FRigFixture> Fixtures = RigLayout::Fixtures();

				for (int32 Index = 0; Index < FixtureCount; ++Index)
				{
					const FRigFixture& Fixture = Fixtures[Index];
					Frame.Fixtures[Index] = FixtureAt(State, Fixture, RigLayout::CarrierState(Frame, Fixture.Carrier), WaitingGobos.IsEmpty() ? TOptional<int32>() : WaitingGobos[Index]);
				}

				for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
				{
					Frame.Lasers[Projector.Index] = LaserAt(State, Projector);
				}

				for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
				{
					Frame.Strobes[Strobe] = StrobeAt(State, Strobe);
				}

				for (int32 Place = 0; Place < PixelTubeCount; ++Place)
				{
					Frame.PixelTubes[Place] = PixelTubeAt(State, Place / PixelTubesPerLine, Place % PixelTubesPerLine);
				}
			}

			/**
			 * Its acts' pictures.
			 */
			TArray<FScreenUseDrawing> PicturesFrom(const FScreenState& Screens, const FShowClock& Clock) const override
			{
				// The last act crosses into the first, whose beats begin again as it is over.
				const bool bIsLast = Clock.Act == ActCount - 1;

				return ScreenPictures::PicturesOf(Screens, Clock, Clock.Beat - (bIsLast ? LastBeat : 0.0));
			}

		protected:
			/**
			 * Its state (`Score::StateAt`).
			 */
			FShowState MakeState(const double Seconds) const override
			{
				return Score::StateAt(Seconds);
			}

		private:
			/**
			 * Its music.
			 */
			const FMusic Played = MakeMusic();
		};
	}

	TConstArrayView<FAnswerCue> AnswerCues()
	{
		static const TStaticArray<FAnswerCue, 12> Answers = MakeAnswerCues();

		return MakeArrayView(Answers.GetData(), Answers.Num());
	}

	FShowClock ClockAt(const double Seconds)
	{
		const double Looped = FMath::Fmod(Seconds, LoopSeconds);
		const double Time = Looped < 0.0 ? Looped + LoopSeconds : Looped;
		const double Beat = Time * Tempo / 60.0;

		FShowClock Clock;
		Clock.Seconds = Time;
		Clock.Tempo = Tempo;
		Clock.Beat = Beat;
		Clock.Pulse = Envelope::PulseAt(Beat);
		Clock.Bar = FMath::FloorToInt32(Beat / BeatsPerBar);
		Clock.Phrase = FMath::Min(FMath::FloorToInt32(Beat / BeatsPerPhrase), AnswerCues().Num() - 1);
		Clock.PhraseBeat = Beat - Clock.Phrase * BeatsPerPhrase;
		Clock.Act = FMath::Min(FMath::FloorToInt32(Beat / BeatsPerAct), ActCount - 1);

		return Clock;
	}

	FShowState StateAt(const double Seconds)
	{
		FShowState State;
		State.Clock = ClockAt(Seconds);

		const FShowClock& Clock = State.Clock;
		const FAnswerCue& Answer = AnswerCues()[Clock.Phrase];
		const FActChange Change = ActChangeAt(Clock);

		State.Palette.Primary = ColorOf(ScoreColors::Primary, Change);
		State.Palette.Secondary = ColorOf(ScoreColors::Secondary, Change);
		State.Screens.Primary = State.Palette.Primary;
		State.Screens.Secondary = State.Palette.Secondary;
		State.Screens.Look = static_cast<EScreenLook>(Clock.Act);
		State.Screens.NextLook = static_cast<EScreenLook>(Change.Entering);
		State.Screens.ActCross = Change.Entering == Clock.Act ? 0.0 : Change.Light;
		State.Screens.Motif = Answer.Motif;
		State.Screens.BackdropLevel = Answer.BackdropLevel;
		State.Cue.Cue = Answer;
		State.Cue.Beat = Clock.PhraseBeat - BeatsPerPhrase / 2.0;
		State.Cue.Level = CueLevelAt(State.Cue.Beat);
		State.Cue.bIsMarked = true;
		State.Screens.MotifLevel = State.Cue.Level;
		State.Effects = EffectsAt(Clock);
		State.BafflesDown = BafflesDownAt(Clock.Beat);
		State.RoofBeat = Clock.Beat;

		return State;
	}

	TSharedRef<const IScoreSource> BuiltIn()
	{
		static const TSharedRef<const IScoreSource> Source = MakeShared<FBuiltInScore>();

		return Source;
	}

	FShowFrame RigFrom(const FShowState& State)
	{
		return IPlaybackSource::Of(State).RigFrom(State);
	}

	FShowFrame FrameFrom(const FShowState& State)
	{
		FShowFrame Frame = RigFrom(State);
		Frame.Picture = ScreenUses::LightOver(State, {}, State.Clock.Beat);

		return Frame;
	}

	FShowFrame FrameAt(const double Seconds)
	{
		return FrameFrom(StateAt(Seconds));
	}
}
