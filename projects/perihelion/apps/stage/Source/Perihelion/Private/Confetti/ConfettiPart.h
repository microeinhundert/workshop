#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "ConfettiPart.generated.h"

class FSceneViewExtensionBase;
class UPerihelionConfettiComponent;
class UPerihelionConfettiShadowComponent;
class UTextureRenderTarget2D;

/**
 * The confetti of the twelve cannons under the roof (`ConfettiCannons`), from the shot to
 * where it lies: the graphics card lets every piece fall by itself (`FConfettiPass`) and the
 * engine draws those in the picture as it draws anything solid. What a shot threw stays on
 * the ground, through the show's start over, until the next shot's pieces come down on it.
 *
 * Game thread per frame: none but handing over how old the shots are and which beams are lit.
 */
UCLASS()
class UPerihelionConfettiPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Hands the pass the frame's shots and what lights them.
	 */
	void ShowLight(const Perihelion::FShowFrame& Frame, const UPerihelionFrameLight& Light, UPerihelionLightReach& Reach) override;

	/**
	 * Makes the pass, tells it where the people stand and has the engine compile the material before the first shot.
	 */
	void BeginPlay() override;

	/**
	 * Lets the pass go with the stage.
	 */
	void EndPlay(EEndPlayReason::Type Reason) override;

protected:
	/**
	 * Makes the component the pieces are drawn by.
	 */
	void Build() override;

private:
	/**
	 * The pieces as the renderer sees them.
	 */
	UPROPERTY()
	TObjectPtr<UPerihelionConfettiComponent> Confetti;

	/**
	 * The shadows of those near the lens.
	 */
	UPROPERTY()
	TObjectPtr<UPerihelionConfettiShadowComponent> Shadows;

	/**
	 * What the screens show, whose light falls on the pieces.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UTextureRenderTarget2D> Screens;

	/**
	 * What the smoke machines' smoke lets through of every light's rays.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UTextureRenderTarget2D> SmokeOnLights;

	/**
	 * The pass, which the renderer holds weakly; none outside a game that renders.
	 */
	TSharedPtr<FSceneViewExtensionBase, ESPMode::ThreadSafe> Pass;

	/**
	 * Whether the pass knows where the people stand.
	 */
	bool bKnowsPeople = false;
};
