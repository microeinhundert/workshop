#include "Misc/AutomationTest.h"

#include "FixtureAim.h"
#include "FixtureColor.h"
#include "FixturePersonality.h"
#include "Score.h"
#include "Tests/DesignSample.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FFixturesSpec, "Perihelion.Fixtures", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The heads one moment asks for a whole turn after another while their beams swing on: the pan jumps by more than half a turn where the aim moves by less than a quarter. The rails' heads are left
 * out: their washes swing through straight down, their own pan axis, where a small swing of the beam is a large turn of the pan whatever its home.
 */
static TArray<int32> HeadsAskedRound(const Perihelion::FShowFrame& Before, const Perihelion::FShowFrame& Now)
{
	TArray<int32> Heads;

	for (int32 Index = 0; Index < Perihelion::FixtureCount; ++Index)
	{
		const double Turned = Now.Fixtures[Index].Pan - Before.Fixtures[Index].Pan;
		const bool bGoesRound = FMath::Abs(Turned) > 180.0 && FMath::Abs(FRotator::NormalizeAxis(Turned)) < 90.0;

		if (bGoesRound && Perihelion::RigLayout::Fixtures()[Index].Group != Perihelion::EFixtureGroup::Rails)
		{
			Heads.Add(Index);
		}
	}

	return Heads;
}

END_DEFINE_SPEC(FFixturesSpec)

void FFixturesSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("aims, dims, colours, zooms and chases every head as the design does at every sampled moment, the chases and the colour's brightness on the dimmer and the hue on the flags"), [this]() {
		const TValueOrError<DesignSample::FSample, FString>& Sample = DesignSample::Load();

		if (!TestTrue(Sample.HasError() ? *Sample.GetError() : TEXT("Design sample"), Sample.HasValue()))
		{
			return;
		}

		const TConstArrayView<FRigFixture> Fixtures = RigLayout::Fixtures();
		DesignSample::FDeviation Aim(TEXT("aim (°)"), 0.1);
		DesignSample::FDeviation Tilt(TEXT("tilt (°)"), 0.1);
		// The Iris closes every stage head on one point. The design aimed a rail's heads from their rest position across the stage, so as a rail rocks they missed the point by up to 0.6°; the score
		// aims them from where they hang, and they meet it.
		DesignSample::FDeviation IrisAim(TEXT("aim of the rails' heads under the Iris (°)"), 1.0);
		DesignSample::FDeviation IrisTilt(TEXT("tilt of the rails' heads under the Iris (°)"), 1.0);
		// A tenth of a percent: the finale's picked-out heads sit at a few percent, so a looser bound would let their levels drift unseen.
		DesignSample::FDeviation Dimmer(TEXT("dimmer"), 0.001);
		DesignSample::FDeviation Color(TEXT("colour"), 1.0 / 255.0);
		// A hundredth of a degree: the narrowest beams open only 1.2°, so a tenth would hide a change of the lens.
		DesignSample::FDeviation Zoom(TEXT("zoom (°)"), 0.01);
		// The chases run on the dimmer, so the shutter stands open.
		DesignSample::FDeviation Shutter(TEXT("shutter"), 0.0);

		for (const DesignSample::FMoment& Moment : Sample.GetValue().Moments)
		{
			if (Moment.bIsSolo)
			{
				continue;
			}

			if (!TestEqual(TEXT("Heads sampled"), Moment.Fixtures.Num(), ReferenceFixtureCount))
			{
				return;
			}

			const FShowFrame Frame = Score::FrameAt(Moment.Seconds, false);

			for (int32 Index = 0; Index < ReferenceFixtureCount; ++Index)
			{
				const FRigFixture& Fixture = Fixtures[Index];
				const FFixtureState& Channels = Frame.Fixtures[Index];
				const DesignSample::FFixtureRow& Row = Moment.Fixtures[Index];
				const double CarrierTilt = Fixture.Carrier == ECarrier::Rail ? Frame.Rails[Fixture.CarrierIndex].Tilt : Fixture.Carrier == ECarrier::FlownBatten ? Frame.Flown[Fixture.CarrierIndex].Tilt : 0.0;
				const FVector Designed = FixtureAim::Direction(Fixture.Mounting, CarrierTilt, FixtureAim::FPanTilt{Row.Pan, Row.Tilt});
				const FVector Pointed = FixtureAim::Direction(Fixture.Mounting, CarrierTilt, FixtureAim::FPanTilt{Channels.Pan, Channels.Tilt});
				const FString Where = FString::Printf(TEXT("%.3f s head %d"), Moment.Seconds, Index);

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
		}

		Aim.Report(*this);
		Tilt.Report(*this);
		IrisAim.Report(*this);
		IrisTilt.Report(*this);
		Dimmer.Report(*this);
		Color.Report(*this);
		Zoom.Report(*this);
		Shutter.Report(*this);
	});

	It(TEXT("keeps every channel in its range through the whole score"), [this]() {
		for (double Seconds = 0.0; Seconds < Score::LoopSeconds; Seconds += 0.7)
		{
			const FShowFrame Frame = Score::FrameAt(Seconds, false);

			for (int32 Index = 0; Index < FixtureCount; ++Index)
			{
				const FFixtureState& Channels = Frame.Fixtures[Index];
				const bool bIsInRange = FMath::Abs(Channels.Pan) <= Personalities::Profile.FurthestPan() && Channels.Tilt >= 0.0 && Channels.Tilt <= 180.0 && Channels.Dimmer >= 0.0 && Channels.Dimmer <= 1.0 && Channels.Shutter >= 0.0 &&
										Channels.Shutter <= 1.0 && Channels.Zoom > 0.0 && Channels.Zoom < 60.0;

				if (!bIsInRange)
				{
					AddError(FString::Printf(TEXT("Head %d at %.1f s: pan %.2f, tilt %.2f, dimmer %.3f, zoom %.2f, shutter %.3f."), Index, Seconds, Channels.Pan, Channels.Tilt, Channels.Dimmer, Channels.Zoom, Channels.Shutter));
					return;
				}
			}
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
		const TConstArrayView<FRigFixture> Fixtures = RigLayout::Fixtures();
		TBitArray<> bIsLit(false, FixtureCount);

		// The circuit chases run on the dimmer, so a head counts as lit where it lights at any moment of the act without an answer cue, a second in from either end.
		for (double Seconds = 61.0; Seconds < 74.0; Seconds += 0.05)
		{
			const FShowFrame Frame = Score::FrameAt(Seconds, false);

			if (Frame.Show.Cue.Level > 0.0)
			{
				continue;
			}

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
