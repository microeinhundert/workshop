#include "Misc/AutomationTest.h"

#include "Materials/MaterialInterface.h"
#include "NiagaraEmitterHandle.h"
#include "NiagaraSystem.h"
#include "Stateless/Modules/NiagaraStatelessModule_AddVelocity.h"
#include "Stateless/Modules/NiagaraStatelessModule_Drag.h"
#include "Stateless/Modules/NiagaraStatelessModule_GravityForce.h"
#include "Stateless/Modules/NiagaraStatelessModule_InitializeParticle.h"
#include "Stateless/Modules/NiagaraStatelessModule_ScaleColor.h"
#include "Stateless/Modules/NiagaraStatelessModule_ScaleSpriteSize.h"
#include "Stateless/NiagaraStatelessEmitter.h"
#include "Stateless/NiagaraStatelessEmitterData.h"
#include "UObject/UnrealType.h"

#include "Co2Plume.h"
#include "EffectDevices.h"
#include "Kernel/GeneratorContext.h"
#include "StageAssets.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The effect devices' Niagara systems, read back from what `npm run unreal:generate` saved
 * under `Content/`: the spec runs after a generate, as every look of the stage does.
 */
BEGIN_DEFINE_SPEC(FEffectSystemsSpec, "Perihelion.EffectSystems", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A property the engine keeps from code, read by its name.
 */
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

/**
 * Every device's system, as the stage loads it.
 */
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

/**
 * A system's lightweight emitter of a name, or none.
 */
static const UNiagaraStatelessEmitter* EmitterOf(const UNiagaraSystem& System, const TCHAR* Name)
{
	const FNiagaraEmitterHandle* const Handle = System.GetEmitterHandles().FindByPredicate([Name](const FNiagaraEmitterHandle& Candidate) {
		return Candidate.GetName() == Name;
	});

	return Handle ? Handle->GetStatelessEmitter() : nullptr;
}

/**
 * An emitter's first module of a class, or none.
 */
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

	It(TEXT("let every emitter out: the engine keeps each one's spawn rate, which it drops where it takes the rate for zero"), [this]() {
		for (const UNiagaraSystem* const System : Systems())
		{
			if (!TestNotNull(TEXT("a device's system"), System))
			{
				continue;
			}

			for (const FNiagaraEmitterHandle& Handle : System->GetEmitterHandles())
			{
				const UNiagaraStatelessEmitter* const Emitter = Handle.GetStatelessEmitter();
				const FNiagaraStatelessEmitterDataPtr Built = Emitter ? Emitter->GetEmitterData() : nullptr;

				if (TestTrue(*FString::Printf(TEXT("%s's %s is built"), *System->GetName(), *Handle.GetName().ToString()), Built.IsValid()))
				{
					TestEqual(*FString::Printf(TEXT("%s's %s: spawn rates"), *System->GetName(), *Handle.GetName().ToString()), Built->SpawnInfos.Num(), 1);
				}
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

	It(TEXT("draw a jet's puffs as the plume the beams read is made of, so a beam lights the fog the jet shows"), [this]() {
		const UNiagaraSystem* const System = Systems()[0];
		if (!TestNotNull(TEXT("the jet's system"), System))
		{
			return;
		}

		for (const TPair<const TCHAR*, Co2Plume::FPuffStream>& Named : {MakeTuple(TEXT("Stem"), Co2Plume::Stem), MakeTuple(TEXT("Head"), Co2Plume::Head)})
		{
			const Co2Plume::FPuffStream& Stream = Named.Value;
			const UNiagaraStatelessEmitter* const Emitter = EmitterOf(*System, Named.Key);
			if (!TestNotNull(*FString::Printf(TEXT("the jet's %s"), Named.Key), Emitter))
			{
				continue;
			}

			const auto* const Initial = ModuleOf<UNiagaraStatelessModule_InitializeParticle>(*Emitter);
			const auto* const Launch = ModuleOf<UNiagaraStatelessModule_AddVelocity>(*Emitter);
			const auto* const Drag = ModuleOf<UNiagaraStatelessModule_Drag>(*Emitter);
			const auto* const Weight = ModuleOf<UNiagaraStatelessModule_GravityForce>(*Emitter);
			const auto* const Growth = ModuleOf<UNiagaraStatelessModule_ScaleSpriteSize>(*Emitter);
			const auto* const Thinning = ModuleOf<UNiagaraStatelessModule_ScaleColor>(*Emitter);
			const TArray<FNiagaraStatelessSpawnInfo>& Spawns = Hidden<TArray<FNiagaraStatelessSpawnInfo>>(*UNiagaraStatelessEmitter::StaticClass(), Emitter, TEXT("SpawnInfos"));

			TestEqual(*FString::Printf(TEXT("%s: puffs a second"), Named.Key), static_cast<double>(Spawns[0].Rate.Min), Stream.PuffsPerSecond, 1e-3);
			TestEqual(*FString::Printf(TEXT("%s: a puff's life, s"), Named.Key), static_cast<double>(Initial->LifetimeDistribution.Max), Stream.LifeSeconds, 1e-4);
			TestEqual(*FString::Printf(TEXT("%s: its mean size at the nozzle, cm"), Named.Key), static_cast<double>(Initial->SpriteSizeDistribution.Min.X + Initial->SpriteSizeDistribution.Max.X) / 2.0, 10.0, 1e-3);
			TestEqual(*FString::Printf(TEXT("%s: its slowest launch, cm/s for each m/s"), Named.Key), static_cast<double>(Launch->ConeVelocityScale.Min), Stream.SpeedShares.Low * 100.0, 1e-3);
			TestEqual(*FString::Printf(TEXT("%s: its fastest"), Named.Key), static_cast<double>(Launch->ConeVelocityScale.Max), Stream.SpeedShares.High * 100.0, 1e-3);
			TestEqual(*FString::Printf(TEXT("%s: its drag, per s"), Named.Key), static_cast<double>(Drag->DragDistribution.Max), 6.0, 1e-4);
			TestEqual(*FString::Printf(TEXT("%s: the speed its weight sinks it at against its drag, cm/s"), Named.Key), static_cast<double>(Weight->GravityDistribution.Min.Z) / 6.0, -60.0, 1e-2);

			for (int32 Sample = 1; Sample < 32; ++Sample)
			{
				const float Age = static_cast<float>(Sample) / 32.0f;
				const Co2Plume::FPuff Puff = Co2Plume::PuffAt(Stream, Age * Stream.LifeSeconds);
				const double Width = 10.0 * Growth->ScaleDistribution.ChannelCurves[0].Eval(Age);
				const double Length = 10.0 * Growth->ScaleDistribution.ChannelCurves[1].Eval(Age);

				TestEqual(*FString::Printf(TEXT("%s: a puff's width at %.2f of its life, cm"), Named.Key, Age), Width, 200.0 * Puff.RadiusMetres, 0.5);
				TestEqual(*FString::Printf(TEXT("%s: its length, cm"), Named.Key), Length, 200.0 * Puff.RadiusMetres * Puff.Stretch, 1.0);
				TestEqual(*FString::Printf(TEXT("%s: its extinction, per m"), Named.Key), static_cast<double>(Thinning->ScaleDistribution.ChannelCurves[3].Eval(Age)), Puff.Extinction, FMath::Max(Puff.Extinction * 0.03, 1e-3));
			}
		}
	});

	It(TEXT("burn no part of a flame longer than its gas burns: the picture's flame is out when the model's is"), [this]() {
		const UNiagaraSystem* const System = Systems()[1];
		if (!TestNotNull(TEXT("the flame unit's system"), System))
		{
			return;
		}

		for (const TCHAR* const Name : {TEXT("Body"), TEXT("Tongues"), TEXT("Foot"), TEXT("Guttering")})
		{
			const UNiagaraStatelessEmitter* const Emitter = EmitterOf(*System, Name);
			const auto* const Initial = Emitter ? ModuleOf<UNiagaraStatelessModule_InitializeParticle>(*Emitter) : nullptr;

			if (TestNotNull(*FString::Printf(TEXT("the flame's %s"), Name), Initial))
			{
				TestTrue(*FString::Printf(TEXT("the flame's %s lives %.2f s, its gas burns .45 s"), Name, Initial->LifetimeDistribution.Max), Initial->LifetimeDistribution.Max <= 0.4501f);
			}
		}
	});

	It(TEXT("streak a spark as far as its grain flies while the camera's 1/120 s shutter is open"), [this]() {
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

		const UMaterialInterface* const Material = LoadObject<UMaterialInterface>(nullptr, *StageAssets::ObjectPath(StageAssets::MaterialPath(EffectDevices::SparkMaterial)));
		const auto* const Initial = ModuleOf<UNiagaraStatelessModule_InitializeParticle>(*Granules);
		const auto* const Launch = ModuleOf<UNiagaraStatelessModule_AddVelocity>(*Granules);
		if (!TestNotNull(TEXT("the sparks' material"), Material) || !TestNotNull(TEXT("the granules' size"), Initial) || !TestNotNull(TEXT("the granules' launch"), Launch))
		{
			return;
		}

		float Shutter = 0.0f;
		TestTrue(TEXT("the material draws a streak for a shutter"), Material->GetScalarParameterValue(FMaterialParameterInfo(EffectDevices::ShutterParameter), Shutter));
		TestEqual(TEXT("the shutter, s"), Shutter, 1.0f / 120.0f, 1e-6f);

		// The fastest grain of a fountain at its full height crosses this many centimetres in 1/120 s, and its sprite
		// holds them with a few centimetres to spare at each end.
		const double Longest = EffectDevices::LaunchSpeedFor(5.0) * Launch->ConeVelocityScale.Max / 120.0;
		TestTrue(*FString::Printf(TEXT("a sprite %.1f cm long holds a streak of %.1f cm"), Initial->SpriteSizeDistribution.Min.Y, Longest), Initial->SpriteSizeDistribution.Min.Y > Longest + 4.0);
	});
}

#endif
