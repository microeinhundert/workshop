#include "Score.h"

#include "EffectDevices.h"
#include "Score/BeamLook.h"
#include "Score/Envelope.h"
#include "Score/ScoreColors.h"
#include "Score/ScoreSteps.h"

namespace Perihelion::Score
{
	namespace
	{
		/** The beat of a phrase its answer cue starts on, and the beats the cue takes to fade up and to start fading out. */
		constexpr double AnswerStartBeat = 8.0;
		constexpr double AnswerFadeUpBeats = 1.35;
		constexpr double AnswerFadeOutBeat = 6.85;

		/** The kick's decay per beat: the pulse falls to e^-5 by the next beat. */
		constexpr double PulseDecay = 5.0;

		/** The flames' burst: the fireballs light within .19 s, go out between .54 and 1.06 s; the flames burn 1.9 s and the sparks fly 1.51 s. */
		constexpr double FlameRiseSeconds = 0.19;
		constexpr double FlameFadeStartSeconds = 0.54;
		constexpr double FlameFadeEndSeconds = 1.06;
		constexpr double FlameSeconds = 1.9;
		constexpr double SparkSeconds = 1.51;

		/** The CO2 jets blast for 4.4 s of every 7.5 s. */
		constexpr double JetPeriodSeconds = 7.5;
		constexpr double JetSeconds = 4.4;

		/** The acts whose phrases open with a flame burst, and the acts that fly in the baffles and blast the jets. */
		bool IsFlameAct(const int32 Act)
		{
			return Act == 0 || Act == 3;
		}

		bool IsFinaleAct(const int32 Act)
		{
			return Act >= 4;
		}

		TStaticArray<FAnswerCue, 12> MakeAnswerCues()
		{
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

		/** A cue that runs from a start for a duration, as it stands at a show time. */
		FEffectCue EffectAt(const double Seconds, const double StartSeconds, const double DurationSeconds)
		{
			const double Elapsed = Seconds - StartSeconds;

			return FEffectCue{Elapsed >= 0.0 && Elapsed < DurationSeconds, StartSeconds, DurationSeconds, Elapsed};
		}

		FEffectsState EffectsAt(const FShowClock& Clock)
		{
			FEffectsState Effects;
			uint8 BlastJets = 0;

			if (IsFlameAct(Clock.Act))
			{
				const double PhraseStart = Clock.Phrase * BeatsPerPhrase * 60.0 / Tempo;
				const double Elapsed = Clock.Seconds - PhraseStart;
				Effects.Flames = EffectAt(Clock.Seconds, PhraseStart, FlameSeconds);
				Effects.Sparks = EffectAt(Clock.Seconds, PhraseStart, SparkSeconds);
				Effects.FlameLevel = Envelope::Fade(Elapsed, 0.0, FlameRiseSeconds) * (1.0 - Envelope::Fade(Elapsed, FlameFadeStartSeconds, FlameFadeEndSeconds));
			}

			if (IsFinaleAct(Clock.Act))
			{
				Effects.Jets = EffectAt(Clock.Seconds, FMath::Floor(Clock.Seconds / JetPeriodSeconds) * JetPeriodSeconds, JetSeconds);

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

			Effects.Devices = EffectDevices::Program(Effects, BlastJets);

			return Effects;
		}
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
		Clock.Pulse = FMath::Exp(-PulseDecay * FMath::Frac(Beat));
		Clock.Bar = FMath::FloorToInt32(Beat / BeatsPerBar);
		Clock.Phrase = FMath::Min(FMath::FloorToInt32(Beat / BeatsPerPhrase), AnswerCues().Num() - 1);
		Clock.PhraseBeat = Beat - Clock.Phrase * BeatsPerPhrase;
		Clock.Act = FMath::Min(FMath::FloorToInt32(Beat / BeatsPerAct), ActCount - 1);

		return Clock;
	}

	FShowState StateAt(const double Seconds, const bool bIsSolo)
	{
		FShowState State;
		State.Clock = ClockAt(Seconds);
		State.bIsSolo = bIsSolo;

		const FShowClock& Clock = State.Clock;
		const FAnswerCue& Answer = AnswerCues()[Clock.Phrase];
		const double CueBeat = Clock.PhraseBeat - AnswerStartBeat;

		State.Palette.Primary = ScoreColors::FromHex(bIsSolo ? ScoreColors::SoloPrimary : ScoreColors::Primary[Clock.Act]);
		State.Palette.Secondary = ScoreColors::FromHex(bIsSolo ? ScoreColors::SoloSecondary : ScoreColors::Secondary[Clock.Act]);
		State.Cue.Cue = Answer;
		State.Cue.Beat = CueBeat;
		State.Cue.Level = bIsSolo ? 0.0 : Envelope::SoftFade(CueBeat, 0.0, AnswerFadeUpBeats) * (1.0 - Envelope::SoftFade(CueBeat, AnswerFadeOutBeat, AnswerStartBeat));
		State.Screens.Look = static_cast<EScreenLook>(Clock.Act);
		State.Screens.Motif = Answer.Motif;
		State.Screens.MotifLevel = State.Cue.Level;
		State.Screens.BackdropLevel = Answer.BackdropLevel;

		if (!bIsSolo)
		{
			State.Effects = EffectsAt(Clock);
			State.bAreBafflesFlownIn = IsFinaleAct(Clock.Act);
		}

		return State;
	}

	FShowFrame FrameFrom(const FShowState& State)
	{
		const double Beat = State.Clock.Beat;
		FShowFrame Frame;
		Frame.Show = State;
		Frame.DeviceSeconds = State.Clock.Seconds;

		for (const FRail& Rail : RigLayout::Rails())
		{
			Frame.Rails[Rail.Index] = RailAt(Beat, Rail);
		}

		for (const FFlownBatten& Batten : RigLayout::FlownBattens())
		{
			Frame.Flown[Batten.Index] = FlownAt(Beat, Batten);
		}

		const TConstArrayView<FRigFixture> Fixtures = RigLayout::Fixtures();

		for (int32 Index = 0; Index < FixtureCount; ++Index)
		{
			const FRigFixture& Fixture = Fixtures[Index];
			const FTrussState* const Carrier = Fixture.Carrier == ECarrier::Rail ? &Frame.Rails[Fixture.CarrierIndex] : Fixture.Carrier == ECarrier::FlownBatten ? &Frame.Flown[Fixture.CarrierIndex] : nullptr;
			Frame.Fixtures[Index] = FixtureAt(State, Fixture, Carrier);
		}

		for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
		{
			const FLaserState Laser = LaserAt(State, Projector);
			Frame.Lasers[Projector.Index] = Laser;

			for (int32 Beam = 0; Beam < Projector.Beams; ++Beam)
			{
				Frame.LaserBeams[Projector.FirstBeam + Beam] = LaserBeamAt(Laser, Projector, Beam);
			}
		}

		return Frame;
	}

	FShowFrame FrameAt(const double Seconds, const bool bIsSolo)
	{
		return FrameFrom(StateAt(Seconds, bIsSolo));
	}
}
