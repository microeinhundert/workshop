#include "Misc/AutomationTest.h"

#include "FixtureAim.h"
#include "FixtureColor.h"
#include "FixturePersonality.h"
#include "RigLights.h"
#include "Score.h"
#include "Tests/DesignSample.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;

	/** How far the score's heads lie from the design's, each quantity against the tolerance a viewer could see. */
	class FHeadDeviations
	{
	public:
		/** Compares a head of a frame with the design's at the same moment. */
		void Add(const FShowFrame& Frame, const int32 Index, const DesignSample::FFixtureRow& Row, const FString& Where)
		{
			const FRigFixture& Fixture = RigLayout::Fixtures()[Index];
			const FFixtureState& Channels = Frame.Fixtures[Index];
			const FTrussState* const Carrier = RigLights::CarrierState(Frame, Fixture);
			const double CarrierTilt = Carrier != nullptr ? Carrier->Tilt : 0.0;
			const FVector Designed = FixtureAim::Direction(Fixture.Mounting, CarrierTilt, FixtureAim::FPanTilt{Row.Pan, Row.Tilt});
			const FVector Pointed = FixtureAim::Direction(Fixture.Mounting, CarrierTilt, FixtureAim::FPanTilt{Channels.Pan, Channels.Tilt});

			// The pan is only defined away from the base's axis, so the aim is compared as the angle between the beams.
			const bool bIsIrisOnRail = Fixture.Carrier == ECarrier::Rail && Frame.Show.Cue.Cue.Focus == ECueFocus::Iris && Frame.Show.Cue.Level > 0.0;
			(bIsIrisOnRail ? IrisAim : Aim).Add(0.0, FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(Designed | Pointed, -1.0, 1.0))), Where);
			(bIsIrisOnRail ? IrisTilt : Tilt).Add(Row.Tilt, Channels.Tilt, Where);
			// The design dimmed a head by its dimmer, its colour's brightness and its shutter's chase; the head dims all of it with its dimmer, its colour from flags that leave a band no darker
			// than their leak.
			const double Brightest = FMath::Max3(Row.Color.R, Row.Color.G, Row.Color.B);
			Dimmer.Add(Row.Dimmer * FMath::Min(Brightest, 1.0) * Row.Shutter, Channels.Dimmer, Where);

			if (Brightest > 0.0)
			{
				const float Leak = static_cast<float>(Personalities::Profile.FlagLeak);
				const FLinearColor Hue = Row.Color / static_cast<float>(Brightest);
				const FLinearColor Made = FixtureColor::TransmissionOf({.Cyan = Channels.Cyan, .Magenta = Channels.Magenta, .Yellow = Channels.Yellow, .Cto = Channels.Cto, .ColorWheel = Channels.ColorWheel}, Personalities::Profile);
				Color.Add(FLinearColor(FMath::Max(Hue.R, Leak), FMath::Max(Hue.G, Leak), FMath::Max(Hue.B, Leak), 1.0f), Made, Where);
			}

			Zoom.Add(Row.Zoom, Channels.Zoom, Where);
			Shutter.Add(1.0, Channels.Shutter, Where);
		}

		/** Reports every quantity to a test. */
		void Report(FAutomationTestBase& Test) const
		{
			for (const DesignSample::FDeviation* const Deviation : {&Aim, &Tilt, &IrisAim, &IrisTilt, &Dimmer, &Color, &Zoom, &Shutter})
			{
				Deviation->Report(Test);
			}
		}

	private:
		DesignSample::FDeviation Aim{TEXT("aim (°)"), 0.1};
		DesignSample::FDeviation Tilt{TEXT("tilt (°)"), 0.1};

		/**
		 * The Iris closes every stage head on one point. The design aimed a rail's heads from their rest position across the stage, so as a rail rocks they missed the point by up to 0.6°; the score
		 * aims them from where they hang, and they meet it.
		 */
		DesignSample::FDeviation IrisAim{TEXT("aim of the rails' heads under the Iris (°)"), 1.0};
		DesignSample::FDeviation IrisTilt{TEXT("tilt of the rails' heads under the Iris (°)"), 1.0};

		/** A tenth of a percent: the finale's picked-out heads sit at a few percent, so a looser bound would let their levels drift unseen. */
		DesignSample::FDeviation Dimmer{TEXT("dimmer"), 0.001};
		DesignSample::FDeviation Color{TEXT("colour"), 1.0 / 255.0};

		/** A hundredth of a degree: the narrowest beams open only 1.2°, so a tenth would hide a change of the lens. */
		DesignSample::FDeviation Zoom{TEXT("zoom (°)"), 0.01};

		/** The chases run on the dimmer, so the shutter stands open. */
		DesignSample::FDeviation Shutter{TEXT("shutter"), 0.0};
	};

	/** Whether a head's channels lie within what the head can do. */
	bool IsInRange(const FFixtureState& Channels)
	{
		const auto IsShare = [](const double Value) {
			return Value >= 0.0 && Value <= 1.0;
		};

		return FMath::Abs(Channels.Pan) <= Personalities::Profile.FurthestPan() && Channels.Tilt >= 0.0 && Channels.Tilt <= 180.0 && IsShare(Channels.Dimmer) && IsShare(Channels.Shutter) && Channels.Zoom > 0.0 && Channels.Zoom < 60.0;
	}

	/**
	 * The heads one moment asks for a whole turn after another while their beams swing on: the pan jumps by more than half a turn where the aim moves by less than a quarter. The rails' heads are
	 * left out: their washes swing through straight down, their own pan axis, where a small swing of the beam is a large turn of the pan whatever its home.
	 */
	TArray<int32> HeadsAskedRound(const FShowFrame& Before, const FShowFrame& Now)
	{
		TArray<int32> Heads;

		for (int32 Index = 0; Index < FixtureCount; ++Index)
		{
			const double Turned = Now.Fixtures[Index].Pan - Before.Fixtures[Index].Pan;
			const bool bGoesRound = FMath::Abs(Turned) > 180.0 && FMath::Abs(FRotator::NormalizeAxis(Turned)) < 90.0;

			if (bGoesRound && RigLayout::Fixtures()[Index].Group != EFixtureGroup::Rails)
			{
				Heads.Add(Index);
			}
		}

		return Heads;
	}

	/** Marks the heads of the stage, the flown banks left out, that a frame lights. */
	void MarkLitStageHeads(const FShowFrame& Frame, TBitArray<>& Lit)
	{
		for (int32 Index = 0; Index < FixtureCount; ++Index)
		{
			const bool bIsFlown = RigLayout::FlownBank(RigLayout::Fixtures()[Index].Group).IsSet();
			Lit[Index] = Lit[Index] || (!bIsFlown && Frame.Fixtures[Index].Dimmer > 0.0);
		}
	}
}

BEGIN_DEFINE_SPEC(FFixturesSpec, "Perihelion.Fixtures", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** Compares every head of a sampled moment with the design's; whether the sample holds them all. */
bool TestMoment(const Perihelion::DesignSample::FMoment& Moment, FHeadDeviations& Deviations)
{
	if (!TestEqual(TEXT("Heads sampled"), Moment.Fixtures.Num(), Perihelion::ReferenceFixtureCount))
	{
		return false;
	}

	const Perihelion::FShowFrame Frame = Perihelion::Score::FrameAt(Moment.Seconds, false);

	for (int32 Index = 0; Index < Perihelion::ReferenceFixtureCount; ++Index)
	{
		Deviations.Add(Frame, Index, Moment.Fixtures[Index], FString::Printf(TEXT("%.3f s head %d"), Moment.Seconds, Index));
	}

	return true;
}

/** Tests every head's channels against their range at a moment; whether all are within it. */
bool TestRanges(const double Seconds)
{
	const Perihelion::FShowFrame Frame = Perihelion::Score::FrameAt(Seconds, false);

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
	It(TEXT("aims, dims, colours, zooms and chases every head as the design does at every sampled moment, the chases and the colour's brightness on the dimmer and the hue on the flags"), [this]() {
		const TValueOrError<DesignSample::FSample, FString>& Sample = DesignSample::Load();

		if (!TestTrue(Sample.HasError() ? *Sample.GetError() : TEXT("Design sample"), Sample.HasValue()))
		{
			return;
		}

		FHeadDeviations Deviations;

		for (const DesignSample::FMoment& Moment : Sample.GetValue().Moments)
		{
			if (!Moment.bIsSolo && !TestMoment(Moment, Deviations))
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
		FShowFrame Before = Score::FrameAt(0.0, false);

		for (int32 Step = 1; Step < Score::LoopSeconds * StepsASecond; ++Step)
		{
			const FShowFrame Now = Score::FrameAt(Step / StepsASecond, false);
			const TArray<int32> Heads = HeadsAskedRound(Before, Now);

			if (!Heads.IsEmpty())
			{
				AddError(FString::Printf(TEXT("At %.2f s %d heads go round, the first of them head %d, from %.1f° to %.1f°."), Step / StepsASecond, Heads.Num(), Heads[0], Before.Fixtures[Heads[0]].Pan, Now.Fixtures[Heads[0]].Pan));
				return;
			}

			Before = Now;
		}
	});

	It(TEXT("darkens the stage in act 4 but for every second head of the back row, every third of the apron, the rail washes, every sixth of the rear truss and every fourth of each gap column"), [this]() {
		TBitArray<> Lit(false, FixtureCount);

		// The circuit chases run on the dimmer, so a head counts as lit where it lights at any moment of the act without an answer cue, a second in from either end: 61 to 74 s, 20 times a second.
		for (int32 Moment = 0; Moment < 260; ++Moment)
		{
			const FShowFrame Frame = Score::FrameAt(61.0 + Moment / 20.0, false);

			if (Frame.Show.Cue.Level <= 0.0)
			{
				MarkLitStageHeads(Frame, Lit);
			}
		}

		// 15 back row, 18 apron, 7 rail washes and 11 rear truss heads, and the gap columns' heads in places 2, 6, 10 and 14: four in each innermost column of 15 places, three in the others.
		TestEqual(TEXT("Lit stage heads"), Lit.CountSetBits(), 15 + 18 + 7 + 11 + 2 * (4 + 3 + 3 + 3 + 3));
	});
}

#endif
