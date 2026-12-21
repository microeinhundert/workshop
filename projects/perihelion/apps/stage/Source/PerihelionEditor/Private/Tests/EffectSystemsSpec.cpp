#include "Misc/AutomationTest.h"

#include "NiagaraEmitterHandle.h"
#include "NiagaraSystem.h"
#include "Stateless/Modules/NiagaraStatelessModule_InitializeParticle.h"
#include "Stateless/Modules/NiagaraStatelessModule_ScaleSpriteSizeBySpeed.h"
#include "Stateless/NiagaraStatelessEmitter.h"
#include "UObject/UnrealType.h"

#include "EffectDevices.h"
#include "Kernel/GeneratorContext.h"
#include "StageAssets.h"

#if WITH_DEV_AUTOMATION_TESTS

// The effect devices' Niagara systems, read back from what `npm run unreal:generate` saved under `Content/`: the spec runs after a generate, as every look of the stage does.
BEGIN_DEFINE_SPEC(FEffectSystemsSpec, "Perihelion.EffectSystems", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A property the engine keeps from code, read by its name. */
template <typename TValue> static TValue Hidden(const UStruct& Type, const void* Container, const TCHAR* Name)
{
	const FProperty* const Property = Type.FindPropertyByName(Name);
	check(Property != nullptr);

	if constexpr (std::is_same_v<TValue, bool>)
	{
		return CastFieldChecked<const FBoolProperty>(Property)->GetPropertyValue_InContainer(Container);
	}
	else
	{
		return *Property->ContainerPtrToValuePtr<TValue>(Container);
	}
}

/** Every device's system, as the stage loads it. */
static TArray<UNiagaraSystem*> Systems()
{
	using namespace Perihelion;

	TArray<UNiagaraSystem*> Loaded;

	for (const TCHAR* const Name : {EffectDevices::Co2JetSystem, EffectDevices::FlameUnitSystem, EffectDevices::SparkFountainSystem})
	{
		Loaded.Add(LoadObject<UNiagaraSystem>(nullptr, *StageAssets::ObjectPath(EffectDevices::SystemPath(Name))));
	}

	return Loaded;
}

/** A system's lightweight emitter of a name, or none. */
static const UNiagaraStatelessEmitter* EmitterOf(const UNiagaraSystem& System, const TCHAR* Name)
{
	const FNiagaraEmitterHandle* const Handle = System.GetEmitterHandles().FindByPredicate([Name](const FNiagaraEmitterHandle& Candidate) {
		return Candidate.GetName() == Name;
	});

	return Handle ? Handle->GetStatelessEmitter() : nullptr;
}

/** An emitter's first module of a class, or none. */
template <typename TModule> static const TModule* ModuleOf(const UNiagaraStatelessEmitter& Emitter)
{
	for (const UNiagaraStatelessModule* const Module : Emitter.GetModules())
	{
		if (const TModule* const Found = Cast<TModule>(Module))
		{
			return Found;
		}
	}

	return nullptr;
}

END_DEFINE_SPEC(FEffectSystemsSpec)

void FEffectSystemsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("draw the same particles at a held moment in every run: each system deterministic, each emitter on its own fixed seed"), [this]() {
		TSet<int32> Seeds;

		for (const UNiagaraSystem* const System : Systems())
		{
			if (!TestNotNull(TEXT("a device's system"), System))
			{
				continue;
			}

			TestTrue(*FString::Printf(TEXT("%s is deterministic"), *System->GetName()), System->NeedsDeterminism());

			for (const FNiagaraEmitterHandle& Handle : System->GetEmitterHandles())
			{
				const UNiagaraStatelessEmitter* const Emitter = Handle.GetStatelessEmitter();

				if (!TestNotNull(*FString::Printf(TEXT("%s's %s is a lightweight emitter"), *System->GetName(), *Handle.GetName().ToString()), Emitter))
				{
					continue;
				}

				const int32 Seed = Hidden<int32>(*Emitter->GetClass(), Emitter, TEXT("RandomSeed"));
				TestTrue(*FString::Printf(TEXT("%s's %s draws from its seed, not the clock"), *System->GetName(), *Handle.GetName().ToString()), Hidden<bool>(*Emitter->GetClass(), Emitter, TEXT("bDeterministic")));
				TestFalse(*FString::Printf(TEXT("%s's %s has a seed of its own (%d)"), *System->GetName(), *Handle.GetName().ToString(), Seed), Seed == 0 || Seeds.Contains(Seed));
				Seeds.Add(Seed);
			}
		}
	});

	It(TEXT("save the same bytes in every run: each emitter handle's id, which Niagara draws at random, derives from its system's path"), [this]() {
		for (UNiagaraSystem* const System : Systems())
		{
			if (!TestNotNull(TEXT("a device's system"), System))
			{
				continue;
			}

			const FString Path = System->GetPathName();

			for (const FNiagaraEmitterHandle& Handle : System->GetEmitterHandles())
			{
				const FGuid Id = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/%s"), *Path, *Handle.GetName().ToString()));
				TestEqual(*FString::Printf(TEXT("%s's %s id"), *System->GetName(), *Handle.GetName().ToString()), Handle.GetId(), Id);
				TestEqual(*FString::Printf(TEXT("%s's %s id name"), *System->GetName(), *Handle.GetName().ToString()), Handle.GetIdName(), FName(*Id.ToString()));
			}
		}
	});

	It(TEXT("streak a spark as far as its grain flies while the show's 1/200 s shutter is open"), [this]() {
		const UNiagaraSystem* const System = Systems()[2];
		if (!TestNotNull(TEXT("the spark fountain's system"), System))
		{
			return;
		}

		const UNiagaraStatelessEmitter* const Granules = EmitterOf(*System, TEXT("Granules"));
		if (!TestNotNull(TEXT("the fountain's granules"), Granules))
		{
			return;
		}

		const UNiagaraStatelessModule_InitializeParticle* const Initial = ModuleOf<UNiagaraStatelessModule_InitializeParticle>(*Granules);
		const UNiagaraStatelessModule_ScaleSpriteSizeBySpeed* const Streak = ModuleOf<UNiagaraStatelessModule_ScaleSpriteSizeBySpeed>(*Granules);
		if (!TestNotNull(TEXT("the granules' size"), Initial) || !TestNotNull(TEXT("the granules' streak"), Streak))
		{
			return;
		}

		// A grain thrown to the fountain's top crosses this many centimetres in 1/200 s; its sprite is a grain wide and stretched to that length at its fastest.
		const double Flight = EffectDevices::LaunchSpeedFor(EffectDevices::SparkMachine.MaximumHeightMetres) * 100.0 / 200.0;
		const double Streaked = Initial->SpriteSizeDistribution.Max.Y * Streak->MaxScaleFactor.Max.Y;

		TestEqual(TEXT("the fastest grain's streak, cm"), Streaked, Flight, Flight * 0.02);
		TestEqual(TEXT("the speed it is streaked at, cm/s"), static_cast<double>(Streak->VelocityThreshold.Max), Flight * 200.0, Flight * 200.0 * 0.02);
	});
}

#endif
