#pragma once

#include "CoreMinimal.h"

#include "Crowd/LayeredPose.h"
#include "StagePart.h"

#include "PerformerPart.generated.h"

class UPerihelionPerformer;
class UPerihelionPosedMeshComponent;

/**
 * The performer at the decks: one person in the booth behind the console, a skeletal mesh posed on the CPU
 * (`FLayeredPose`) from the moves the show's time and the crowd's energy decide (`PerformerMotion`), the hands on the
 * controls the booth's layout places (`PerformerLayout`). The body and its moves come from the performer's cast, so a
 * MetaHuman replaces the stand-in without touching this part.
 *
 * Laid when play begins, like the crowd; nothing ticks: the pose changes only when the stage shows a frame, at two to
 * four clip samples a frame.
 */
UCLASS()
class UPerihelionPerformerPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

protected:
	virtual void BeginPlay() override;

	/**
	 * Builds nothing into the map: the performer stands when play begins.
	 */
	virtual void Build() override;

private:
	/**
	 * The performer's assets.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UPerihelionPerformer> Performer;

	/**
	 * The body.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UPerihelionPosedMeshComponent> Body;

	/**
	 * The body's pose.
	 */
	TUniquePtr<Perihelion::FLayeredPose> Pose;
};
