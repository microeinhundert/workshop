#include "Misc/AutomationTest.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"

#include "PerihelionStage.h"
#include "PixelLines.h"
#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The pixel lines as the stage builds them from what `npm run unreal:generate` wrote, and the light they throw in a
 * held moment.
 */
BEGIN_DEFINE_SPEC(FPixelLinesPartSpec, "Perihelion.PixelLinesPart", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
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
 * The light of a stretch, by its place among them.
 */
const UPointLightComponent* LightOf(const int32 Stretch) const
{
	return Find<UPointLightComponent>(FString::Printf(TEXT("PixelLineLight%02d"), Stretch));
}

/**
 * Programs what every line shows, or one alone, and ticks the stage once at a held moment.
 */
void Draw(const FPerihelionPixelLineParameters& Parameters, const TOptional<int32> Line = {}) const
{
	FPerihelionPixelLines Command;
	FPerihelionPixelLine& Entry = Command.Lines.AddDefaulted_GetRef();
	Entry.Line = Line;
	Entry.Parameters = Parameters;
	Stage->SetPixelLines(Command);
	FPerihelionTransport Transport;
	Transport.Seconds = 20.0;
	Transport.bIsPlaying = false;
	Stage->SetTransport(Transport);
	Stage->Tick(0.0f);
}

END_DEFINE_SPEC(FPixelLinesPartSpec)

void FPixelLinesPartSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("PixelLinesPartSpec"));
		GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
		Stage = World->SpawnActor<APerihelionStage>();
	});

	AfterEach([this]() {
		GEngine->DestroyWorldContext(World);
		World->DestroyWorld(false);
		World = nullptr;
		Stage = nullptr;
	});

	It(TEXT("hangs a body with a diffuser at each tube's place, both in the way of light"), [this]() {
		const UInstancedStaticMeshComponent* const Bodies = Find<UInstancedStaticMeshComponent>(TEXT("PixelTubes"));
		const UInstancedStaticMeshComponent* const Faces = Find<UInstancedStaticMeshComponent>(TEXT("PixelTubeFaces"));

		if (!TestNotNull(TEXT("The bodies"), Bodies) || !TestNotNull(TEXT("The diffusers"), Faces))
		{
			return;
		}

		TestEqual(TEXT("Bodies"), Bodies->GetInstanceCount(), PixelLines::TubeCount());
		TestEqual(TEXT("Diffusers"), Faces->GetInstanceCount(), PixelLines::TubeCount());
		TestTrue(TEXT("A body stops light"), Bodies->bVisibleInRayTracing && Bodies->CastShadow);
		TestTrue(TEXT("A diffuser stops light"), Faces->bVisibleInRayTracing && Faces->CastShadow);

		FTransform First;
		Bodies->GetInstanceTransform(0, First, true);
		TestTrue(TEXT("The first tube of house left's line"), First.GetLocation().Equals(StageSpace::Position(PixelLines::MiddleOf(0, 0)), 0.1));
	});

	It(TEXT("throws a line's light from its own shadowed lights, as long as its stretches, out of Lumen's scene and into the haze"), [this]() {
		FPerihelionPixelLineParameters Dark;
		Dark.Level = 0.0;
		Draw(Dark);

		FPerihelionPixelLineParameters Blue;
		Blue.Level = 1.0;
		Blue.Color = FPerihelionColor::Hard(FLinearColor::Blue);
		Blue.Source = EPerihelionPixelLineSource::Plain;
		Draw(Blue, 3);

		const TConstArrayView<PixelLines::FStretch> Stretches = PixelLines::Stretches();
		TestEqual(TEXT("Stretches"), Stretches.Num(), PixelLines::LightCount);

		for (int32 Index = 0; Index < Stretches.Num(); ++Index)
		{
			const UPointLightComponent* const Light = LightOf(Index);

			if (!TestNotNull(TEXT("A light"), Light))
			{
				return;
			}

			TestEqual(FString::Printf(TEXT("The light %d shines"), Index), Light->IsVisible(), Stretches[Index].Line == 3);

			if (!Light->IsVisible())
			{
				continue;
			}

			TestEqual(TEXT("Its colour"), Light->LightColor, FColor::Blue);
			TestEqual(TEXT("Its candela, 125 a metre of tube"), Light->Intensity, static_cast<float>(125.0 * Stretches[Index].Tubes), 1.0f);
			TestEqual(TEXT("Its length, centimetres"), Light->SourceLength, static_cast<float>(100.0 * Stretches[Index].Length), 1.0f);
			TestTrue(TEXT("It lies along the hall"), FMath::Abs(Light->GetUpVector() | StageSpace::Direction(FVector::ZAxisVector)) > 0.999);
			TestTrue(TEXT("Shadowed by rays"), Light->CastShadows != 0 && Light->bAllowMegaLights != 0 && Light->MegaLightsShadowMethod == EMegaLightsShadowMethod::RayTracing);
			TestEqual(TEXT("Its share in Lumen's scene"), Light->IndirectLightingIntensity, 0.0f);
			TestTrue(TEXT("In the haze"), Light->VolumetricScatteringIntensity == 1.0f && Light->bCastVolumetricShadow != 0);
		}
	});

	It(TEXT("lights a runner's stretches alone"), [this]() {
		FPerihelionPixelLineParameters Runner;
		Runner.Level = 1.0;
		Runner.Color = FPerihelionColor::Hard(FLinearColor::White);
		Runner.SecondColor = FPerihelionColor::Hard(FLinearColor::Black);
		Runner.Source = EPerihelionPixelLineSource::Runner;
		Runner.Length = 4.0;
		Runner.Spacing = 0.0;
		Runner.Speed = 0.0;
		Runner.Tail = 0.0;
		Draw(Runner);
		int32 Lit = 0;

		for (int32 Index = 0; Index < PixelLines::LightCount; ++Index)
		{
			const UPointLightComponent* const Light = LightOf(Index);
			Lit += Light && Light->IsVisible() ? 1 : 0;
		}

		TestTrue(FString::Printf(TEXT("%d of the lights shine, one a line at most"), Lit), Lit > 0 && Lit <= PixelLineCount);
	});
}

#endif
