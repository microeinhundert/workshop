#pragma once

#include "StagePart.h"

#include "WorkingLightPart.generated.h"

class UInstancedStaticMeshComponent;
class USpotLightComponent;

/**
 * The hall's working light: a third of the house lights on the roof's catwalks and the battens under the balconies,
 * which burn while a crew builds and an audience finds its seats and are dark in a show. `Perihelion.WorkingLight`
 * turns them on, as a share of their full light; until it first does they are not in the scene at all, so a show pays
 * nothing for them.
 */
UCLASS()
class UPerihelionWorkingLightPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Lets the part tick, so the switch can be thrown while the stage plays.
	 */
	UPerihelionWorkingLightPart();

	/**
	 * How much of their full light the lamps are switched to, 0 where they are dark.
	 */
	static double Share();

	/**
	 * Follows the switch.
	 */
	virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

protected:
	/**
	 * Lights the hall where the switch is on as the part is built.
	 */
	virtual void Build() override;

private:
	/**
	 * Brings the lights to a share of their full light, making them the first time they are lit.
	 */
	void BringTo(float Share);

	/**
	 * Makes a light at a place of the plan that shines along a direction, of so many lumens at its full, followed so
	 * many metres.
	 */
	USpotLightComponent& Hang(const FVector& Place, const FVector& Toward, double Lumens, double Reach);

	/**
	 * Hangs every lamp that burns while the hall is worked in, with its lit glass.
	 */
	void HangAll();

	/**
	 * The lights: two to each of `HallLayout::WorkingLights`, down and up, then one to each of
	 * `HallLayout::BalconyLights`; none before they are first lit.
	 */
	UPROPERTY()
	TArray<TObjectPtr<USpotLightComponent>> Lights;

	/**
	 * The lamps' lit glass, shown while they burn.
	 */
	UPROPERTY()
	TArray<TObjectPtr<UInstancedStaticMeshComponent>> Lenses;

	/**
	 * What each of them gives at its full, lumens.
	 */
	TArray<float> FullLumens;

	/**
	 * The share of their full light they burn at.
	 */
	float ShareShown = 0.0f;
};
