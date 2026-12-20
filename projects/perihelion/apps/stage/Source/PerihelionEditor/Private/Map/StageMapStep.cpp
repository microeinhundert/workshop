#include "Engine/World.h"
#include "GameFramework/WorldSettings.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "PerihelionGameMode.h"
#include "PerihelionStage.h"
#include "StageAssets.h"

// The stage map: the stage actor, which owns every part (the image's post-process settings and the haze are parts too) and its own cine camera, played by the stage's game mode, which gives the player no pawn.
PERIHELION_GENERATOR_STEP(StageMap, Perihelion::StepOrder::Map)
{
	using namespace Perihelion;

	UWorld& World = Context.NewMap(StageAssets::MapPath);
	World.GetWorldSettings()->DefaultGameMode = APerihelionGameMode::StaticClass();

	FActorSpawnParameters Parameters;
	Parameters.Name = APerihelionStage::ActorName;
	Parameters.NameMode = FActorSpawnParameters::ESpawnActorNameMode::Required_Fatal;
	Parameters.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

	APerihelionStage* const Stage = World.SpawnActor<APerihelionStage>(FVector::ZeroVector, FRotator::ZeroRotator, Parameters);
	check(Stage);
	Stage->SetActorLabel(APerihelionStage::ActorName);

	return MakeValue();
}
