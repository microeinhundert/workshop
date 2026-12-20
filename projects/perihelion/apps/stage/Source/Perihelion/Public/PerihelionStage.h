#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"

#include "ShowFrame.h"

#include "PerihelionStage.generated.h"

class UPerihelionStagePart;

/**
 * The stage: the one actor of the map that owns every stage part and shows them one frame of the show each tick. Its root stands at the stage plan's origin, so each part places its pieces
 * through `Perihelion::StageSpace` alone. Package G adds the director and the functions the browser calls over Remote Control (ADR 0037).
 */
UCLASS()
class PERIHELION_API APerihelionStage : public AActor
{
	GENERATED_BODY()

public:
	/** Creates the root and one default subobject per concrete stage part class, in the order of the class names. */
	APerihelionStage();

	/** Lets every part build itself from the Generator's assets. */
	virtual void OnConstruction(const FTransform& Transform) override;

	/** Shows the current frame: writes its global state into the show's parameter collection and hands it to every part. */
	virtual void Tick(float DeltaSeconds) override;

	/** The stage's parts, in the order of their class names. */
	TConstArrayView<TObjectPtr<UPerihelionStagePart>> GetParts() const;

protected:
	/** The frame the parts show, the show's first until the director sets it before a tick's hand-off. */
	Perihelion::FShowFrame Frame;

private:
	/** The parts, which the constructor creates. */
	UPROPERTY(VisibleAnywhere, Category = "Stage")
	TArray<TObjectPtr<UPerihelionStagePart>> Parts;
};
