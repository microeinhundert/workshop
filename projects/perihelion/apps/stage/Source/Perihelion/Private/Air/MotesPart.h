#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "MotesPart.generated.h"

class UMaterialInstanceDynamic;
class UStaticMeshComponent;
class UTexture2D;

namespace Perihelion::Motes
{
	class FMoteLights;
}

/**
 * The dust in the air before the camera (`Motes`): one mesh of quads that the motes' material spreads through the block
 * of air the camera looks into, lights by the heads' beams and the lasers that cross it and draws through the camera's
 * own lens. Where no beam crosses the block, as before most Views, nothing is drawn.
 *
 * Game thread per frame: the beams of the frame held against the block, and a texture
 * of the lights where they changed (`PerihelionParts/Motes` of a CSV profile).
 */
UCLASS()
class UPerihelionMotesPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Lets the part tick, since the camera moves without the show.
	 */
	UPerihelionMotesPart();

	/**
	 * Remembers where the crane's camera stands and how fast it moves, which streaks the motes before it.
	 */
	void ShowFrame(const Perihelion::FShowFrame& Frame) override;

	/**
	 * Takes the frame's light and the texture of the lights' reaches, so a mote is dark where a beam has ended.
	 */
	void ShowLight(const Perihelion::FShowFrame& Frame, const UPerihelionFrameLight& Light, UPerihelionLightReach& Reach) override;

	/**
	 * Follows the camera: the block it looks into, its lens and the lights that cross the block.
	 */
	void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

	/**
	 * Shows the motes in the block before a camera that stands at a place and looks a way, in the stage plan's frame.
	 */
	void ShowBefore(const FVector& Camera, const FVector& Looking);

protected:
	/**
	 * Makes the motes' mesh, hidden until a beam crosses the air before the camera.
	 */
	void Build() override;

private:
	/**
	 * Makes the material's instance and the lights' texture once, in a game world.
	 */
	bool Prepare();

	/**
	 * Hands the lights that cross the motes to the material, where they changed.
	 */
	void Light(const Perihelion::Motes::FMoteLights& Crossing);

	/**
	 * The motes; null where the Generator has not written their mesh.
	 */
	UPROPERTY()
	TObjectPtr<UStaticMeshComponent> Dust;

	/**
	 * Their material, which holds the lights.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UMaterialInstanceDynamic> Material;

	/**
	 * The lights, a row each.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UTexture2D> Lights;

	/**
	 * The stage's light, which holds the last frame shown; none before the first.
	 */
	UPROPERTY(Transient)
	TObjectPtr<const UPerihelionFrameLight> Shown;

	/**
	 * The lights the texture holds.
	 */
	TArray<FVector4f> Lit;

	/**
	 * Where the crane's camera stands in the last frame, the one that moves; none before the first.
	 */
	TOptional<FVector> Crane;

	/**
	 * How fast it moves there, metres a second.
	 */
	FVector CraneVelocity = FVector::ZeroVector;
};
