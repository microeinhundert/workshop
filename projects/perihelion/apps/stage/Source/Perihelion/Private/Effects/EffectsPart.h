#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"
#include "StagePart.h"

#include "EffectsPart.generated.h"

class UNiagaraComponent;
class UNiagaraSystem;
class UPointLightComponent;

/**
 * The effect devices on the apron, each its real unit (`EffectDevices.h`): six CO2 jets, ten flame units and a spark machine beside each flame unit. Each device draws its Niagara system on its
 * outlet, held at its last shot's age, so a held moment shows exactly what a played one does; each flame lights the stage with its column's flux from a capsule as tall as the flame, and each
 * fountain with its glowing granules'. A device whose shot is spent is hidden and costs nothing; the solo View hides them all.
 */
UCLASS()
class UPerihelionEffectsPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	virtual void Assemble() override;

	/** Reads `Show.Effects.Devices` and `Show.bIsSolo`. */
	virtual void ApplyFrame(const Perihelion::FShowFrame& Frame) override;

private:
	/** What a device's Niagara system was last set to, so a frame that changes nothing sets nothing. */
	struct FDrawnShot
	{
		bool bIsDrawn = false;
		float ValveSeconds = -1.0f;
		float Speed = -1.0f;
		float Rate = -1.0f;
	};

	/** Shows a device's system at its shot's age, or hides it: `Speed` and `Rate` go to the system's user parameters (a negative value is none), and a change to them restarts the shot. */
	static void Draw(UNiagaraComponent& Component, FDrawnShot& Drawn, bool bIsDrawn, const Perihelion::FDeviceShot& Shot, float ValveSeconds, const TCHAR* SpeedParameter, float Speed, const TCHAR* RateParameter, float Rate);

	/** Shows a light at a flux, lumens, or hides it at zero. */
	static void Shine(UPointLightComponent& Light, double Flux);

	/** The jets' fog, the audience's left (x < 0) first, each side from the centre out. */
	UPROPERTY()
	TArray<TObjectPtr<UNiagaraComponent>> Co2Jets;

	/** The flame units' flames, in the units' order (`PropsLayout::PyroJets`). */
	UPROPERTY()
	TArray<TObjectPtr<UNiagaraComponent>> FlameUnits;

	/** The spark machines' fountains, one on each flame unit. */
	UPROPERTY()
	TArray<TObjectPtr<UNiagaraComponent>> SparkMachines;

	/** The flames' light, a capsule up the middle of each flame. */
	UPROPERTY()
	TArray<TObjectPtr<UPointLightComponent>> FlameLights;

	/** The fountains' light, a ball in the middle of each fountain. */
	UPROPERTY()
	TArray<TObjectPtr<UPointLightComponent>> SparkLights;

	/** Two spots for judging the effects under a real fixture's output (`Perihelion.Effects.JudgingLumens`), off in the show. */
	UPROPERTY()
	TArray<TObjectPtr<UPointLightComponent>> JudgingLights;

	/** Each flame unit's burner, metres in the stage plan, where its flame's light stands on. */
	TStaticArray<FVector, Perihelion::FlameUnitCount> Burners;

	TStaticArray<FDrawnShot, Perihelion::JetCount> DrawnJets;
	TStaticArray<FDrawnShot, Perihelion::FlameUnitCount> DrawnFlames;
	TStaticArray<FDrawnShot, Perihelion::SparkMachineCount> DrawnSparks;
};
