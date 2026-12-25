#include "Misc/AutomationTest.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "Engine/Engine.h"
#include "Engine/TextureLightProfile.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"

#include "LightReach.h"
#include "PerihelionStage.h"
#include "StageSpace.h"
#include "StrobeField.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The strobe field as the stage builds it from what `npm run unreal:generate` wrote, and the light it throws in a held
 * moment.
 */
BEGIN_DEFINE_SPEC(FStrobeFieldPartSpec, "Perihelion.StrobeFieldPart", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * A moment in the drop's first flash, seconds.
 */
static constexpr double InFlash = 45.02;

/**
 * The world the stage stands in while a test runs.
 */
UWorld* World = nullptr;

/**
 * The stage, built from the Generator's meshes.
 */
APerihelionStage* Stage = nullptr;

/**
 * One of the stage's components by its name.
 */
template <typename TComponent> TComponent* Find(const FString& Name) const
{
	return FindObjectFast<TComponent>(Stage, FName(*Name));
}

/**
 * Holds the show at a moment and ticks the stage once.
 */
void Show(const double Seconds) const
{
	FPerihelionTransport Transport;
	Transport.Seconds = Seconds;
	Transport.bIsPlaying = false;
	Stage->SetTransport(Transport);
	Stage->Tick(0.0f);
}

/**
 * The strobes' lights that shine, in their order.
 */
TArray<USpotLightComponent*> Shining() const
{
	TArray<USpotLightComponent*> Lights;

	for (int32 Index = 0; Index < Perihelion::StrobeCount; ++Index)
	{
		USpotLightComponent* const Light = Find<USpotLightComponent>(FString::Printf(TEXT("StrobeLight%02d"), Index));

		if (Light && Light->IsVisible())
		{
			Lights.Add(Light);
		}
	}

	return Lights;
}

/**
 * How many of the rays the stage asks for are the strobes'.
 */
int32 StrobesAsked() const
{
	int32 Count = 0;

	for (const Perihelion::FLightRays& Rays : Stage->Reaches().Asked())
	{
		Count += Rays.Texel.Y >= Perihelion::LightReachLayout::StrobeRows ? 1 : 0;
	}

	return Count;
}

END_DEFINE_SPEC(FStrobeFieldPartSpec)

void FStrobeFieldPartSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("StrobeFieldPartSpec"));
		GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
		Stage = World->SpawnActor<APerihelionStage>();
	});

	AfterEach([this]() {
		GEngine->DestroyWorldContext(World);
		World->DestroyWorld(false);
		World = nullptr;
		Stage = nullptr;
	});

	It(TEXT("hangs a body with a face at each of the 56 places, both in the way of light"), [this]() {
		const UInstancedStaticMeshComponent* const Bodies = Find<UInstancedStaticMeshComponent>(TEXT("Strobes"));
		const UInstancedStaticMeshComponent* const Faces = Find<UInstancedStaticMeshComponent>(TEXT("StrobeFaces"));

		if (!TestNotNull(TEXT("The bodies"), Bodies) || !TestNotNull(TEXT("The faces"), Faces))
		{
			return;
		}

		TestEqual(TEXT("Bodies"), Bodies->GetInstanceCount(), StrobeCount);
		TestEqual(TEXT("Faces"), Faces->GetInstanceCount(), StrobeCount);
		TestTrue(TEXT("A body stops light"), Bodies->bVisibleInRayTracing && Bodies->CastShadow);
		TestTrue(TEXT("A face stops light"), Faces->bVisibleInRayTracing && Faces->CastShadow);

		for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
		{
			FTransform Hung;
			Bodies->GetInstanceTransform(Strobe, Hung, true);
			TestTrue(TEXT("A body in its place"), Hung.GetLocation().Equals(StageSpace::Position(StrobeField::PlaceOf(Strobe)), 0.1));
		}
	});

	It(TEXT("throws the drop's first hit from a shadowed light a strobe, out of Lumen's scene, into the haze"), [this]() {
		Show(InFlash);
		const TArray<USpotLightComponent*> Lights = Shining();
		TestEqual(TEXT("Lights that shine"), Lights.Num(), StrobeCount);

		for (const USpotLightComponent* const Light : Lights)
		{
			TestTrue(TEXT("Shadowed by rays"), Light->CastShadows != 0 && Light->bAllowMegaLights != 0 && Light->MegaLightsShadowMethod == EMegaLightsShadowMethod::RayTracing);
			TestEqual(TEXT("Its share in Lumen's scene"), Light->IndirectLightingIntensity, 0.0f);
			TestTrue(TEXT("In the haze"), Light->VolumetricScatteringIntensity == 1.0f && Light->bCastVolumetricShadow != 0);
			TestNotNull(TEXT("Its fan"), Light->IESTexture.Get());
			TestTrue(TEXT("Looks where the strobes do"), Light->GetForwardVector().Equals(StageSpace::Direction(StrobeField::Beam()), 0.001));
			TestTrue(TEXT("Is long across the hall"), FMath::Abs(Light->GetUpVector() | StageSpace::Direction(FVector::XAxisVector)) > 0.999);
		}

		if (Lights.Num() == StrobeCount)
		{
			const USpotLightComponent& Middle = *Lights[StrobeColumnCount / 2];
			TestEqual(TEXT("The middle one's length, a bar's, centimetres"), Middle.SourceLength, 37.7f, 0.1f);
			TestTrue(FString::Printf(TEXT("Its %.0f candela, a bar's at full"), Middle.Intensity), Middle.Intensity > 46000.0f && Middle.Intensity < 64000.0f);
			TestTrue(TEXT("More than the trimmed one's over the stands"), Middle.Intensity > 1.3f * Lights[0]->Intensity);
		}
	});

	It(TEXT("is dark between the flashes, its lights hidden and no ray asked for"), [this]() {
		Show(InFlash);
		TestEqual(TEXT("Strobes whose rays are asked for in the flash"), StrobesAsked(), StrobeCount);

		Show(46.6);
		TestEqual(TEXT("Lights that shine after it"), Shining().Num(), 0);
		TestEqual(TEXT("Strobes whose rays are asked for after it"), StrobesAsked(), 0);
	});

	It(TEXT("glows in the haze right before every face that flashes, by the light it throws, and draws nothing between"), [this]() {
		const UInstancedStaticMeshComponent* const Glows = Find<UInstancedStaticMeshComponent>(TEXT("StrobeGlows"));

		if (!TestNotNull(TEXT("The glows"), Glows))
		{
			return;
		}

		Show(InFlash);
		TestTrue(TEXT("Drawn in the flash"), Glows->IsVisible());
		TestFalse(TEXT("Stands in the way of light"), Glows->bVisibleInRayTracing || Glows->CastShadow);
		TestEqual(TEXT("A glow a strobe"), Glows->GetInstanceCount(), StrobeCount);

		const TArray<USpotLightComponent*> Lights = Shining();

		for (const int32 Strobe : {0, StrobeColumnCount / 2, StrobeCount - 1})
		{
			const TConstArrayView<float> Held = TConstArrayView<float>(Glows->PerInstanceSMCustomData).Slice(Strobe * StrobeField::GlowDataFloats, StrobeField::GlowDataFloats);
			TestEqual(TEXT("Where its light leaves from, centimetres"), FVector(Held[0], Held[1], Held[2]), StageSpace::Position(StrobeField::FaceOf(Strobe)), 0.1);

			if (TestTrue(TEXT("A light with it"), Lights.IsValidIndex(Strobe)))
			{
				const float Brightest = FMath::Max3(Held[3] + Held[6], Held[4] + Held[7], Held[5] + Held[8]);
				TestEqual(TEXT("Its candela, bar and plates, as its light has them"), Brightest, Lights[Strobe]->Intensity, 0.01f * Lights[Strobe]->Intensity);
			}
		}

		Show(46.6);
		TestFalse(TEXT("Drawn after it"), Glows->IsVisible());
	});

	It(TEXT("throws a client's red plates from their row alone, in red and as wide as plates shine"), [this]() {
		FPerihelionStrobes Command;
		FPerihelionStrobe& Row = Command.Strobes.AddDefaulted_GetRef();
		Row.Row = 2;
		Row.Parameters.Mode = EPerihelionStrobeMode::Steady;
		Row.Parameters.Plates = 1.0;
		Row.Parameters.Color = FPerihelionColor::Hard(FLinearColor::Red);
		Stage->SetStrobes(Command);
		Show(20.0);

		const TArray<USpotLightComponent*> Lights = Shining();
		TestEqual(TEXT("Lights that shine"), Lights.Num(), StrobeColumnCount);

		for (const USpotLightComponent* const Light : Lights)
		{
			TestEqual(TEXT("Its colour"), Light->LightColor, FColor::Red);
			TestEqual(TEXT("Its fan"), GetNameSafe(Light->IESTexture), FString(TEXT("T_StrobePlateFan")));
		}
	});
}

#endif
