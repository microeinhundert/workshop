#pragma once

#include "CoreMinimal.h"

#include "Effects/FogHistory.h"
#include "ShowFrame.h"
#include "StagePart.h"

#include "EffectsPart.generated.h"

class UMaterialParameterCollection;
class UNiagaraComponent;
class UNiagaraSystem;
class UPointLightComponent;

/**
 * The effect devices on the apron, each its real unit (`EffectDevices.h`): six CO2 jets, ten flame
 * units and a spark machine beside each flame unit. Each device draws its Niagara system on its
 * outlet, held at its last shot's age, so a held moment shows exactly what a played one does; each
 * flame lights the stage with its column's flux from a capsule as tall as the flame, and each
 * fountain with its glowing granules'. A device whose shot is spent is hidden and costs nothing.
 */
UCLASS()
class UPerihelionEffectsPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Builds the devices again, as every part does, and has the
	 * engine compile what draws them before the show fires one.
	 */
	void BeginPlay() override;

	/**
	 * Ticks, in a paused world too, only to give the fog its history back where no frame of the show is shown any more.
	 */
	UPerihelionEffectsPart();

	void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

	/**
	 * Gives the fog its history back as the part leaves its world, however it does.
	 */
	void OnUnregister() override;

	/**
	 * Reads `Show.Effects.Devices`.
	 */
	void ShowFrame(const Perihelion::FShowFrame& Frame) override;

	/**
	 * Shows every game world's effects again at their last frame,
	 * under the effects' console settings as they now stand.
	 */
	static void ShowSettings();

protected:
	/**
	 * Makes every device's system on its outlet and the lights the flames and the fountains cast.
	 */
	void Build() override;

private:
	/**
	 * A device's Niagara system, held at the age the stage gives it, drawn from its outlet (metres in the stage plan).
	 */
	UNiagaraComponent& NewDevice(const FString& Name, UNiagaraSystem* System, const FVector& Outlet, int32 Seed);

	/**
	 * A light in lumens at a point of the stage plan, a ball of a radius
	 * reaching as far as asked (metres), hidden until a frame shows it.
	 */
	UPointLightComponent& NewLight(const FString& Name, const FVector& Where, double RadiusMetres, double ReachMetres);

	/**
	 * What a device's Niagara system was last set to, so a frame that changes nothing sets nothing.
	 */
	struct FDrawnShot
	{
		bool bIsDrawn = false;
		float ValveSeconds = -1.0f;
		float Speed = -1.0f;
		float Rate = -1.0f;

		/**
		 * The shot's age the system was last taken to, seconds.
		 */
		float Age = 0.0f;
	};

	/**
	 * Shows a device's system at its shot's age, or hides it: `Speed` and `Rate` go to the
	 * system's user parameters (a negative value is none), and a change to them restarts the shot.
	 */
	static void Draw(UNiagaraComponent& Component, FDrawnShot& Drawn, bool bIsDrawn, const Perihelion::FDeviceShot& Shot, float ValveSeconds, const TCHAR* SpeedParameter, float Speed, const TCHAR* RateParameter, float Rate);

	/**
	 * Shows a light at a flux, lumens, or hides it at zero.
	 */
	static void Shine(UPointLightComponent& Light, double Flux);

	/**
	 * The jets' fog, the audience's left (x < 0) first, each side from the centre out.
	 */
	UPROPERTY()
	TArray<TObjectPtr<UNiagaraComponent>> Co2Jets;

	/**
	 * The flame units' flames, in the units' order (`PropsLayout::PyroJets`).
	 */
	UPROPERTY()
	TArray<TObjectPtr<UNiagaraComponent>> FlameUnits;

	/**
	 * The spark machines' fountains, one on each flame unit.
	 */
	UPROPERTY()
	TArray<TObjectPtr<UNiagaraComponent>> SparkMachines;

	/**
	 * The flames' light, a capsule up the middle of each flame.
	 */
	UPROPERTY()
	TArray<TObjectPtr<UPointLightComponent>> FlameLights;

	/**
	 * The fountains' light, a ball in the middle of each fountain.
	 */
	UPROPERTY()
	TArray<TObjectPtr<UPointLightComponent>> SparkLights;

	/**
	 * Two spots for judging the effects under a real fixture's
	 * output (`Perihelion.Effects.JudgingLumens`), off in the show.
	 */
	UPROPERTY()
	TArray<TObjectPtr<UPointLightComponent>> JudgingLights;

	/**
	 * Shows the last frame's devices under the console settings.
	 */
	void ShowDevices();

	/**
	 * Shows a flame unit's flame and its light as the last frame has them.
	 */
	void ShowFlame(int32 Unit);

	/**
	 * Shows a spark machine's fountain and its light as the last frame has them.
	 */
	void ShowSparks(int32 Machine);

	/**
	 * Lets the fog's history follow what the flames, the fountains and the strobe field shine.
	 */
	void FollowLight();

	/**
	 * The volumetric fog's history, dropped while the flames' and the fountains' light changes.
	 */
	FFogHistory FogHistory;

	/**
	 * Writes the plumes that stand in the air where the beams' materials
	 * read them (`PlumeBlock`), unless none stands and none stood.
	 */
	void WritePlumes(const Perihelion::FEffectDevicesState& Devices);

	/**
	 * The collection the materials read the plumes from, null where the Generator has not written it.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UMaterialParameterCollection> Plumes;

	/**
	 * How many plumes the collection holds, as last written; none known before the first write.
	 */
	TOptional<int32> WrittenPlumes;

	/**
	 * Each jet's outlet, metres in the stage plan, which its plume stands on.
	 */
	TStaticArray<FVector, Perihelion::JetCount> JetOutlets;

	/**
	 * The devices of the last frame shown.
	 */
	Perihelion::FEffectDevicesState ShownDevices;

	/**
	 * The light the strobe field shows in the last frame, lumens: a flash of it changes the haze as a flame does.
	 */
	double FieldLumens = 0.0;

	/**
	 * Each flame unit's burner, metres in the stage plan, where its flame's light stands on.
	 */
	TStaticArray<FVector, Perihelion::FlameUnitCount> Burners;

	TStaticArray<FDrawnShot, Perihelion::JetCount> DrawnJets;
	TStaticArray<FDrawnShot, Perihelion::FlameUnitCount> DrawnFlames;
	TStaticArray<FDrawnShot, Perihelion::SparkMachineCount> DrawnSparks;
};
