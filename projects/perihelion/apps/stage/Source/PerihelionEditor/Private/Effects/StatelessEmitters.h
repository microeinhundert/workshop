#pragma once

#include "CoreMinimal.h"
#include "NiagaraSpriteRendererProperties.h"
#include "NiagaraSystemEmitterState.h"
#include "Stateless/NiagaraStatelessDistribution.h"
#include "Stateless/NiagaraStatelessEmitter.h"
#include "Templates/ValueOrError.h"

class UMaterialInterface;
class UNiagaraSystem;

/**
 * Niagara's lightweight (stateless) emitters built from code: every particle's place, speed, size and colour is a
 * closed function of its age, solved on the GPU, so a system held at an age shows exactly what one that played to it
 * does. The engine authors them only in its editor; this is the same construction its "add lightweight emitter" action
 * makes, without the editor.
 */
namespace Perihelion::StatelessEmitters
{
	/**
	 * A user parameter of a system, a float the stage sets on each component.
	 */
	FNiagaraVariableBase UserFloat(const TCHAR* Name);

	/**
	 * Adds a float user parameter with its default to a system.
	 */
	void AddUserFloat(UNiagaraSystem& System, const TCHAR* Name, float DefaultValue);

	/**
	 * Binds a distribution to a user parameter, so the stage sets it per component.
	 */
	void Bind(FNiagaraDistributionBase& Distribution, const TCHAR* Name);

	/**
	 * Makes a distribution a curve over the particle's normalised age from samples taken evenly from birth (0) to death
	 * (1), each `Channels` floats.
	 */
	void Curve(FNiagaraDistributionBase& Distribution, int32 Channels, int32 Samples, const TFunctionRef<void(float Age, TArray<float>& Values)>& Sample);

	/**
	 * Adds a lightweight emitter to a system, its particles drawn as sprites of a material, spawned at a rate for one
	 * loop of a length; the caller enables and sets its modules.
	 */
	UNiagaraStatelessEmitter& AddEmitter(UNiagaraSystem& System, FName Name, UMaterialInterface& Material, ENiagaraSpriteAlignment Alignment, const FNiagaraDistributionRangeFloat& SpawnRate, const FNiagaraDistributionRangeFloat& LoopSeconds);

	/**
	 * Turns a module of an emitter on and returns it for its settings.
	 */
	template <typename TModule> TModule& Enable(UNiagaraStatelessEmitter& Emitter)
	{
		TModule& Module = *CastChecked<TModule>(Emitter.GetModule(TModule::StaticClass()));
		Module.SetIsModuleEnabled(true);

		return Module;
	}

	/**
	 * Seeds an emitter's random streams, so every run and every held moment draws the same particles, and bounds it
	 * (centimetres, about the component).
	 */
	void Settle(UNiagaraStatelessEmitter& Emitter, int32 Seed, const FBox& Bounds);

	/**
	 * Bounds a system, derives the identities Niagara draws at random from its path (`FGeneratorContext::Stabilise`),
	 * compiles it and waits for its shaders. Fails, saying why, where the system does not compile.
	 */
	TValueOrError<void, FString> Finish(UNiagaraSystem& System, const FBox& Bounds);
}
