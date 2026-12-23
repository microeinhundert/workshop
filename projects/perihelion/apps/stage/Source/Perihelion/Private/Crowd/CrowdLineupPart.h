#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "CrowdLineupPart.generated.h"

class UPerihelionCrowd;
class UPerihelionPosedMeshComponent;

/**
 * Twelve of the crowd lined up for their portrait, in two rows in a studio of its own far behind the hall, where no
 * light of the show reaches: what the people look like is judged there, under one light and from one distance, before
 * and after a change. It builds nothing unless `Perihelion.Crowd.Lineup` asks for it as the game starts.
 */
UCLASS()
class UPerihelionCrowdLineupPart : public UPerihelionStagePart
{
	GENERATED_BODY()

protected:
	/**
	 * Stands the people up, where the console asks for them.
	 */
	virtual void BeginPlay() override;

	/**
	 * Builds nothing into the map.
	 */
	virtual void Build() override;

private:
	/**
	 * Hangs the studio's lamps: a key from above and one side, a fill from the other and one from behind.
	 */
	void Light(const FLinearColor& Colour);

	/**
	 * The crowd's assets.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UPerihelionCrowd> Crowd;

	/**
	 * The people.
	 */
	UPROPERTY(Transient)
	TArray<TObjectPtr<UPerihelionPosedMeshComponent>> People;
};
