#pragma once

#include "CoreMinimal.h"

#include "Score/Opening.h"
#include "StagePart.h"

#include "AirPart.generated.h"

class UExponentialHeightFogComponent;
class UMaterialInstanceDynamic;
class UMaterialParameterCollection;
class UStaticMeshComponent;

/**
 * The hall's air: the haze the beams show in. An exponential height fog with volumetric fog fills
 * the hall thinly, which every light of the rig and every screen lights where it crosses it, and
 * a volume material over the hall (`StageHaze`) thickens it into the band the haze machines keep,
 * drifting and layering with the show's time. The hall has one haze: a height fog of the map's
 * own would be drawn in its place, so the part turns any other off as the show starts.
 *
 * A haze of 0 (`Perihelion.Air.Haze 0`) clears the air and keeps the pipeline: the height fog keeps its trace
 * density, so the volumetric fog pass still runs and the band is still drawn, at no extinction, and a frame without
 * haze costs what the stage's passes cost without the haze's light. Only `r.VolumetricFog 0` drops the pass.
 *
 * Game thread per frame: one comparison of the haze cvar and one of the mist's; nothing is set while neither changes.
 */
UCLASS()
class UPerihelionAirPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	UPerihelionAirPart();

	/**
	 * Follows `Perihelion.Air.Haze` and `Perihelion.Air.Mist`, which the console changes outside the show.
	 */
	void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

	/**
	 * Turns off every other height fog of the world, so the hall's haze is the one that is drawn.
	 */
	void BeginPlay() override;

	/**
	 * Has the haze beside the screens glow with their picture where the frame is the opening's.
	 */
	void ShowFrame(const Perihelion::FShowFrame& Frame) override;

protected:
	/**
	 * Makes the height fog the volumetric fog needs and the haze's box.
	 */
	void Build() override;

private:
	/**
	 * Sets every density to its design's share `Amount` (`Perihelion.Air.Haze`), where it changed.
	 */
	void ThickenTo(float Amount);

	/**
	 * Sets how strongly the mist stands out to a share of its design
	 * (`Perihelion.Air.Mist`), where it changed, for every material that reads the air.
	 */
	void StirTo(float Share);

	/**
	 * The thin haze filling the hall.
	 */
	UPROPERTY()
	TObjectPtr<UExponentialHeightFogComponent> Haze;

	/**
	 * The drifting band of denser haze between the floor and the rig: a box drawn
	 * with the haze's volume material; null where the Generator has not written it.
	 */
	UPROPERTY()
	TObjectPtr<UStaticMeshComponent> Band;

	/**
	 * The haze's material as the box draws it.
	 */
	UPROPERTY()
	TObjectPtr<UMaterialInstanceDynamic> Drawn;

	/**
	 * The show's collection, whose haze and mist every material that
	 * reads the air follows; null where the Generator has not written it.
	 */
	UPROPERTY()
	TObjectPtr<UMaterialParameterCollection> Collection;

	/**
	 * The share of the design's haze the densities were last set to.
	 */
	TOptional<float> AppliedAmount;

	/**
	 * The share of the design's mist the materials have.
	 */
	TOptional<float> AppliedMist;

	/**
	 * The glow the haze has, and the walls' level it was taken at.
	 */
	TOptional<TPair<Perihelion::Opening::FScreenGlow, double>> AppliedGlow;
};
