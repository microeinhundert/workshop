#include "Misc/AutomationTest.h"

#include "Score.h"
#include "Score/ScoreSteps.h"
#include "Tests/DesignSample.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FTrussesSpec, "Perihelion.Trusses", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FTrussesSpec)

void FTrussesSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("moves the rails and flies the battens as the design does at every sampled moment"), [this]() {
		const TValueOrError<DesignSample::FSample, FString>& Sample = DesignSample::Load();

		if (!TestTrue(Sample.HasError() ? *Sample.GetError() : TEXT("Design sample"), Sample.HasValue()))
		{
			return;
		}

		DesignSample::FDeviation Height(TEXT("height (m)"), 0.001);
		DesignSample::FDeviation Tilt(TEXT("tilt (°)"), 0.1);
		DesignSample::FDeviation Travel(TEXT("travel"), 0.01);

		for (const DesignSample::FMoment& Moment : Sample.GetValue().Moments)
		{
			if (Moment.bIsSolo)
			{
				continue;
			}

			const FShowFrame Frame = Score::FrameAt(Moment.Seconds, false);

			if (!TestEqual(TEXT("Rails sampled"), Moment.Rails.Num(), RailCount) || !TestEqual(TEXT("Battens sampled"), Moment.Flown.Num(), FlownBattenCount))
			{
				return;
			}

			for (int32 Index = 0; Index < RailCount; ++Index)
			{
				const FString Where = FString::Printf(TEXT("%.3f s rail %d"), Moment.Seconds, Index);
				Height.Add(Moment.Rails[Index].Height, Frame.Rails[Index].Height, Where);
				Tilt.Add(Moment.Rails[Index].Tilt, Frame.Rails[Index].Tilt, Where);
				Travel.Add(0.0, Frame.Rails[Index].Travel, Where);
			}

			for (int32 Index = 0; Index < FlownBattenCount; ++Index)
			{
				const FString Where = FString::Printf(TEXT("%.3f s batten %d"), Moment.Seconds, Index);
				Height.Add(Moment.Flown[Index].Height, Frame.Flown[Index].Height, Where);
				Tilt.Add(Moment.Flown[Index].Tilt, Frame.Flown[Index].Tilt, Where);
				Travel.Add(Moment.Flown[Index].Travel, Frame.Flown[Index].Travel, Where);
			}
		}

		Height.Report(*this);
		Tilt.Report(*this);
		Travel.Report(*this);
	});

	It(TEXT("keeps every batten flown out at the start"), [this]() {
		for (const FFlownBatten& Batten : RigLayout::FlownBattens())
		{
			TestEqual(*FString::Printf(TEXT("Batten %d"), Batten.Index), Score::FlownAt(0.0, Batten).Travel, 0.0);
		}
	});

	It(TEXT("brings the rear bank fully down before the front one in the cascade"), [this]() {
		const TConstArrayView<FFlownBatten> Battens = RigLayout::FlownBattens();

		// Battens 0 and 19 are on the front and the rear bank; at beat 46 the rear bank is down and the front one still travelling.
		TestEqual(TEXT("Rear bank"), Score::FlownAt(46.0, Battens[19]).Travel, 1.0, 1e-9);
		TestTrue(TEXT("Front bank still travelling"), Score::FlownAt(46.0, Battens[0]).Travel < 1.0);
	});

	It(TEXT("rocks the rails within 5.5°"), [this]() {
		for (double Beat = 0.0; Beat < 192.0; Beat += 0.5)
		{
			for (const FRail& Rail : RigLayout::Rails())
			{
				const FTrussState State = Score::RailAt(Beat, Rail);

				if (FMath::Abs(State.Tilt) > 5.5 || State.Height < 16.1 || State.Height > 19.1)
				{
					AddError(FString::Printf(TEXT("Rail %d at beat %.1f: height %.3f m, tilt %.3f°."), Rail.Index, Beat, State.Height, State.Tilt));
					return;
				}
			}
		}
	});
}

#endif
