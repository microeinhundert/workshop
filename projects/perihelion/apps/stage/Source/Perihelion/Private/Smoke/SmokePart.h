#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"
#include "SmokePlume.h"
#include "StagePart.h"

#include "SmokePart.generated.h"

class FSceneViewExtensionBase;
class UMaterialParameterCollection;
class UStaticMeshComponent;
class UTextureRenderTarget2D;
class UVolumeTexture;

/**
 * The smoke of the twelve machines on the stage (`SmokePlume`), one medium in the hall's air: a pass of the stage's own
 * works out in each frame how dense it is, how it is lit and what of every light and of every pixel's view passes it
 * (`SmokeAir::FSmokePass`), and the heads' shafts, the lasers, the dust, the jets and the flames read their own share
 * of it. While no smoke is in the air nothing of it runs.
 *
 * Game thread per frame with smoke in the air: the puffs, their lists and the lights
 * (`PerihelionParts/Smoke` of a CSV profile).
 */
UCLASS()
class UPerihelionSmokePart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Lets the part tick, for the picture's size, which changes without the show.
	 */
	UPerihelionSmokePart();

	/**
	 * Reads the smoke machines' shots.
	 */
	void ShowFrame(const Perihelion::FShowFrame& Frame) override;

	/**
	 * Takes the rays every light has asked for, which the smoke follows as well.
	 */
	void ShowLight(const Perihelion::FShowFrame& Frame, UPerihelionLightReach& Reach) override;

	/**
	 * Fits the picture's textures to the game's window.
	 */
	void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

	/**
	 * Has the engine compile the smoke's material before the show plays any.
	 */
	void BeginPlay() override;

	/**
	 * Lets the pass go with the stage.
	 */
	void EndPlay(EEndPlayReason::Type Reason) override;

	/**
	 * The smoke in the air of a frame, worked out once however many ask.
	 */
	TConstArrayView<Perihelion::SmokePlume::FPuff> SmokeOf(const Perihelion::FShowFrame& Frame);

	/**
	 * What of every light's rays the smoke of a frame lets through; null while there is none in the air.
	 */
	UTextureRenderTarget2D* LetThrough(const Perihelion::FShowFrame& Frame);

protected:
	/**
	 * Makes the box the smoke's picture is drawn on, hidden until there is some.
	 */
	void Build() override;

private:
	/**
	 * Whether the smoke can be drawn: in a game that renders, with everything the Generator writes for it.
	 */
	bool CanDraw() const;

	/**
	 * Hands the pass its textures, making the pass where there is none.
	 */
	void HandOver(UPerihelionLightReach& Reach);

	/**
	 * The box the smoke's picture is drawn on; null where the Generator has not written it.
	 */
	UPROPERTY()
	TObjectPtr<UStaticMeshComponent> Box;

	/**
	 * The block of lobes the puffs are cut by.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UVolumeTexture> Lobes;

	/**
	 * The block of folded fog in the hall's air.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UVolumeTexture> Air;

	/**
	 * What the screens show, whose light falls on the smoke.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UTextureRenderTarget2D> Screens;

	/**
	 * What the smoke lets through of every light's rays.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UTextureRenderTarget2D> OnLights;

	/**
	 * What it lets the camera see along each pixel's ray.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UTextureRenderTarget2D> InView;

	/**
	 * What each pixel shows of it.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UTextureRenderTarget2D> Seen;

	/**
	 * The show's collection, which says whether there is smoke in the air.
	 */
	UPROPERTY()
	TObjectPtr<UMaterialParameterCollection> Collection;

	/**
	 * The machines of the frame `Puffs` were worked out for.
	 */
	TStaticArray<Perihelion::FSmokeMachineState, Perihelion::SmokeMachineCount> Shown;

	/**
	 * The smoke of that frame.
	 */
	TArray<Perihelion::SmokePlume::FPuff> Puffs;

	/**
	 * Whether there was smoke in the last frame shown, none known before the first.
	 */
	TOptional<bool> HadSmoke;

	/**
	 * The pass, which the renderer holds weakly; none until there is smoke.
	 */
	TSharedPtr<FSceneViewExtensionBase, ESPMode::ThreadSafe> Pass;
};
