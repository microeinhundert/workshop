#pragma once

#include "CoreMinimal.h"

#include "JetLights.h"
#include "ShowFrame.h"
#include "StagePart.h"

#include "JetFogPart.generated.h"

class UMaterialInstanceDynamic;
class UPerihelionLightReach;
class UStaticMeshComponent;

/**
 * The fog of the six CO2 jets on the apron, each a box around its jet whose
 * material marches the jet's plume (`JetFog.h`), lit by the heads of the frame
 * whose beams cross it. A jet with no fog in the air is hidden and costs nothing.
 */
UCLASS()
class UPerihelionJetFogPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Has the engine compile the fog's material before a jet fires: until
	 * it has, the engine draws its grey default in the fog's place.
	 */
	void BeginPlay() override;

	/**
	 * Reads `Show.Effects.Devices` and the heads that shine, with the images the rig shows of them in this frame.
	 */
	void ShowLight(const Perihelion::FShowFrame& Frame, UPerihelionLightReach& Reach) override;

	/**
	 * Shows every game world's jets again at their last frame, under the effects' settings as they now stand.
	 */
	static void ShowSettings();

protected:
	/**
	 * Makes a box around each jet's plume, hidden until its jet blasts.
	 */
	void Build() override;

private:
	/**
	 * Shows the last frame's jets under the effects' settings.
	 */
	void ShowFogs();

	/**
	 * The boxes the jets' fog is marched in, in the jets' order.
	 */
	UPROPERTY()
	TArray<TObjectPtr<UStaticMeshComponent>> Boxes;

	/**
	 * The boxes' materials, which hold what lights each jet.
	 */
	UPROPERTY(Transient)
	TArray<TObjectPtr<UMaterialInstanceDynamic>> Fogs;

	/**
	 * Each jet's outlet, metres in the stage plan.
	 */
	TArray<FVector> Outlets;

	/**
	 * The jets of the last frame shown.
	 */
	TStaticArray<Perihelion::FCo2JetState, Perihelion::JetCount> ShownJets;

	/**
	 * The heads that shone in the last frame shown, read only while there is fog for them to light.
	 */
	TArray<Perihelion::JetLights::FJetLight> ShownHeads;

	/**
	 * What the hall scatters of the heads' light onto the jets in the last frame shown, nits.
	 */
	FLinearColor ShownHall = FLinearColor::Black;
};
