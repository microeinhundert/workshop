#include "Misc/AutomationTest.h"

#include "FixtureColor.h"
#include "Score.h"
#include "Tests/DesignSample.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * A colour's hue as a head's flags can make it, its brightest band at full (the dimmer carries the brightness) and none darker than the flags' leak.
	 */
	FLinearColor HueOf(const FLinearColor& Color)
	{
		const float Leak = static_cast<float>(Perihelion::Personalities::Profile.FlagLeak);
		const FLinearColor Hue = Color / FMath::Max3(Color.R, Color.G, Color.B);

		return FLinearColor(FMath::Max(Hue.R, Leak), FMath::Max(Hue.G, Leak), FMath::Max(Hue.B, Leak), 1.0f);
	}

	/**
	 * The colour a head's flags, correction and wheel let through of its source's white.
	 */
	FLinearColor MadeBy(const Perihelion::FFixtureState& Channels)
	{
		return Perihelion::FixtureColor::TransmissionOf({.Cyan = Channels.Cyan, .Magenta = Channels.Magenta, .Yellow = Channels.Yellow, .Cto = Channels.Cto, .ColorWheel = Channels.ColorWheel}, Perihelion::Personalities::Profile);
	}

	/**
	 * Whether the channels the score plays on a head are ones a head has.
	 */
	bool IsInRange(const Perihelion::FFixtureState& Channels)
	{
		return FMath::IsWithinInclusive(Channels.Pan, -180.0, 180.0) && FMath::IsWithinInclusive(Channels.Tilt, 0.0, 180.0) && FMath::IsWithinInclusive(Channels.Dimmer, 0.0, 1.0) && FMath::IsWithinInclusive(Channels.Shutter, 0.0, 1.0) && Channels.Zoom > 0.0 &&
			   Channels.Zoom < 60.0;
	}
}

BEGIN_DEFINE_SPEC(FFixturesSpec, "Perihelion.Fixtures", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FFixturesSpec)

void FFixturesSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("colours every head as the design does at every sampled moment, the hue on the flags and the shutter open"), [this]() {
		const TValueOrError<DesignSample::FSample, FString>& Sample = DesignSample::Load();

		if (!TestTrue(Sample.HasError() ? *Sample.GetError() : TEXT("Design sample"), Sample.HasValue()))
		{
			return;
		}

		DesignSample::FDeviation Color(TEXT("colour"), 1.0 / 255.0);
		DesignSample::FDeviation Shutter(TEXT("shutter"), 0.0);

		for (const DesignSample::FMoment& Moment : Sample.GetValue().Moments)
		{
			if (Moment.bIsSolo)
			{
				continue;
			}

			if (!TestEqual(TEXT("Heads sampled"), Moment.HeadColors.Num(), ReferenceFixtureCount))
			{
				return;
			}

			const FShowFrame Frame = Score::FrameAt(Moment.Seconds, false);

			for (int32 Index = 0; Index < ReferenceFixtureCount; ++Index)
			{
				const FFixtureState& Channels = Frame.Fixtures[Index];
				const FString Where = FString::Printf(TEXT("%.3f s head %d"), Moment.Seconds, Index);
				Color.Add(HueOf(Moment.HeadColors[Index]), MadeBy(Channels), Where);
				Shutter.Add(1.0, Channels.Shutter, Where);
			}
		}

		Color.Report(*this);
		Shutter.Report(*this);
	});

	It(TEXT("keeps every channel in its range through the whole score"), [this]() {
		for (int32 Step = 0; Step < 129; ++Step)
		{
			const double Seconds = Step * 0.7;
			const FShowFrame Frame = Score::FrameAt(Seconds, false);

			for (int32 Index = 0; Index < FixtureCount; ++Index)
			{
				const FFixtureState& Channels = Frame.Fixtures[Index];

				if (!IsInRange(Channels))
				{
					AddError(FString::Printf(TEXT("Head %d at %.1f s: pan %.2f, tilt %.2f, dimmer %.3f, zoom %.2f, shutter %.3f."), Index, Seconds, Channels.Pan, Channels.Tilt, Channels.Dimmer, Channels.Zoom, Channels.Shutter));
					return;
				}
			}
		}
	});

	It(TEXT("darkens the stage in act 4 but for every second head of the back row, every third of the apron, the rail washes, every sixth of the rear truss and every fourth of each gap column"), [this]() {
		const TConstArrayView<FRigFixture> Fixtures = RigLayout::Fixtures();
		TBitArray<> bIsLit(false, FixtureCount);

		// A head counts as lit where it lights at any moment of the act, up to its last bar, over which the light crosses into the next act's.
		for (int32 Step = 0; Step < 260; ++Step)
		{
			const FShowFrame Frame = Score::FrameAt(60.0 + Step * 0.05, false);

			for (int32 Index = 0; Index < FixtureCount; ++Index)
			{
				bIsLit[Index] = bIsLit[Index] || (!RigLayout::FlownBank(Fixtures[Index].Group).IsSet() && Frame.Fixtures[Index].Dimmer > 0.0);
			}
		}

		const int32 Lit = bIsLit.CountSetBits();

		// 15 back row, 18 apron, 7 rail washes and 11 rear truss heads, and the gap columns' heads in places 2, 6, 10 and 14: four in each innermost column of 15 places, three in the others.
		TestEqual(TEXT("Lit stage heads"), Lit, 15 + 18 + 7 + 11 + 2 * (4 + 3 + 3 + 3 + 3));
	});
}

#endif
