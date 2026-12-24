#include "Engine/World.h"
#include "GameFramework/WorldSettings.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "PerihelionGameMode.h"
#include "PerihelionStage.h"
#include "StageAssets.h"

/**
 * The stage map: the stage actor, which owns every part (the image's post-process settings and the haze are parts too)
 * and its own cine camera, played by the stage's game mode, which gives the player no pawn. Its parts load the meshes,
 * materials and Niagara systems they place as the actor is spawned, so it needs every step that writes one; the crowd
 * and the performer load theirs when the game starts.
 */
PERIHELION_GENERATOR_STEP(StageMap, Perihelion::StepOrder::Map, StageHaze, Props, Venue, Hall, FixtureBeams, LaserBeams, Motes, StageSmoke, StrobeFans, StrobeGlow, Confetti, EffectSystems)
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
