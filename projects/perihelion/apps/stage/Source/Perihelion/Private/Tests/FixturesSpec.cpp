#include "Misc/AutomationTest.h"

#include "FixtureColor.h"
#include "FixturePersonality.h"
#include "Score.h"
#include "Score/KeyLight.h"
#include "Tests/DesignSample.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;

	/**
	 * How far the colours of the score's heads lie from the design's.
	 */
	class FHeadDeviations
	{
	public:
		/**
		 * Compares a head's channels with the colour the design gives it at the same moment.
		 */
		void Add(const FFixtureState& Channels, const FLinearColor& Designed, const FString& Where)
		{
			// A colour's hue as the flags can make it: its brightest band at full, for the dimmer carries the
			// brightness, and none darker than the flags' leak.
			const float Leak = static_cast<float>(Personalities::Profile.FlagLeak);
			const FLinearColor Hue = Designed / FMath::Max3(Designed.R, Designed.G, Designed.B);
			const FLinearColor Made = FixtureColor::TransmissionOf({.Cyan = Channels.Cyan, .Magenta = Channels.Magenta, .Yellow = Channels.Yellow, .Cto = Channels.Cto, .ColorWheel = Channels.ColorWheel}, Personalities::Profile);
			Color.Add(FLinearColor(FMath::Max(Hue.R, Leak), FMath::Max(Hue.G, Leak), FMath::Max(Hue.B, Leak), 1.0f), Made, Where);
			Shutter.Add(1.0, Channels.Shutter, Where);
		}

		/**
		 * Reports every quantity to a test.
		 */
		void Report(FAutomationTestBase& Test) const
		{
			Color.Report(Test);
			Shutter.Report(Test);
		}

	private:
		/**
		 * The colour, to a step of an eight-bit picture.
		 */
		DesignSample::FDeviation Color{TEXT("colour"), 1.0 / 255.0};

		/**
		 * The shutter, which stands open: the looks run on the dimmer.
		 */
		DesignSample::FDeviation Shutter{TEXT("shutter"), 0.0};
	};

	/**
	 * Whether a head's channels lie within what the head can do.
	 */
	bool IsInRange(const FFixtureState& Channels)
	{
		/**
		 * Whether a value is a share, 0 to 1.
		 */
		const auto IsShare = [](const double Value) {
			return Value >= 0.0 && Value <= 1.0;
		};

		return FMath::Abs(Channels.Pan) <= Personalities::Profile.FurthestPan() && Channels.Tilt >= 0.0 && Channels.Tilt <= 180.0 && IsShare(Channels.Dimmer) && IsShare(Channels.Shutter) && Channels.Zoom > 0.0 && Channels.Zoom < 60.0;
	}

	/**
	 * The heads one moment asks for a whole turn after another while their beams swing on: the pan jumps by more than
	 * half a turn where the aim moves by less than a quarter.
	 */
	TArray<int32> HeadsAskedRound(const FShowFrame& Before, const FShowFrame& Now)
	{
		TArray<int32> Heads;

		for (int32 Index = 0; Index < FixtureCount; ++Index)
		{
			const double Turned = Now.Fixtures[Index].Pan - Before.Fixtures[Index].Pan;

			if (FMath::Abs(Turned) > 180.0 && FMath::Abs(FRotator::NormalizeAxis(Turned)) < 90.0)
			{
				Heads.Add(Index);
			}
		}

		return Heads;
	}

	/**
	 * Marks the heads of the stage, the flown banks left out, that a frame lights.
	 */
	void MarkLitStageHeads(const FShowFrame& Frame, TBitArray<>& Lit)
	{
		for (int32 Index = 0; Index < FixtureCount; ++Index)
		{
			const bool bIsFlown = RigLayout::FlownBank(RigLayout::Fixtures()[Index].Group).IsSet();
			Lit[Index] = Lit[Index] || (!bIsFlown && Frame.Fixtures[Index].Dimmer > 0.0);
		}
	}
}

/**
 * What the score asks of the moving heads at any moment: the design's colours, channels a head has, no needless turns
 * and the dark finale. How its light and movement look over the show is `ProgrammeSpec`'s.
 */
BEGIN_DEFINE_SPEC(FFixturesSpec, "Perihelion.Fixtures", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * Compares every head of a sampled moment with the design's, but for the two that light the performer and so play no
 * look (`KeyLightSpec`); whether the sample holds them all.
 */
bool TestMoment(const Perihelion::DesignSample::FMoment& Moment, FHeadDeviations& Deviations)
{
	if (!TestEqual(TEXT("Heads sampled"), Moment.HeadColors.Num(), Perihelion::ReferenceFixtureCount))
	{
		return false;
	}

	const Perihelion::FShowFrame Frame = Perihelion::Score::FrameAt(Moment.Seconds);

	for (int32 Index = 0; Index < Perihelion::ReferenceFixtureCount; ++Index)
	{
		if (Perihelion::Score::LightsThePerformer(Perihelion::RigLayout::Fixtures()[Index]))
		{
			continue;
		}

		Deviations.Add(Frame.Fixtures[Index], Moment.HeadColors[Index], FString::Printf(TEXT("%.3f s head %d"), Moment.Seconds, Index));
	}

	return true;
}

/**
 * Tests every head's channels against their range at a moment; whether all are within it.
 */
bool TestRanges(const double Seconds)
{
	const Perihelion::FShowFrame Frame = Perihelion::Score::FrameAt(Seconds);

	for (int32 Index = 0; Index < Perihelion::FixtureCount; ++Index)
	{
		const Perihelion::FFixtureState& Channels = Frame.Fixtures[Index];

		if (!IsInRange(Channels))
		{
			AddError(FString::Printf(TEXT("Head %d at %.1f s: pan %.2f, tilt %.2f, dimmer %.3f, zoom %.2f, shutter %.3f."), Index, Seconds, Channels.Pan, Channels.Tilt, Channels.Dimmer, Channels.Zoom, Channels.Shutter));
			return false;
		}
	}

	return true;
}

END_DEFINE_SPEC(FFixturesSpec)

void FFixturesSpec::Define()
{
	It(TEXT("colours every head as the design does at every sampled moment, the hue on the flags and the shutter open"), [this]() {
		const TValueOrError<DesignSample::FSample, FString>& Sample = DesignSample::Load();

		if (!TestTrue(Sample.HasError() ? *Sample.GetError() : TEXT("Design sample"), Sample.HasValue()))
		{
			return;
		}

		FHeadDeviations Deviations;

		for (const DesignSample::FMoment& Moment : Sample.GetValue().Moments)
		{
			if (!TestMoment(Moment, Deviations))
			{
				return;
			}
		}

		Deviations.Report(*this);
	});

	It(TEXT("keeps every channel in its range through the whole score"), [this]() {
		constexpr double Apart = 0.7;
		int32 Moment = 0;

		while (Moment * Apart < Score::LoopSeconds && TestRanges(Moment * Apart))
		{
			++Moment;
		}
	});

	It(TEXT("asks no head for a whole turn between two of the desk's steps while its beam swings on"), [this]() {
		constexpr double StepsASecond = 44.0;
		FShowFrame Before = Score::FrameAt(0.0);

		for (int32 Step = 1; Step < Score::LoopSeconds * StepsASecond; ++Step)
		{
			const FShowFrame Now = Score::FrameAt(Step / StepsASecond);
			const TArray<int32> Heads = HeadsAskedRound(Before, Now);

			if (!Heads.IsEmpty())
			{
				AddError(FString::Printf(TEXT("At %.2f s %d heads go round, the first of them head %d, from %.1f° to %.1f°."), Step / StepsASecond, Heads.Num(), Heads[0], Before.Fixtures[Heads[0]].Pan, Now.Fixtures[Heads[0]].Pan));
				return;
			}

			Before = Now;
		}
	});

	It(TEXT("darkens the stage in act 4 but for every second head of the back row, every third of the apron, the rail washes, every sixth of the rear truss and the two behind each jet, and every fourth of each gap column"), [this]() {
		TBitArray<> Lit(false, FixtureCount);

		// A head counts as lit where it lights at any moment of the act, up to its last bar, over which the light
		// crosses into the next act's.
		for (int32 Moment = 0; Moment < 260; ++Moment)
		{
			MarkLitStageHeads(Score::FrameAt(60.0 + Moment / 20.0), Lit);
		}

		// 15 back row, 18 apron, 7 rail washes, 11 rear truss heads and the jets' 12, none of which is among those,
		// and the gap columns' heads in places 2, 6, 10 and 14: four in each innermost column of 15 places, three in
		// the others.
		TestEqual(TEXT("Lit stage heads"), Lit.CountSetBits(), 15 + 18 + 7 + 11 + 12 + 2 * (4 + 3 + 3 + 3 + 3));
	});
}

#endif
