#include "Misc/AutomationTest.h"

#include "Score.h"
#include "Score/ScoreSteps.h"
#include "Tests/DesignSample.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the score has the show do at any moment, its clock, cues, screens, palette, effects and baffles, and that a
 * moment always gives the same frame. What it asks of the rig is `FixturesSpec`'s, `ProgrammeSpec`'s and
 * `TrussesSpec`'s.
 */
BEGIN_DEFINE_SPEC(FScoreSpec, "Perihelion.Score", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FScoreSpec)

namespace
{
	/**
	 * Whether two frames hold the same values, field by field.
	 */
	bool AreIdentical(const Perihelion::FShowFrame& A, const Perihelion::FShowFrame& B)
	{
		using namespace Perihelion;

		/**
		 * Whether two trusses hang alike.
		 */
		const auto SameTruss = [](const FTrussState& X, const FTrussState& Y) {
			return X.Height == Y.Height && X.Tilt == Y.Tilt && X.Travel == Y.Travel;
		};
		const FShowState& S = A.Show;
		const FShowState& T = B.Show;

		if (S.Clock.Seconds != T.Clock.Seconds || S.Clock.Beat != T.Clock.Beat || S.Clock.Pulse != T.Clock.Pulse || S.Cue.Level != T.Cue.Level || S.Palette.Primary != T.Palette.Primary || S.Effects.FlameLevel != T.Effects.FlameLevel ||
			S.Effects.JetMask != T.Effects.JetMask)
		{
			return false;
		}

		for (int32 Index = 0; Index < RailCount; ++Index)
		{
			if (!SameTruss(A.Rails[Index], B.Rails[Index]))
			{
				return false;
			}
		}

		for (int32 Index = 0; Index < FlownBattenCount; ++Index)
		{
			if (!SameTruss(A.Flown[Index], B.Flown[Index]))
			{
				return false;
			}
		}

		for (int32 Index = 0; Index < FixtureCount; ++Index)
		{
			const FFixtureState& X = A.Fixtures[Index];
			const FFixtureState& Y = B.Fixtures[Index];

			// The channels the score plays.
			if (X.Pan != Y.Pan || X.Tilt != Y.Tilt || X.Dimmer != Y.Dimmer || X.Cyan != Y.Cyan || X.Magenta != Y.Magenta || X.Yellow != Y.Yellow || X.Zoom != Y.Zoom || X.FocusDistance != Y.FocusDistance || X.Shutter != Y.Shutter)
			{
				return false;
			}
		}

		for (int32 Index = 0; Index < LaserProjectorCount; ++Index)
		{
			if (A.Lasers[Index] != B.Lasers[Index])
			{
				return false;
			}
		}

		return true;
	}

	/**
	 * The height of the wing baffles, metres.
	 */
	constexpr double BaffleHeight = 2.56;

	/**
	 * How much of the baffles hangs down at a moment of the score, metres.
	 */
	double BafflesAt(const double Seconds)
	{
		return BaffleHeight * Perihelion::Score::StateAt(Seconds, false).BafflesDown;
	}

	/**
	 * The fastest and the hardest the baffles move over the loop and round its end, metres a second and a second
	 * squared, a desk's step at a time.
	 */
	TPair<double, double> FastestBaffles()
	{
		constexpr double StepSeconds = 1.0 / 44.0;
		TPair<double, double> Fastest(0.0, 0.0);

		for (int32 Step = 0; Step < 90 * 44; ++Step)
		{
			const double Before = BafflesAt((Step - 1) * StepSeconds);
			const double Now = BafflesAt(Step * StepSeconds);
			const double After = BafflesAt((Step + 1) * StepSeconds);
			Fastest.Key = FMath::Max(Fastest.Key, FMath::Abs(Now - Before) / StepSeconds);
			Fastest.Value = FMath::Max(Fastest.Value, FMath::Abs(After - 2.0 * Now + Before) / FMath::Square(StepSeconds));
		}

		return Fastest;
	}
}

void FScoreSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("ClockAt"), [this]() {
		It(TEXT("stands on beat 35.2 of act 1 at 16.5 s, in the third phrase"), [this]() {
			const FShowClock Clock = Score::ClockAt(16.5);

			TestEqual(TEXT("Beat"), Clock.Beat, 35.2, 1e-9);
			TestEqual(TEXT("Act"), Clock.Act, 1);
			TestEqual(TEXT("Phrase"), Clock.Phrase, 2);
			TestEqual(TEXT("Bar"), Clock.Bar, 8);
			TestEqual(TEXT("Phrase beat"), Clock.PhraseBeat, 3.2, 1e-9);
			TestEqual(TEXT("Tempo"), Clock.Tempo, 128.0);
		});

		It(TEXT("swells the kick over 75 ms from every beat, and lets it fall until the next"), [this]() {
			constexpr double BeatSeconds = 60.0 / 128.0;

			TestEqual(TEXT("On the beat"), Score::ClockAt(8.0 * BeatSeconds).Pulse, 0.0, 0.02);
			TestEqual(TEXT("37.5 ms later"), Score::ClockAt(8.0 * BeatSeconds + 0.0375).Pulse, 0.5, 1e-6);
			TestEqual(TEXT("75 ms later"), Score::ClockAt(8.0 * BeatSeconds + 0.075).Pulse, 1.0, 1e-6);
			TestEqual(TEXT("A fifth of a beat after that"), Score::ClockAt(8.36 * BeatSeconds).Pulse, FMath::Exp(-1.0), 1e-6);
			TestTrue(TEXT("Nearly gone by the next beat"), Score::ClockAt(8.999 * BeatSeconds).Pulse < 0.02);
		});

		It(TEXT("loops every 90 s, in both directions"), [this]() {
			TestEqual(TEXT("After one loop"), Score::ClockAt(91.25).Seconds, 1.25, 1e-9);
			TestEqual(TEXT("Before the start"), Score::ClockAt(-88.75).Seconds, 1.25, 1e-9);
			TestEqual(TEXT("At the loop"), Score::ClockAt(90.0).Seconds, 0.0, 1e-9);
		});

		It(TEXT("ends on the last beat of act 5"), [this]() {
			const FShowClock Clock = Score::ClockAt(89.999);

			TestEqual(TEXT("Act"), Clock.Act, 5);
			TestEqual(TEXT("Phrase"), Clock.Phrase, 11);
			TestEqual(TEXT("Bar"), Clock.Bar, 47);
		});
	});

	Describe(TEXT("AnswerCues"), [this]() {
		It(TEXT("holds one answer per phrase, the third a halo with a ripple over a dim backdrop"), [this]() {
			const TConstArrayView<FAnswerCue> Answers = Score::AnswerCues();

			TestEqual(TEXT("Answers"), Answers.Num(), 12);
			TestEqual(TEXT("Focus"), static_cast<int32>(Answers[2].Focus), static_cast<int32>(ECueFocus::Halo));
			TestEqual(TEXT("Motif"), static_cast<int32>(Answers[2].Motif), static_cast<int32>(EScreenMotif::Ripple));
			TestEqual(TEXT("Backdrop"), Answers[2].BackdropLevel, 0.07);
			TestTrue(TEXT("Gel 69ffdf"), Answers[2].Gel.Equals(FLinearColor::FromSRGBColor(FColor(0x69, 0xff, 0xdf)), 1e-6f));
		});
	});

	Describe(TEXT("StateAt"), [this]() {
		It(TEXT("matches the design's clock, cue, screens, palette and effects at every sampled moment"), [this]() {
			const TValueOrError<DesignSample::FSample, FString>& Sample = DesignSample::Load();

			if (!TestTrue(Sample.HasError() ? *Sample.GetError() : TEXT("Design sample"), Sample.HasValue()))
			{
				return;
			}

			DesignSample::FDeviation Beat(TEXT("beat"), 1e-4);
			DesignSample::FDeviation CueLevel(TEXT("cue level"), 0.01);
			DesignSample::FDeviation CueBeat(TEXT("cue beat"), 1e-4);
			DesignSample::FDeviation Backdrop(TEXT("backdrop level"), 0.01);
			DesignSample::FDeviation Colors(TEXT("palette and gel"), 1.0 / 255.0);
			DesignSample::FDeviation FlameLevel(TEXT("flame level"), 0.01);

			for (const DesignSample::FMoment& Moment : Sample.GetValue().Moments)
			{
				const FShowState State = Score::StateAt(Moment.Seconds, Moment.bIsSolo);
				const DesignSample::FStateRow& Row = Moment.State;
				const FString Where = FString::Printf(TEXT("%.3f s%s"), Moment.Seconds, Moment.bIsSolo ? TEXT(" solo") : TEXT(""));

				Colors.Add(Row.Primary, State.Palette.Primary, Where + TEXT(" primary"));
				Colors.Add(Row.Secondary, State.Palette.Secondary, Where + TEXT(" secondary"));
				CueLevel.Add(Row.CueLevel, State.Cue.Level, Where);
				FlameLevel.Add(Row.FlameLevel, State.Effects.FlameLevel, Where);
				TestEqual(*(Where + TEXT(" flames")), State.Effects.Flames.bIsRunning, Row.bAreFlamesRunning);
				TestEqual(*(Where + TEXT(" sparks")), State.Effects.Sparks.bIsRunning, Row.bAreSparksRunning);

				// The design has the baffles in from the finale's first beat to its last; the stage lowers them there
				// and raises them again, below.
				TestTrue(*(Where + TEXT(" baffles")), !Row.bAreBafflesFlownIn || State.BafflesDown == 1.0);

				// The solo set keeps the score's clock but shows no cue and no effects. The sample's jets blast behind
				// it, out of the picture, so they are not compared.
				if (Moment.bIsSolo)
				{
					TestEqual(*(Where + TEXT(" jets")), static_cast<int32>(State.Effects.JetMask), 0);
					continue;
				}

				Beat.Add(Row.Beat, State.Clock.Beat, Where);
				CueBeat.Add(Row.CueBeat, State.Cue.Beat, Where);
				Backdrop.Add(Row.BackdropLevel, State.Screens.BackdropLevel, Where);
				Colors.Add(Row.Gel, State.Cue.Cue.Gel, Where + TEXT(" gel"));
				TestEqual(*(Where + TEXT(" act")), State.Clock.Act, Row.Act);
				TestEqual(*(Where + TEXT(" phrase")), State.Clock.Phrase, Row.Phrase);
				TestEqual(*(Where + TEXT(" bar")), State.Clock.Bar, Row.Bar);
				TestEqual(*(Where + TEXT(" focus")), static_cast<int32>(State.Cue.Cue.Focus), Row.Focus);
				TestEqual(*(Where + TEXT(" motif")), static_cast<int32>(State.Screens.Motif), Row.Motif);
				TestEqual(*(Where + TEXT(" look")), static_cast<int32>(State.Screens.Look), Row.Act);
				TestEqual(*(Where + TEXT(" laser cue")), static_cast<int32>(State.Cue.Cue.Laser), Row.LaserCue);
				TestEqual(*(Where + TEXT(" jets")), static_cast<int32>(State.Effects.JetMask), Row.JetMask);
			}

			Beat.Report(*this);
			CueLevel.Report(*this);
			CueBeat.Report(*this);
			Backdrop.Report(*this);
			Colors.Report(*this);
			FlameLevel.Report(*this);
		});

		It(TEXT("lowers the baffles into the finale and raises them out of it at a chain hoist's speed, round the loop's end too"), [this]() {
			constexpr double BeatSeconds = 60.0 / 128.0;
			const TPair<double, double> Fastest = FastestBaffles();

			// A CyberHoist II CH0500S lifts at most 0.467 m/s and 0.933 m/s² by its product sheet.
			TestTrue(FString::Printf(TEXT("%.3f m/s at most"), Fastest.Key), Fastest.Key > 0.0 && Fastest.Key <= 0.467);
			TestTrue(FString::Printf(TEXT("%.3f m/s² at most"), Fastest.Value), Fastest.Value <= 0.933);
			TestEqual(TEXT("Out of sight after the opening's first phrase"), BafflesAt(16.0 * BeatSeconds), 0.0);
			TestEqual(TEXT("Out of sight until the drop's last phrase"), BafflesAt(112.0 * BeatSeconds), 0.0);
			TestEqual(TEXT("In on the finale's first beat"), BafflesAt(128.0 * BeatSeconds), BaffleHeight, 1e-9);
			TestEqual(TEXT("In on its last"), BafflesAt(191.9 * BeatSeconds), BaffleHeight, 1e-9);
		});

		It(TEXT("crosses the wall into the next act's look over an act's last bar, and round the loop's end into the first's"), [this]() {
			constexpr double BeatSeconds = 60.0 / 128.0;
			const FScreenState Before = Score::StateAt(59.9 * BeatSeconds, false).Screens;
			const FScreenState Halfway = Score::StateAt(62.0 * BeatSeconds, false).Screens;
			const FScreenState After = Score::StateAt(64.0 * BeatSeconds, false).Screens;
			const FScreenState AtTheLoop = Score::StateAt(190.0 * BeatSeconds, false).Screens;

			TestEqual(TEXT("No cross before the last bar"), Before.ActCross, 0.0);
			TestTrue(TEXT("The breakdown's horizon"), Halfway.Look == EScreenLook::Horizon);
			TestTrue(TEXT("Into the build's rings"), Halfway.NextLook == EScreenLook::Rings);
			TestEqual(TEXT("Halfway across"), Halfway.ActCross, 0.5, 1e-9);
			TestTrue(TEXT("The rings alone on the build's first beat"), After.Look == EScreenLook::Rings && After.ActCross == 0.0);
			TestTrue(TEXT("The finale's stripes into the opening's corona"), AtTheLoop.Look == EScreenLook::MagentaStripes && AtTheLoop.NextLook == EScreenLook::Corona && AtTheLoop.ActCross > 0.0);
		});

		It(TEXT("fires the flames for 1.9 s at the start of each phrase of act 0"), [this]() {
			const FShowState Burst = Score::StateAt(7.5 + 0.3, false);
			const FShowState After = Score::StateAt(7.5 + 2.0, false);

			TestTrue(TEXT("Burning at 0.3 s"), Burst.Effects.Flames.bIsRunning);
			TestEqual(TEXT("Fired at the phrase"), Burst.Effects.Flames.StartSeconds, 7.5, 1e-9);
			TestEqual(TEXT("Duration"), Burst.Effects.Flames.DurationSeconds, 1.9);
			TestFalse(TEXT("Out at 2 s"), After.Effects.Flames.bIsRunning);
		});

		It(TEXT("blasts the CO2 jets 4.4 s of every 7.5 s in act 4"), [this]() {
			// Act 4 starts at 60 s; 60 s is the start of a jet period.
			const FShowState Blast = Score::StateAt(61.0, false);
			const FShowState Pause = Score::StateAt(65.0, false);

			TestTrue(TEXT("Blasting"), Blast.Effects.Jets.bIsRunning);
			TestEqual(TEXT("All six"), static_cast<int32>(Blast.Effects.JetMask), 0b111111);
			TestEqual(TEXT("Fired at 60 s"), Blast.Effects.Jets.StartSeconds, 60.0, 1e-9);
			TestFalse(TEXT("Paused"), Pause.Effects.Jets.bIsRunning);
			TestEqual(TEXT("None in the pause"), static_cast<int32>(Pause.Effects.JetMask), 0);
		});
	});

	Describe(TEXT("FrameAt"), [this]() {
		It(TEXT("gives the same frame for the same second"), [this]() {
			for (const double Seconds : {3.3, 37.9, 71.4})
			{
				TestTrue(*FString::Printf(TEXT("%.1f s"), Seconds), AreIdentical(Score::FrameAt(Seconds, false), Score::FrameAt(Seconds, false)));
			}
		});

		It(TEXT("gives the same frame a loop later"), [this]() {
			// Times a binary fraction apart from the loop, so the loop lands on exactly the same second.
			TestTrue(TEXT("37.5 s and 127.5 s"), AreIdentical(Score::FrameAt(37.5, false), Score::FrameAt(127.5, false)));
		});

		It(TEXT("gives a different frame a moment later"), [this]() {
			TestFalse(TEXT("37.9 s and 38.0 s"), AreIdentical(Score::FrameAt(37.9, false), Score::FrameAt(38.0, false)));
		});

		It(TEXT("plays the frame of the state it is given"), [this]() {
			const FShowState State = Score::StateAt(52.0, false);

			TestTrue(TEXT("FrameFrom and FrameAt"), AreIdentical(Score::FrameFrom(State), Score::FrameAt(52.0, false)));
		});
	});
}

#endif
