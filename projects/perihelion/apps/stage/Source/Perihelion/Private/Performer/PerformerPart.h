#pragma once

#include "CoreMinimal.h"

#include "Crowd/LayeredPose.h"
#include "Crowd/PersonLife.h"
#include "StagePart.h"

#include "PerformerPart.generated.h"

class UPerihelionPerformer;
class UPerihelionPosedMeshComponent;

/**
 * The performer at the decks: one person in the booth behind the console, a skeletal mesh posed on the CPU
 * (`FLayeredPose`) from the moves the show's time and the crowd's energy decide (`PerformerMotion`), the hands on the
 * controls the booth's layout places (`PerformerLayout`), who blinks, breathes and glances about on their own
 * (`PersonLife`). The body and its moves come from the performer's cast, so
 * another body takes its place without a change to this part.
 *
 * Laid when play begins, like the crowd; nothing ticks: the pose changes only when the stage shows a frame, at two to
 * four clip samples a frame.
 */
UCLASS()
class UPerihelionPerformerPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Poses the performer for the show's time and the crowd's energy.
	 */
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

protected:
	/**
	 * Stands the performer at the decks in their clothes; where the Generator has not written them, the booth stays
	 * empty, with a warning.
	 */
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

	/**
	 * Lays what the performer does on their own over it.
	 */
	TUniquePtr<Perihelion::PersonLife::FLaidOver> Life;
};
