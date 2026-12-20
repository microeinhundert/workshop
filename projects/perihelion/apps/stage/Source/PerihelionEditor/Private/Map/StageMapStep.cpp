#include "Components/ExponentialHeightFogComponent.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/PostProcessVolume.h"
#include "Engine/World.h"
#include "GameFramework/WorldSettings.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "PerihelionGameMode.h"
#include "PerihelionStage.h"
#include "StageAssets.h"

namespace Perihelion::StageMap
{
	namespace
	{
		/** The exposure the show is lit for, in stops from the engine's manual exposure; fixed, so a blackout stays black. The image's own grading belongs to the volume's other settings. */
		constexpr float ExposureBias = -3.0f;

		/** The haze's density at the hall floor and how fast it thins upward: a light, even haze the fixtures' beams show in. */
		constexpr float HazeDensity = 0.02f;
		constexpr float HazeHeightFalloff = 0.05f;

		/** Spawns an actor of a type under a fixed name and label at the stage plan's origin, so its object path is the same in every run. */
		template <typename TActor> TActor& Spawn(UWorld& World, const TCHAR* Name)
		{
			FActorSpawnParameters Parameters;
			Parameters.Name = FName(Name);
			Parameters.NameMode = FActorSpawnParameters::ESpawnActorNameMode::Required_Fatal;
			Parameters.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

			TActor* const Actor = World.SpawnActor<TActor>(FVector::ZeroVector, FRotator::ZeroRotator, Parameters);
			check(Actor);
			Actor->SetActorLabel(Name);

			return *Actor;
		}

		/** Fixes the exposure for the whole map, the image's one volume. */
		void FixExposure(UWorld& World)
		{
			APostProcessVolume& Volume = Spawn<APostProcessVolume>(World, TEXT("Image"));
			Volume.bUnbound = true;
			Volume.Settings.bOverride_AutoExposureMethod = true;
			Volume.Settings.AutoExposureMethod = AEM_Manual;
			Volume.Settings.bOverride_AutoExposureApplyPhysicalCameraExposure = true;
			Volume.Settings.AutoExposureApplyPhysicalCameraExposure = false;
			Volume.Settings.bOverride_AutoExposureBias = true;
			Volume.Settings.AutoExposureBias = ExposureBias;
		}

		/** Fills the hall with haze that the fixtures light through volumetric fog; the hall is indoors, so no sky lights it. */
		void AddHaze(UWorld& World)
		{
			UExponentialHeightFogComponent* const Fog = Spawn<AExponentialHeightFog>(World, TEXT("Haze")).GetComponent();
			Fog->SetFogDensity(HazeDensity);
			Fog->SetFogHeightFalloff(HazeHeightFalloff);
			Fog->SetFogInscatteringColor(FLinearColor::Black);
			Fog->SetVolumetricFog(true);
			Fog->SetVolumetricFogAlbedo(FColor::White);
		}
	}
}

// The stage map: the stage actor, which owns every part and its own cine camera, the image's post-process volume and the haze, played by the stage's game mode, which gives the player no pawn.
PERIHELION_GENERATOR_STEP(StageMap, Perihelion::StepOrder::Map)
{
	using namespace Perihelion;

	UWorld& World = Context.NewMap(StageAssets::MapPath);
	World.GetWorldSettings()->DefaultGameMode = APerihelionGameMode::StaticClass();

	StageMap::Spawn<APerihelionStage>(World, APerihelionStage::ActorName);
	StageMap::FixExposure(World);
	StageMap::AddHaze(World);

	return MakeValue();
}
