#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"

#include "PerihelionGameMode.generated.h"

/**
 * The stage's game mode: the player watches through the stage's cine camera and has no pawn, so nothing but the stage
 * moves the view.
 */
UCLASS()
class PERIHELION_API APerihelionGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	/**
	 * Leaves the default pawn unset.
	 */
	APerihelionGameMode();

	/**
	 * Spawns no pawn for any player.
	 */
	virtual bool PlayerCanRestart_Implementation(APlayerController* Player) override;
};
