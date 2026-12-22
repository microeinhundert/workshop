#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "ScreenLightPart.generated.h"

class UMaterialInterface;
class URectLightComponent;
class UTextureRenderTarget2D;

/**
 * The LED screens' light in the haze (`ScreenLight`): a rect light over each region of the wall and its wings, which
 * lights the volumetric fog alone, at the panels' white times the wall's master level, coloured on the GPU by its light
 * function from its region's texel of the row the sampler draws each frame. The part ticks after every actor, so the
 * row is drawn from the same show parameters as the wall in the same frame. The solo view's set stands away from the
 * stage, so its frames leave the lights dark.
 *
 * Game thread per frame: one draw of a row of `ScreenLight::RegionCount` texels; each change of the master level sets
 * every light's intensity.
 */
UCLASS()
class UPerihelionScreenLightPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Lets the part tick after every actor has shown its frame.
	 */
	UPerihelionScreenLightPart();

	/**
	 * Reads `Show.bIsSolo` and `Show.Screens.WallLevel`.
	 */
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

	/**
	 * Compiles the sampler and the light functions before their first use.
	 */
	virtual void BeginPlay() override;

	/**
	 * Draws the regions' light into the row.
	 */
	virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

protected:
	/**
	 * Makes a rect light over each region, each with its region's light function, and finds the sampler and its row.
	 */
	virtual void Build() override;

private:
	/**
	 * The regions' lights, in `ScreenLight::Regions`' order.
	 */
	UPROPERTY()
	TArray<TObjectPtr<URectLightComponent>> Lights;

	/**
	 * The sampler material; null where the Generator has not written it, which leaves the lights dark.
	 */
	UPROPERTY()
	TObjectPtr<UMaterialInterface> Sampler;

	/**
	 * The row the sampler draws into and the light functions read; null where the Generator has not written it.
	 */
	UPROPERTY()
	TObjectPtr<UTextureRenderTarget2D> Row;

	/**
	 * The master level the lights were last set to.
	 */
	TOptional<double> ShownWallLevel;

	/**
	 * Whether the last frame was the solo view's.
	 */
	TOptional<bool> bWasSolo;
};
