#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "AirPart.generated.h"

class UExponentialHeightFogComponent;
class ULocalFogVolumeComponent;
class UMaterialParameterCollection;
class UStaticMeshComponent;

/**
 * The hall's air: the haze the beams show in. An exponential height fog with volumetric fog fills the hall thinly, which every light of the rig and every screen lights where it crosses it, and a
 * volume material over the hall (`StageHaze`) thickens it into the band the haze machines keep, drifting and layering with the show's time. The solo view's set has its own thin haze. The hall has
 * one haze: a height fog of the map's own would be drawn in its place, so the part turns any other off as the show starts.
 *
 * A haze of 0 (`Perihelion.Air.Haze 0`) clears the air and keeps the pipeline: the height fog keeps its trace density, so the volumetric fog pass still runs and the band is still drawn, at no
 * extinction, and a frame without haze costs what the stage's passes cost without the haze's light. Only `r.VolumetricFog 0` drops the pass.
 *
 * Game thread per frame: one comparison of the haze cvar and one of the solo flag; nothing is set while neither changes.
 */
UCLASS()
class UPerihelionAirPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	UPerihelionAirPart();

	/** Reads `Show.bIsSolo`. */
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

	/**
	 * Follows `Perihelion.Air.Haze` and `Perihelion.Air.Mist`, which the console changes outside the show.
	 */
	virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

	virtual void BeginPlay() override;

protected:
	/** Makes the height fog the volumetric fog needs, the haze's box and the solo set's haze. */
	virtual void Build() override;

private:
	/** Sets every density to its design's share `Amount` (`Perihelion.Air.Haze`), where it changed. */
	void ThickenTo(float Amount);

	/**
	 * Sets how strongly the mist stands out to a share of its design (`Perihelion.Air.Mist`), where it changed, for
	 * every material that reads the air.
	 */
	void StirTo(float Share);

	/** The thin haze filling the hall. */
	UPROPERTY()
	TObjectPtr<UExponentialHeightFogComponent> Haze;

	/** The drifting band of denser haze between the floor and the rig: a box drawn with the haze's volume material; null where the Generator has not written it. */
	UPROPERTY()
	TObjectPtr<UStaticMeshComponent> Band;

	/** The solo set's haze. */
	UPROPERTY()
	TObjectPtr<ULocalFogVolumeComponent> SoloHaze;

	/**
	 * The show's collection, whose haze and mist every material that reads the air follows; null where the Generator
	 * has not written it.
	 */
	UPROPERTY()
	TObjectPtr<UMaterialParameterCollection> Collection;

	/** The share of the design's haze the densities were last set to. */
	TOptional<float> AppliedAmount;

	/**
	 * The share of the design's mist the materials have.
	 */
	TOptional<float> AppliedMist;

	/** Whether the hall's band was hidden for the solo view in the last frame. */
	TOptional<bool> bWasIsolated;
};
