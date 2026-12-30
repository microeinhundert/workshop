#include "Effects/StatelessEmitters.h"

#include "Materials/MaterialInterface.h"
#include "NiagaraEmitterHandle.h"
#include "NiagaraSystem.h"
#include "NiagaraTypes.h"
#include "Stateless/NiagaraStatelessEmitterTemplate.h"
#include "Stateless/NiagaraStatelessModule.h"
#include "UObject/UnrealType.h"

#include "Kernel/GeneratorContext.h"

namespace Perihelion::StatelessEmitters
{
	namespace
	{
		/**
		 * Writes a property the engine keeps from code (its editor sets it through the details panel): found by name,
		 * so a rename in the engine fails the Generator rather than the show.
		 */
		template <typename TValue> void SetHidden(UObject& Object, const TCHAR* Name, const TValue& Value)
		{
			const FProperty* Property = FindFProperty<FProperty>(Object.GetClass(), Name);
			checkf(Property != nullptr, TEXT("%s has no property %s"), *Object.GetClass()->GetName(), Name);

			if constexpr (std::is_same_v<TValue, bool>)
			{
				CastFieldChecked<const FBoolProperty>(Property)->SetPropertyValue_InContainer(&Object, Value);
			}
			else
			{
				*Property->ContainerPtrToValuePtr<TValue>(&Object) = Value;
			}
		}
	}

	FNiagaraVariableBase UserFloat(const TCHAR* Name)
	{
		return FNiagaraVariableBase(FNiagaraTypeDefinition::GetFloatDef(), FName(Name));
	}

	void AddUserFloat(UNiagaraSystem& System, const TCHAR* Name, const float DefaultValue)
	{
		FNiagaraVariable Variable(FNiagaraTypeDefinition::GetFloatDef(), FName(Name));
		Variable.SetValue(DefaultValue);
		System.GetExposedParameters().AddParameter(Variable, true, true);
		System.GetExposedParameters().SetParameterValue(DefaultValue, Variable);
	}

	void Bind(FNiagaraDistributionBase& Distribution, const TCHAR* Name)
	{
		Distribution.Mode = ENiagaraDistributionMode::Binding;
		Distribution.ParameterBinding = UserFloat(Name);
	}

	void Curve(FNiagaraDistributionBase& Distribution, const int32 Channels, const int32 Samples, const TFunctionRef<void(float Age, TArray<float>& Values)>& Sample)
	{
		Distribution.Mode = Channels == 1 ? ENiagaraDistributionMode::UniformCurve : ENiagaraDistributionMode::NonUniformCurve;
		Distribution.LookupValueMode = static_cast<uint8>(ENiagaraDistributionLookupValueMode::ParticlesNormalizedAge);
		Distribution.ChannelCurves.Reset(Channels);
		Distribution.ChannelCurves.AddDefaulted(Channels);
		Distribution.MaxLutSampleCount = FMath::Max(Samples * 2, 32);

		TArray<float> Values;
		Values.Reserve(Channels);

		for (int32 Index = 0; Index < Samples; ++Index)
		{
			const float Age = static_cast<float>(Index) / static_cast<float>(Samples - 1);
			Values.Reset();
			Sample(Age, Values);
			check(Values.Num() == Channels);

			for (int32 Channel = 0; Channel < Channels; ++Channel)
			{
				Distribution.ChannelCurves[Channel].AddKey(Age, Values[Channel]);
			}
		}

		Distribution.UpdateValuesFromDistribution();
	}

	UNiagaraStatelessEmitter& AddEmitter(UNiagaraSystem& System, const FName Name, UMaterialInterface& Material, const ENiagaraSpriteAlignment Alignment, const FNiagaraDistributionRangeFloat& SpawnRate, const FNiagaraDistributionRangeFloat& LoopSeconds)
	{
		UNiagaraStatelessEmitter& Emitter = *NewObject<UNiagaraStatelessEmitter>(&System, Name, RF_Transactional);
		Emitter.SetUniqueEmitterName(Name.ToString());

		FNiagaraStatelessSpawnInfo& Spawn = Emitter.AddSpawnInfo();
		Spawn.Type = ENiagaraStatelessSpawnInfoType::Rate;
		Spawn.Rate = SpawnRate;

		// The engine drops an emitter's spawning where the rate's own range is zero, without a word and without looking
		// whether a parameter gives the rate, so a bound rate holds a range as well, which nothing reads.
		if (SpawnRate.IsBinding())
		{
			Spawn.Rate.Min = 1.0f;
			Spawn.Rate.Max = 1.0f;
		}

		const UClass* Template = FindObject<UClass>(nullptr, TEXT("/Script/Niagara.NiagaraStatelessEmitterDefault"));
		checkf(Template != nullptr, TEXT("Niagara has no default lightweight emitter template"));
		Emitter.SetEmitterTemplate(CastChecked<UNiagaraStatelessEmitterTemplate>(Template->GetDefaultObject()));

		for (UNiagaraStatelessModule* Module : Emitter.GetModules())
		{
			if (Module->CanDisableModule())
			{
				Module->SetIsModuleEnabled(false);
			}
		}

		UNiagaraSpriteRendererProperties& Sprites = *NewObject<UNiagaraSpriteRendererProperties>(&Emitter, TEXT("Sprites"), RF_Transactional);
		Sprites.Material = &Material;
		Sprites.Alignment = Alignment;
		Sprites.FacingMode = ENiagaraSpriteFacingMode::FaceCameraPosition;
		Emitter.AddRenderer(&Sprites, FGuid());

		FNiagaraEmitterStateData State;
		State.LoopBehavior = ENiagaraLoopBehavior::Once;
		State.LoopDuration = LoopSeconds;
		State.InactiveResponse = ENiagaraEmitterInactiveResponse::Complete;
		Emitter.SetEmitterState(State);

		FNiagaraEmitterHandle Handle(Emitter);
		System.AddEmitterHandleDirect(Handle);

		return Emitter;
	}

	void Settle(UNiagaraStatelessEmitter& Emitter, const int32 Seed, const FBox& Bounds)
	{
		SetHidden(Emitter, TEXT("bDeterministic"), true);
		SetHidden(Emitter, TEXT("RandomSeed"), Seed);
		SetHidden(Emitter, TEXT("FixedBounds"), Bounds);
	}

	TValueOrError<void, FString> Finish(UNiagaraSystem& System, const FBox& Bounds)
	{
		System.bFixedBounds = true;
		System.SetFixedBounds(Bounds);
		SetHidden(System, TEXT("bDeterminism"), true);
		FGeneratorContext::Stabilise(System);

		System.RequestCompile(true);
		System.WaitForCompilationComplete(true, false);

		if (!System.IsValid())
		{
			return MakeError(FString::Printf(TEXT("%s does not compile: see LogNiagara"), *System.GetPathName()));
		}

		return MakeValue();
	}
}
