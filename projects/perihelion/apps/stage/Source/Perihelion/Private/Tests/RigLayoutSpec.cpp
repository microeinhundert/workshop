#include "Misc/AutomationTest.h"

#include "RigLayout.h"
#include "Tests/DesignSample.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The plot: which heads and laser projectors the rig holds, where each hangs and what carries it.
 */
BEGIN_DEFINE_SPEC(FRigLayoutSpec, "Perihelion.RigLayout", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FRigLayoutSpec)

void FRigLayoutSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("Fixtures"), [this]() {
		It(TEXT("holds 498 heads in ten groups of 55, 65, 49, 26, 29, 48, 32, 48, 32 and the gap columns' 114"), [this]() {
			const TConstArrayView<FRigFixture> Fixtures = RigLayout::Fixtures();
			const int32 Expected[] = {55, 65, 49, 26, 29, 48, 32, 48, 32, 114};
			int32 Counts[FixtureGroupCount] = {};

			for (const FRigFixture& Fixture : Fixtures)
			{
				++Counts[static_cast<int32>(Fixture.Group)];
			}

			TestEqual(TEXT("Heads"), Fixtures.Num(), 498);
			TestEqual(TEXT("Heads outside the gap columns"), ReferenceFixtureCount, 384);

			for (int32 Group = 0; Group < FixtureGroupCount; ++Group)
			{
				TestEqual(*FString::Printf(TEXT("Group %d"), Group), Counts[Group], Expected[Group]);
			}
		});

		It(TEXT("hangs every head where the design places it"), [this]() {
			const TValueOrError<DesignSample::FSample, FString>& Sample = DesignSample::Load();

			if (!TestTrue(Sample.HasError() ? *Sample.GetError() : TEXT("Design sample"), Sample.HasValue()))
			{
				return;
			}

			const TArray<DesignSample::FRigRow>& Rig = Sample.GetValue().Rig;
			const TConstArrayView<FRigFixture> Fixtures = RigLayout::Fixtures();

			if (!TestEqual(TEXT("Heads outside the gap columns"), ReferenceFixtureCount, Rig.Num()))
			{
				return;
			}

			DesignSample::FDeviation Position(TEXT("position (m)"), 0.001);
			DesignSample::FDeviation PlanX(TEXT("plan x (m)"), 0.001);

			for (int32 Index = 0; Index < Rig.Num(); ++Index)
			{
				const FRigFixture& Fixture = Fixtures[Index];
				const DesignSample::FRigRow& Row = Rig[Index];
				const FString Where = FString::Printf(TEXT("Head %d"), Index);

				TestEqual(*(Where + TEXT(" group")), static_cast<int32>(Fixture.Group), Row.Group);
				TestEqual(*(Where + TEXT(" cell")), Fixture.Cell, Row.Cell);
				TestEqual(*(Where + TEXT(" mounting")), static_cast<int32>(Fixture.Mounting), Row.Mounting);
				TestEqual(*(Where + TEXT(" carrier")), static_cast<int32>(Fixture.Carrier.Kind), static_cast<int32>(Row.Carrier.Kind));
				TestEqual(*(Where + TEXT(" carrier index")), Fixture.Carrier.Index, Row.Carrier.Index);
				Position.Add(0.0, FVector::Distance(Fixture.Position, Row.Position), Where);
				PlanX.Add(Row.PlanX, Fixture.PlanPosition.X, Where);
			}

			Position.Report(*this);
			PlanX.Report(*this);
		});

		It(TEXT("keeps the apron clear of the pyro units"), [this]() {
			for (const FRigFixture& Fixture : RigLayout::Fixtures())
			{
				if (Fixture.Group == EFixtureGroup::Apron)
				{
					const double Distance = FMath::Abs(Fixture.PlanPosition.X);
					const bool bIsClear = FMath::Abs(Distance - 6.0) >= 0.8 && FMath::Abs(Distance - 13.2) >= 0.8 && FMath::Abs(Distance - 15.6) >= 0.8 && FMath::Abs(Distance - 20.4) >= 0.8 && FMath::Abs(Distance - 25.2) >= 0.8;
					TestTrue(*FString::Printf(TEXT("Apron head at x = %.2f"), Fixture.PlanPosition.X), bIsClear);
				}
			}
		});
	});

	Describe(TEXT("Carriers"), [this]() {
		It(TEXT("spaces the seven rails 10 m apart, the outer ones nearer the wall"), [this]() {
			const TConstArrayView<FRail> Rails = RigLayout::Rails();

			if (!TestEqual(TEXT("Rails"), Rails.Num(), 7))
			{
				return;
			}

			TestEqual(TEXT("Outer left rail"), Rails[0].Position, FVector(-30.0, 17.6, -2.85), 1e-6f);
			TestEqual(TEXT("Centre rail"), Rails[3].Position, FVector(0.0, 17.6, 2.4), 1e-6f);
		});

		It(TEXT("flies 20 battens in banks of 6, 4, 6 and 4, 18 m apart"), [this]() {
			const TConstArrayView<FFlownBatten> Battens = RigLayout::FlownBattens();
			int32 Banks[FlownBankCount] = {};

			for (const FFlownBatten& Batten : Battens)
			{
				++Banks[Batten.Bank];
			}

			if (!TestEqual(TEXT("Battens"), Battens.Num(), 20))
			{
				return;
			}

			TestEqual(TEXT("Front bank"), Banks[0], 6);
			TestEqual(TEXT("Second bank"), Banks[1], 4);
			TestEqual(TEXT("Third bank"), Banks[2], 6);
			TestEqual(TEXT("Rear bank"), Banks[3], 4);
			TestEqual(TEXT("First batten"), Battens[0].Position, FVector(-5.0, 16.0, 8.0), 1e-6f);
			TestEqual(TEXT("Last batten"), Battens[19].Position, FVector(20.0, 16.0, 62.0), 1e-6f);
		});

		It(TEXT("lists the seven rails and then the 20 flown battens as the carriers that move"), [this]() {
			const TConstArrayView<FCarrier> Carriers = RigLayout::MovingCarriers();

			if (!TestEqual(TEXT("Carriers"), Carriers.Num(), 27))
			{
				return;
			}

			TestTrue(TEXT("First rail"), Carriers[0] == FCarrier{ECarrierKind::Rail, 0});
			TestTrue(TEXT("Last rail"), Carriers[6] == FCarrier{ECarrierKind::Rail, 6});
			TestTrue(TEXT("First batten"), Carriers[7] == FCarrier{ECarrierKind::FlownBatten, 0});
			TestTrue(TEXT("Last batten"), Carriers[26] == FCarrier{ECarrierKind::FlownBatten, 19});
		});

		It(TEXT("takes a place on a rail or a flown batten to where that one alone hangs in a frame"), [this]() {
			FShowFrame Frame;
			Frame.Rails[6] = {.Height = 12.0, .Tilt = 90.0};
			Frame.Flown[6] = {.Height = 9.0, .Tilt = -90.0};
			const FVector Place(2.0, 0.0, 0.5);

			// The outer right rail hangs 30 m out at z -2.85; the seventh batten is the second bank's inner left one.
			TestEqual(TEXT("On the rail"), RigLayout::CarrierTransform(Frame, FCarrier{ECarrierKind::Rail, 6}).TransformPosition(Place), FVector(30.0, 14.0, -2.35), 1e-6f);
			TestEqual(TEXT("On the batten"), RigLayout::CarrierTransform(Frame, FCarrier{ECarrierKind::FlownBatten, 6}).TransformPosition(Place), FVector(-10.0, 7.0, 26.5), 1e-6f);
		});

		It(TEXT("leaves a place on a fixed carrier where the plan has it, whatever hangs in the frame"), [this]() {
			FShowFrame Frame;
			Frame.Rails[0] = {.Height = 12.0, .Tilt = 90.0};
			Frame.Flown[0] = {.Height = 9.0, .Tilt = -90.0, .Travel = 1.0};
			const FVector Place(2.0, 3.0, 0.5);

			TestTrue(TEXT("Its state"), RigLayout::CarrierState(Frame, FCarrier()) == FTrussState());
			TestEqual(TEXT("The place"), RigLayout::CarrierTransform(Frame, FCarrier()).TransformPosition(Place), Place, 1e-6f);
		});

		It(TEXT("names the flown bank of the flown groups only"), [this]() {
			TestFalse(TEXT("Apron"), RigLayout::FlownBank(EFixtureGroup::Apron).IsSet());
			TestFalse(TEXT("Back row"), RigLayout::FlownBank(EFixtureGroup::BackRow).IsSet());
			TestEqual(TEXT("Front bank"), RigLayout::FlownBank(EFixtureGroup::FlownFront).Get(-1), 0);
			TestEqual(TEXT("Rear bank"), RigLayout::FlownBank(EFixtureGroup::FlownRear).Get(-1), 3);
		});
	});

	Describe(TEXT("LaserProjectors"), [this]() {
		It(TEXT("mounts three mirrored pairs, then two projectors in each gap column"), [this]() {
			const TConstArrayView<FLaserProjector> Projectors = RigLayout::LaserProjectors();

			if (!TestEqual(TEXT("Projectors"), Projectors.Num(), 26))
			{
				return;
			}

			TestEqual(TEXT("Projectors outside the gap columns"), ReferenceLaserProjectorCount, 6);

			for (const FLaserProjector& Projector : Projectors)
			{
				const FString Where = FString::Printf(TEXT("Projector %d"), Projector.Index);

				if (Projector.Index < 6)
				{
					TestEqual(*(Where + TEXT(" bank")), static_cast<int32>(Projector.Bank), Projector.Index / 2);
					TestFalse(*(Where + TEXT(" gap")), Projector.Gap.IsSet());
					continue;
				}

				const int32 Gap = (Projector.Index - 6) / 2;
				const FGapColumn& Column = RigLayout::GapColumns()[Gap];
				TestTrue(*(Where + TEXT(" bank")), Projector.Bank == ELaserBank::Gaps);
				TestEqual(*(Where + TEXT(" gap")), Projector.Gap.Get(-1), Gap);
				TestEqual(*(Where + TEXT(" side")), Projector.Side, Column.Side);
				TestEqual(*(Where + TEXT(" housing")), Projector.Housing, Column.PlaceAt(Column.ProjectorPlaces[(Projector.Index - 6) % 2]), 1e-6f);
			}

			TestEqual(TEXT("Low right housing"), Projectors[1].Housing, FVector(8.4, 4.7, 1.8), 1e-6f);
			TestEqual(TEXT("Upper left housing"), Projectors[4].Housing, FVector(-15.0, 19.9, 1.6), 1e-6f);
		});

		It(TEXT("turns every housing on its mount toward the audience, the left side's the mirror of the right's, its aperture on its front"), [this]() {
			const TConstArrayView<FLaserProjector> Projectors = RigLayout::LaserProjectors();

			for (const FLaserProjector& Projector : Projectors)
			{
				const FVector Front = Projector.Aperture() - Projector.Housing;
				TestEqual(*FString::Printf(TEXT("Projector %d's aperture off its housing's centre"), Projector.Index), Front.Size(), 0.218, 1e-6);
				TestTrue(*FString::Printf(TEXT("Projector %d faces the audience"), Projector.Index), Front.GetSafeNormal().Z > 0.9);
			}

			const FVector Left = Projectors[0].Aperture() - Projectors[0].Housing;
			const FVector Right = Projectors[1].Aperture() - Projectors[1].Housing;
			TestEqual(TEXT("The low pair mirror each other"), Left, Right * FVector(-1.0, 1.0, 1.0), 1e-6f);
			TestTrue(TEXT("The low pair look up"), Right.Y > 0.0);
			TestTrue(TEXT("The low pair look in"), Right.X < 0.0);

			// The upper pair hang nearly 20 m up and look down over the audience.
			TestTrue(TEXT("The upper pair look down"), Projectors[4].Aperture().Y < Projectors[4].Housing.Y);
		});
	});
}

#endif
