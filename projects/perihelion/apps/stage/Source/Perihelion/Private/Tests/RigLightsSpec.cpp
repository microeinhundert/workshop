#include "Misc/AutomationTest.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"

#include "FixtureAim.h"
#include "PerihelionStage.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "Score.h"
#include "StagePart.h"
#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FRigLightsSpec, "Perihelion.RigLights", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A millimetre in Unreal's centimetres. */
static constexpr double Millimetre = 0.1;

/** The world the stage stands in while a test runs. */
UWorld* World = nullptr;

/** The stage, built from the Generator's meshes. */
APerihelionStage* Stage = nullptr;

/** One of the stage's components by its name. */
template <typename TComponent> TComponent* Find(const FString& Name) const
{
	return FindObjectFast<TComponent>(Stage, FName(*Name));
}

/** Hands a frame to every part, as the stage's tick does. */
void Show(const Perihelion::FShowFrame& Frame) const
{
	for (UPerihelionStagePart* const Part : TInlineComponentArray<UPerihelionStagePart*>(Stage))
	{
		Part->ShowFrame(Frame);
	}
}

/** The angle between two directions, degrees. */
static double DegreesBetween(const FVector& A, const FVector& B)
{
	return FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(A.GetSafeNormal().Dot(B.GetSafeNormal()), -1.0, 1.0)));
}

/** A head's state with the given output and zoom, in a fixed colour. */
static Perihelion::FFixtureState Head(const double Dimmer, const double Shutter, const double Zoom)
{
	Perihelion::FFixtureState State;
	State.Dimmer = Dimmer;
	State.Shutter = Shutter;
	State.Zoom = Zoom;
	State.Color = FLinearColor(0.2f, 0.5f, 1.0f);
	return State;
}

/** Tests every head's light against the design of a frame: where it stands and aims, and how it shines. */
void TestLightsShow(const double Seconds)
{
	using namespace Perihelion;

	const FShowFrame Frame = Score::FrameAt(Seconds, false);
	Show(Frame);

	int32 Lit = 0;
	int32 Wrong = 0;

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		const FRigFixture& Fixture = RigLayout::Fixtures()[Index];
		const FFixtureState& State = Frame.Fixtures[Index];
		const USpotLightComponent* const Light = Find<USpotLightComponent>(FString::Printf(TEXT("FixtureLight%03d"), Index));

		if (!TestNotNull(FString::Printf(TEXT("Head %d's light"), Index), Light))
		{
			return;
		}

		const RigLights::FHeadLight Design = RigLights::LightFor(State);
		const FString At = FString::Printf(TEXT("At %.2f s, head %d"), Seconds, Index);

		if (!Design.bIsLit)
		{
			Wrong += !TestFalse(At + TEXT(" is dark and hidden"), Light->IsVisible());
			continue;
		}

		++Lit;
		const FTrussState* const Carrier = RigLights::CarrierState(Frame, Fixture);
		const FVector Aim = StageSpace::Direction(FixtureAim::Direction(Fixture.Mounting, Carrier ? Carrier->Tilt : 0.0, {State.Pan, State.Tilt}));
		const double Off = DegreesBetween(Light->GetForwardVector(), Aim);
		const FVector Lens = StageSpace::Position(RigLights::PoseFor(Fixture, State, Carrier).Lens);

		Wrong += !TestTrue(At + TEXT(" shines"), Light->IsVisible());
		Wrong += !TestTrue(FString::Printf(TEXT("%s aims %.3f degrees off its channels"), *At, Off), Off <= 0.1);
		Wrong += !TestTrue(At + TEXT(" leaves its lens"), Light->GetComponentLocation().Equals(Lens, Millimetre));
		Wrong += !TestEqual(At + TEXT("'s intensity, candela"), static_cast<double>(Light->Intensity), Design.Candelas, FMath::Max(Design.Candelas * 1e-4, 1e-3));
		Wrong += !TestEqual(At + TEXT("'s outer cone"), static_cast<double>(Light->OuterConeAngle), Design.OuterConeDegrees, 1e-3);
		// A light keeps its colour as 8-bit sRGB: within one step of it.
		const FColor Color = Design.Color.ToFColor(true);
		const bool bIsColor = FMath::Abs(Light->LightColor.R - Color.R) <= 1 && FMath::Abs(Light->LightColor.G - Color.G) <= 1 && FMath::Abs(Light->LightColor.B - Color.B) <= 1;
		Wrong += !TestTrue(FString::Printf(TEXT("%s's colour %s, designed %s"), *At, *Light->LightColor.ToString(), *Color.ToString()), bIsColor);

		if (Wrong > 8)
		{
			return;
		}
	}

	AddInfo(FString::Printf(TEXT("At %.2f s %d heads shine"), Seconds, Lit));
	TestTrue(FString::Printf(TEXT("At %.2f s some heads shine"), Seconds), Lit > 0);
}

END_DEFINE_SPEC(FRigLightsSpec)

void FRigLightsSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("LightFor"), [this]() {
		It(TEXT("spreads the head's flux over its beam's solid angle, in candela"), [this]() {
			// A 4 degree beam spans 2π(1 - cos 2°) = 0.0038275 sr: half of 2,000 lm over it is 261,264 cd.
			const RigLights::FHeadLight Half = RigLights::LightFor(Head(0.5, 1.0, 4.0));
			TestTrue(TEXT("A head at half shines"), Half.bIsLit);
			TestEqual(TEXT("Candela at half, 4 degrees"), Half.Candelas, 261264.0, 30.0);

			// A 20 degree wash spans 0.095456 sr: 2,000 lm at full is 20,952 cd.
			TestEqual(TEXT("Candela at full, 20 degrees"), RigLights::LightFor(Head(1.0, 1.0, 20.0)).Candelas, 20952.0, 3.0);

			// The shutter cuts the output as the dimmer does.
			TestEqual(TEXT("Candela with the shutter half open"), RigLights::LightFor(Head(1.0, 0.5, 4.0)).Candelas, 261264.0, 30.0);
		});

		It(TEXT("draws a cone of half the zoom with a hot core over its inner half"), [this]() {
			const RigLights::FHeadLight Light = RigLights::LightFor(Head(1.0, 1.0, 6.0));
			TestEqual(TEXT("Outer half angle"), Light.OuterConeDegrees, 3.0, 1e-9);
			TestEqual(TEXT("Inner half angle"), Light.InnerConeDegrees, 1.5, 1e-9);
		});

		It(TEXT("keeps the head's colour and lights the lens with it"), [this]() {
			const RigLights::FHeadLight Light = RigLights::LightFor(Head(0.5, 1.0, 6.0));
			TestTrue(TEXT("Colour"), Light.Color.Equals(FLinearColor(0.2f, 0.5f, 1.0f), 1.0f / 255.0f));
			TestTrue(TEXT("Lens light, half of 4,000 nits in the colour"), Light.LensLight.Equals(FLinearColor(400.0f, 1000.0f, 2000.0f), 0.01f));
		});

		It(TEXT("leaves a head dark below a 255th of its output"), [this]() {
			TestFalse(TEXT("Dimmer at 0"), RigLights::LightFor(Head(0.0, 1.0, 6.0)).bIsLit);
			TestFalse(TEXT("Shutter closed"), RigLights::LightFor(Head(1.0, 0.0, 6.0)).bIsLit);
			TestTrue(TEXT("Lens of a dark head"), RigLights::LightFor(Head(0.0, 1.0, 6.0)).LensLight.Equals(FLinearColor::Black));
		});
	});

	Describe(TEXT("PoseFor"), [this]() {
		It(TEXT("puts the lens .3 m out along the beam from the pivot"), [this]() {
			const FRigFixture& Apron = RigLayout::Fixtures()[0];
			FFixtureState State = Head(1.0, 1.0, 6.0);
			State.Pan = 30.0;
			State.Tilt = 60.0;

			const RigLights::FHeadPose Pose = RigLights::PoseFor(Apron, State, nullptr);
			const FVector Beam = FixtureAim::Direction(Apron.Mounting, 0.0, {30.0, 60.0});

			TestEqual(TEXT("Pivot"), Pose.Pivot, Apron.PlanPosition, 1e-6);
			TestEqual(TEXT("Beam"), Pose.Beam, Beam, 1e-9);
			TestEqual(TEXT("Lens"), Pose.Lens, Apron.PlanPosition + 0.3 * Beam, 1e-6);
		});
	});

	Describe(TEXT("The rig's lights"), [this]() {
		BeforeEach([this]() {
			World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("RigLightsSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			Stage = World->SpawnActor<APerihelionStage>();
		});

		AfterEach([this]() {
			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
			World = nullptr;
			Stage = nullptr;
		});

		It(TEXT("hang one spot light under MegaLights for each of the 384 heads"), [this]() {
			int32 Lights = 0;

			for (int32 Index = 0; Index < FixtureCount; ++Index)
			{
				const USpotLightComponent* const Light = Find<USpotLightComponent>(FString::Printf(TEXT("FixtureLight%03d"), Index));
				Lights += Light != nullptr && Light->bAllowMegaLights && Light->Mobility == EComponentMobility::Movable;
			}

			TestEqual(TEXT("Movable MegaLights spot lights"), Lights, 384);
		});

		It(TEXT("aim, place, colour and dim every light as its head's channels say, at the busiest and a quiet moment of the show"), [this]() {
			TestLightsShow(41.75);
			TestLightsShow(82.0);
		});

		It(TEXT("light each head's lens with its beam's colour and output"), [this]() {
			const FShowFrame Frame = Score::FrameAt(41.75, false);
			Show(Frame);

			const UInstancedStaticMeshComponent* const Heads = Find<UInstancedStaticMeshComponent>(TEXT("FixtureHeads"));

			if (!TestNotNull(TEXT("The heads (the Generator wrote their mesh)"), Heads) || !TestEqual(TEXT("Heads"), Heads->GetInstanceCount(), FixtureCount))
			{
				return;
			}

			for (const int32 Index : {0, 70, 130, 200, 300, 383})
			{
				const FLinearColor Lens = RigLights::LightFor(Frame.Fixtures[Index]).LensLight;
				const int32 First = Index * Heads->NumCustomDataFloats + RigLights::LensDataFirst;
				const FLinearColor Written(Heads->PerInstanceSMCustomData[First], Heads->PerInstanceSMCustomData[First + 1], Heads->PerInstanceSMCustomData[First + 2]);

				TestTrue(FString::Printf(TEXT("Head %d's lens light %s, designed %s"), Index, *Written.ToString(), *Lens.ToString()), Written.Equals(Lens, 0.01f));
			}
		});

		It(TEXT("turn each head on its yoke to its beam"), [this]() {
			const FShowFrame Frame = Score::FrameAt(41.75, false);
			Show(Frame);

			const UInstancedStaticMeshComponent* const Heads = Find<UInstancedStaticMeshComponent>(TEXT("FixtureHeads"));

			if (!TestNotNull(TEXT("The heads"), Heads))
			{
				return;
			}

			for (const int32 Index : {0, 70, 130, 200, 300, 383})
			{
				const FRigFixture& Fixture = RigLayout::Fixtures()[Index];
				const FFixtureState& State = Frame.Fixtures[Index];
				const FTrussState* const Carrier = RigLights::CarrierState(Frame, Fixture);
				FTransform Actual;
				Heads->GetInstanceTransform(Index, Actual, true);

				// The head is modelled with its lens looking along the plan's +z; its pivot is the fixture's.
				const FVector Lens = Actual.TransformVectorNoScale(StageSpace::Direction(FVector(0.0, 0.0, 1.0)));
				const FVector Aim = StageSpace::Direction(FixtureAim::Direction(Fixture.Mounting, Carrier ? Carrier->Tilt : 0.0, {State.Pan, State.Tilt}));

				TestTrue(FString::Printf(TEXT("Head %d's lens %.3f degrees off its beam"), Index, DegreesBetween(Lens, Aim)), DegreesBetween(Lens, Aim) <= 0.1);
				TestTrue(FString::Printf(TEXT("Head %d at its pivot"), Index), Actual.GetLocation().Equals(StageSpace::Position(RigLights::PoseFor(Fixture, State, Carrier).Pivot), Millimetre));
			}
		});
	});
}

#endif
