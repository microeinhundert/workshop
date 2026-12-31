#include "Misc/AutomationTest.h"

#include "Algo/Reverse.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/LightComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"

#include "Confetti/ConfettiLight.h"
#include "JetLights.h"
#include "Light/CustomData.h"
#include "Light/FrameLight.h"
#include "LightReach.h"
#include "PerihelionStage.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "Score.h"
#include "ShowFrame.h"
#include "Smoke/SmokeFrame.h"
#include "StagePart.h"
#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The light of a frame, worked out once: that all it falls on reads the beams the rig shows, in whatever order the
 * stage's parts are asked. No picture shows the confetti's own light by itself, so it is held here.
 */
BEGIN_DEFINE_SPEC(FFrameLightSpec, "Perihelion.FrameLight", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The numbers a stage shows a frame by, under the names of the pieces that hold them.
 */
using FPicture = TMap<FString, TArray<float>>;

/**
 * A second into act 4's blast: the jets' fog and the smoke are in the air, and heads and lasers shine.
 */
static constexpr double Blasting = 61.0;

/**
 * Seven seconds after the drop: smoke stands in the air and lasers cross it.
 */
static constexpr double Lasing = 52.0;

/**
 * The world the stage stands in while a test runs.
 */
UWorld* World = nullptr;

/**
 * The stage, built from the Generator's meshes.
 */
APerihelionStage* Stage = nullptr;

/**
 * The stage's light.
 */
UPerihelionFrameLight& Light() const
{
	return *Stage->FindComponentByClass<UPerihelionFrameLight>();
}

/**
 * A moment of the score at which every head is focused close before its lens, far from where its beam lands.
 */
static Perihelion::FShowFrame OutOfFocus(const double Seconds)
{
	Perihelion::FShowFrame Frame = Perihelion::Score::FrameAt(Seconds);

	for (Perihelion::FFixtureState& State : Frame.Fixtures)
	{
		State.FocusDistance = 3.0;
	}

	return Frame;
}

/**
 * The numbers of a head's shaft, as the rig shows it.
 */
static TConstArrayView<float> ShaftOf(APerihelionStage& Of, const int32 Head)
{
	const UInstancedStaticMeshComponent* const Beams = FindObjectFast<UInstancedStaticMeshComponent>(&Of, TEXT("FixtureBeams"));

	return TConstArrayView<float>(Beams->PerInstanceSMCustomData).Slice(Head * Perihelion::RigLights::BeamDataFloats, Perihelion::RigLights::BeamDataFloats);
}

/**
 * Adds what a material of a piece is set to.
 */
static void AddMaterial(FPicture& Picture, const FString& Name, const UMaterialInstanceDynamic& Material)
{
	TArray<FMaterialParameterInfo> Infos;
	TArray<FGuid> Ids;
	Material.GetAllScalarParameterInfo(Infos, Ids);

	for (const FMaterialParameterInfo& Info : Infos)
	{
		float Value = 0.0f;
		Material.GetScalarParameterValue(Info, Value);
		Picture.Add(Name + TEXT(".") + Info.Name.ToString(), {Value});
	}

	Material.GetAllVectorParameterInfo(Infos, Ids);

	for (const FMaterialParameterInfo& Info : Infos)
	{
		FLinearColor Value;
		Material.GetVectorParameterValue(Info, Value);
		Picture.Add(Name + TEXT(".") + Info.Name.ToString(), {Value.R, Value.G, Value.B, Value.A});
	}
}

/**
 * What a stage shows: what its pieces, their materials and its lights are set to, and the rays its lights ask for.
 */
static FPicture PictureOf(const APerihelionStage& Of)
{
	FPicture Picture;

	for (const ULightComponent* const Lamp : TInlineComponentArray<ULightComponent*>(&Of))
	{
		Picture.Add(Lamp->GetName(), {Lamp->Intensity, Lamp->IsVisible() ? 1.0f : 0.0f});
	}

	for (const UStaticMeshComponent* const Piece : TInlineComponentArray<UStaticMeshComponent*>(&Of))
	{
		Picture.Add(Piece->GetName(), {Piece->IsVisible() ? 1.0f : 0.0f});

		if (const UInstancedStaticMeshComponent* const Pieces = Cast<UInstancedStaticMeshComponent>(Piece))
		{
			Picture[Piece->GetName()].Append(Pieces->PerInstanceSMCustomData);
		}

		for (int32 Slot = 0; Slot < Piece->GetNumMaterials(); ++Slot)
		{
			if (const UMaterialInstanceDynamic* const Material = Cast<UMaterialInstanceDynamic>(Piece->GetMaterial(Slot)))
			{
				AddMaterial(Picture, FString::Printf(TEXT("%s.%d"), *Piece->GetName(), Slot), *Material);
			}
		}
	}

	for (const Perihelion::FLightRays& Rays : Of.FindComponentByClass<UPerihelionLightReach>()->Asked())
	{
		const FVector3f Start(Rays.Start);
		const FVector3f First(Rays.First);
		Picture.Add(FString::Printf(TEXT("Rays %s"), *Rays.Texel.ToString()), {Start.X, Start.Y, Start.Z, First.X, First.Y, First.Z});
	}

	return Picture;
}

END_DEFINE_SPEC(FFrameLightSpec)

void FFrameLightSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("FrameLightSpec"));
		GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
		Stage = World->SpawnActor<APerihelionStage>();
	});

	AfterEach([this]() {
		GEngine->DestroyWorldContext(World);
		World->DestroyWorld(false);
		World = nullptr;
		Stage = nullptr;
	});

	It(TEXT("lights the fog, the smoke and the confetti with the cone and the light a head's shaft shows, though the head is out of focus where it lands"), [this]() {
		Stage->ShowParts(OutOfFocus(Blasting));
		TestTrue(TEXT("Heads shine"), Light().LitHeads().Num() > 10);
		int32 Wider = 0;

		for (const JetLights::FJetLight& Head : Light().LitHeads())
		{
			const TConstArrayView<float> Shaft = ShaftOf(*Stage, Head.Head);
			const FVector3f Candelas = CustomData::Read(Shaft, RigLights::BeamIntensityData);
			TestEqual(FString::Printf(TEXT("Head %d's cone"), Head.Head), static_cast<float>(Head.Beam.TanHalfAngle), Shaft[RigLights::BeamTanHalfAngleData]);
			TestTrue(FString::Printf(TEXT("Head %d's light"), Head.Head), Candelas.Equals(FVector3f(Head.Candelas), 0.01f * Candelas.GetMax()));

			const FShownHead& Shown = Light().Heads()[Head.Head];
			Wider += Shown.Light.OuterConeDegrees > 1.01 * RigLights::LightFor(Shown.State, Shown.Train, Shown.State.FocusDistance).OuterConeDegrees ? 1 : 0;
		}

		TestTrue(TEXT("Out of focus, some spread wider than in focus"), Wider > 0);
	});

	It(TEXT("leaves the hall the light the heads give it, however far out of focus they are"), [this]() {
		FShowFrame Frame = Score::FrameAt(Lasing);

		for (int32 Head = 0; Head < FixtureCount; ++Head)
		{
			Frame.Fixtures[Head].FocusDistance = RigLights::ThrowFor(RigLights::PoseFor(RigLayout::Fixtures()[Head], Frame.Fixtures[Head], RigLayout::CarrierState(Frame, RigLayout::Fixtures()[Head].Carrier)));
		}

		Light().WorkOut(Frame, FTransform::Identity);
		const float Focused = Light().HallNits().GetLuminance();
		Light().WorkOut(OutOfFocus(Lasing), FTransform::Identity);
		TestTrue(TEXT("The hall is lit"), Focused > 0.0f);
		TestEqual(TEXT("Its nits"), Light().HallNits().GetLuminance(), Focused, 0.001f * Focused);
	});

	It(TEXT("shows the same whichever part is asked first"), [this]() {
		const FShowFrame Frame = OutOfFocus(Blasting);
		Stage->ShowParts(Frame);
		const FPicture Shown = PictureOf(*Stage);

		APerihelionStage& Other = *World->SpawnActor<APerihelionStage>();
		UPerihelionFrameLight& OtherLight = *Other.FindComponentByClass<UPerihelionFrameLight>();
		UPerihelionLightReach& Reach = *Other.FindComponentByClass<UPerihelionLightReach>();
		TInlineComponentArray<UPerihelionStagePart*> Parts(&Other);
		Algo::Reverse(Parts);
		OtherLight.WorkOut(Frame, Other.GetActorTransform());

		for (UPerihelionStagePart* const Part : Parts)
		{
			Part->ShowFrame(Frame);
		}

		Reach.Forget();

		for (UPerihelionStagePart* const Part : Parts)
		{
			Part->ShowLight(Frame, OtherLight, Reach);
		}

		const FPicture Reversed = PictureOf(Other);
		TestTrue(FString::Printf(TEXT("The stage shows something, %d numbers' names"), Shown.Num()), Shown.Num() > 500);
		TestEqual(TEXT("As many names"), Reversed.Num(), Shown.Num());

		for (const TPair<FString, TArray<float>>& Piece : Shown)
		{
			const TArray<float>* const There = Reversed.Find(Piece.Key);
			TestTrue(FString::Printf(TEXT("%s in the other order"), *Piece.Key), There != nullptr && *There == Piece.Value);
		}
	});

	It(TEXT("hands the smoke the rays the lasers and the lit heads ask for, and each head its own"), [this]() {
		const FShowFrame Frame = Score::FrameAt(Lasing);
		Stage->ShowParts(Frame);
		const SmokeAir::FSmokeFrame Hung = SmokeAir::FrameOf(Frame, Light(), FTransform::Identity);
		const TConstArrayView<FLightRays> Asked = Stage->FindComponentByClass<UPerihelionLightReach>()->Asked();
		TestTrue(TEXT("There is smoke"), !Hung.Lists.Puffs.IsEmpty());
		TestTrue(TEXT("Lasers and heads shine"), !Light().LaserRays().IsEmpty() && Hung.Rays.Num() > Light().LaserRays().Num());

		for (const SmokeAir::FSmokeRays& Rays : Hung.Rays)
		{
			TestTrue(TEXT("The rays are some the stage asks for"), Asked.ContainsByPredicate([&Rays](const FLightRays& Ask) {
				return FVector3f(Ask.Start) == Rays.Start && FVector3f(Ask.First) == Rays.First;
			}));
		}

		for (int32 Index = 0; Index < Light().LitHeads().Num(); ++Index)
		{
			const FLightRays& Own = Light().Heads()[Light().LitHeads()[Index].Head].Rays;
			const uint32 Texel = Hung.Lights[Index].Texel;
			TestTrue(TEXT("A head's light is told where its rays are"), Texel == (static_cast<uint32>(Own.Texel.X) | static_cast<uint32>(Own.Texel.Y) << 16U));
		}
	});

	It(TEXT("lights the confetti with the lit heads' shafts, the lasers' stretches and what the hall scatters"), [this]() {
		const FShowFrame Frame = OutOfFocus(Lasing);
		Stage->ShowParts(Frame);
		const ConfettiLight::FLight OnConfetti = ConfettiLight::LightOf(Frame, Light());
		TArray<float> Shafts;

		for (int32 Head = 0; Head < FixtureCount; ++Head)
		{
			if (Light().Heads()[Head].Light.bIsLit)
			{
				Shafts.Append(ShaftOf(*Stage, Head));
			}
		}

		TestTrue(TEXT("Heads shine"), !Shafts.IsEmpty());

		if (TestEqual(TEXT("Its beams' numbers"), 4 * OnConfetti.Beams.Num(), Shafts.Num()))
		{
			TestTrue(TEXT("Its beams are the shafts"), FMemory::Memcmp(OnConfetti.Beams.GetData(), Shafts.GetData(), Shafts.NumBytes()) == 0);
		}

		TestTrue(TEXT("Its lasers"), !OnConfetti.Lasers.IsEmpty() && OnConfetti.Lasers == ConfettiLight::LasersOf(Light().LaserLines(), Light().LaserRays()));
		TestTrue(TEXT("The hall's light"), OnConfetti.HallNits == JetLights::HallLight(Light().LitHeads()) + JetLights::RoofLight(Frame));
		TestTrue(TEXT("which is some"), OnConfetti.HallNits.GetLuminance() > 0.0f);
	});

	It(TEXT("leaves a head that did not change as it was, and says so to the rig"), [this]() {
		// Before the first smoke or fog, which would have every lit head worked out in each frame.
		FShowFrame Frame = Score::FrameAt(20.0);
		Light().WorkOut(Frame, FTransform::Identity);
		Light().WorkOut(Frame, FTransform::Identity);

		for (const FShownHead& Head : Light().Heads())
		{
			TestTrue(TEXT("It is as in the first frame"), Head.Posed == Light().Revision() - 1 && Head.Lit == Light().Revision() - 1);
		}

		Frame.Fixtures[0].Pan += 5.0;
		Light().WorkOut(Frame, FTransform::Identity);
		TestEqual(TEXT("The head that turned"), Light().Heads()[0].Posed, Light().Revision());
		TestEqual(TEXT("Its neighbour"), Light().Heads()[1].Posed, Light().Revision() - 2);
	});
}

#endif
