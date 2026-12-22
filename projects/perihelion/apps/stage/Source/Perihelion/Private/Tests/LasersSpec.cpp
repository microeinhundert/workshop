#include "Misc/AutomationTest.h"

#include "Score.h"
#include "Tests/DesignSample.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FLasersSpec, "Perihelion.Lasers", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FLasersSpec)

void FLasersSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("fans, colours and levels every projector and beam as the design does at every sampled moment"), [this]() {
		const TValueOrError<DesignSample::FSample, FString>& Sample = DesignSample::Load();

		if (!TestTrue(Sample.HasError() ? *Sample.GetError() : TEXT("Design sample"), Sample.HasValue()))
		{
			return;
		}

		const TConstArrayView<FLaserProjector> Projectors = RigLayout::LaserProjectors();
		DesignSample::FDeviation Level(TEXT("projector level"), 0.01);
		DesignSample::FDeviation Color(TEXT("projector colour"), 1.0 / 255.0);
		DesignSample::FDeviation Pan(TEXT("beam pan (°)"), 0.1);
		DesignSample::FDeviation Tilt(TEXT("beam tilt (°)"), 0.1);
		DesignSample::FDeviation BeamLevel(TEXT("beam level"), 0.01);

		for (const DesignSample::FMoment& Moment : Sample.GetValue().Moments)
		{
			if (Moment.bIsSolo)
			{
				continue;
			}

			if (!TestEqual(TEXT("Projectors sampled"), Moment.Projectors.Num(), ReferenceLaserProjectorCount) || !TestEqual(TEXT("Beams sampled"), Moment.Beams.Num(), ReferenceLaserBeamCount))
			{
				return;
			}

			const FShowFrame Frame = Score::FrameAt(Moment.Seconds, false);

			for (const FLaserProjector& Projector : Projectors.Left(ReferenceLaserProjectorCount))
			{
				const DesignSample::FProjectorRow& Row = Moment.Projectors[Projector.Index];
				const FString Where = FString::Printf(TEXT("%.3f s projector %d"), Moment.Seconds, Projector.Index);

				TestEqual(*(Where + TEXT(" pair")), static_cast<int32>(Projector.Bank), Row.Pair);
				TestEqual(*(Where + TEXT(" side")), Projector.Side, Row.Side);
				Level.Add(Row.Level, Frame.Lasers[Projector.Index].Level, Where);
				Color.Add(Row.Color, Frame.Lasers[Projector.Index].Color, Where);
			}

			for (int32 Index = 0; Index < ReferenceLaserBeamCount; ++Index)
			{
				const FString Where = FString::Printf(TEXT("%.3f s beam %d"), Moment.Seconds, Index);
				Pan.Add(Moment.Beams[Index].Pan, Frame.LaserBeams[Index].Pan, Where);
				Tilt.Add(Moment.Beams[Index].Tilt, Frame.LaserBeams[Index].Tilt, Where);
				BeamLevel.Add(Moment.Beams[Index].Level, Frame.LaserBeams[Index].Level, Where);
			}
		}

		Level.Report(*this);
		Color.Report(*this);
		Pan.Report(*this);
		Tilt.Report(*this);
		BeamLevel.Report(*this);
	});

	It(TEXT("keeps the lasers dark through act 1 but for a cue's look"), [this]() {
		// 22.5 s is beat 48, the start of act 1's second phrase, whose answer cue has not begun.
		const FShowFrame Frame = Score::FrameAt(22.5, false);

		for (const FLaserState& Laser : Frame.Lasers)
		{
			TestEqual(TEXT("Level"), Laser.Level, 0.0);
		}
	});

	It(TEXT("keeps every laser dark at 66 s, as the design does: act 4 plays no laser pattern, and its answer cue, fully up, has no laser look (#2458)"), [this]() {
		const FShowFrame Frame = Score::FrameAt(66.0, false);

		for (int32 Index = 0; Index < Frame.Lasers.Num(); ++Index)
		{
			const FLaserState& Laser = Frame.Lasers[Index];
			TestTrue(FString::Printf(TEXT("Projector %d's cue has no laser look (look %d)"), Index, static_cast<int32>(Laser.Cue)), Laser.Cue == ELaserCue::Off);
			TestEqual(FString::Printf(TEXT("Projector %d's cue level"), Index), Laser.CueLevel, 1.0, 1e-3);
			TestEqual(FString::Printf(TEXT("Projector %d's level"), Index), Laser.Level, 0.0);
		}
	});

	It(TEXT("runs the orbit on the low pair at the height of its cue"), [this]() {
		// Phrase 5 answers with the orbit: at its beat 12 (beat 92, 43.125 s) the cue is fully up.
		const FShowFrame Frame = Score::FrameAt(43.125, false);

		TestTrue(TEXT("Low pair cued"), Frame.Lasers[0].bIsCued && Frame.Lasers[1].bIsCued);
		TestFalse(TEXT("Wing pair not cued"), Frame.Lasers[2].bIsCued);
		TestEqual(TEXT("Low pair at the cue's output"), Frame.Lasers[0].Level, 1.95 / 2.1, 1e-6);
		TestEqual(TEXT("Wing pair faded out"), Frame.Lasers[2].Level, 0.0, 1e-6);
	});
}

#endif
