#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "EffectsPart.generated.h"

class UPointLightComponent;

/**
 * The light the pyro throws: a point light in each of the ten fireballs over the flame units on the apron, a propane flame's warm white, as bright as the show's `FlameLevel` says, lighting the
 * stage, the front rows and the haze while the fireballs burn and dark otherwise.
 */
UCLASS()
class UPerihelionEffectsPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/** Reads `Show.Effects.FlameLevel` and `Show.bIsSolo`. */
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

protected:
	virtual void Build() override;

private:
	/** The fireballs' lights, one per flame unit, stage left first. */
	UPROPERTY()
	TArray<TObjectPtr<UPointLightComponent>> Fireballs;
};
