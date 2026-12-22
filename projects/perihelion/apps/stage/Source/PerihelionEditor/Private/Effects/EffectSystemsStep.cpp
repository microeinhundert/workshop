#include "Materials/MaterialInterface.h"
#include "NiagaraSystem.h"
#include "NiagaraSystemFactoryNew.h"
#include "Stateless/Modules/NiagaraStatelessModule_AccelerationForce.h"
#include "Stateless/Modules/NiagaraStatelessModule_AddVelocity.h"
#include "Stateless/Modules/NiagaraStatelessModule_CurlNoiseForce.h"
#include "Stateless/Modules/NiagaraStatelessModule_Drag.h"
#include "Stateless/Modules/NiagaraStatelessModule_GravityForce.h"
#include "Stateless/Modules/NiagaraStatelessModule_InitializeParticle.h"
#include "Stateless/Modules/NiagaraStatelessModule_ScaleColor.h"
#include "Stateless/Modules/NiagaraStatelessModule_ScaleSpriteSize.h"
#include "Stateless/Modules/NiagaraStatelessModule_ScaleSpriteSizeBySpeed.h"
#include "Stateless/Modules/NiagaraStatelessModule_ShapeLocation.h"
#include "Stateless/Modules/NiagaraStatelessModule_SpriteRotationRate.h"

#include "Co2Plume.h"
#include "EffectDevices.h"
#include "Effects/StatelessEmitters.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"

/**
 * The effect devices' Niagara systems, each a set of lightweight emitters whose particles follow the device's physics in closed form: launched at a speed, slowed by a linear drag, pushed by
 * gravity or buoyancy. Niagara works in centimetres with z up; the model's numbers are metres, so speeds and sizes are scaled here. Every emitter fires once, for the shot's valve time (the
 * `ValveSeconds` user parameter), so a component held at an age shows the shot at that age.
 */
namespace Perihelion::EffectSystems
{
	namespace
	{
		using namespace EffectDevices;

		constexpr float Centimetres = 100.0f;

		/** A user-bound range, for the speeds and rates the stage sets per device. */
		FNiagaraDistributionRangeFloat Bound(const TCHAR* Name)
		{
			FNiagaraDistributionRangeFloat Distribution;
			StatelessEmitters::Bind(Distribution, Name);

			return Distribution;
		}

		/** A range of two vectors. */
		FNiagaraDistributionRangeVector2 Range2(const FVector2f Min, const FVector2f Max)
		{
			FNiagaraDistributionRangeVector2 Distribution;
			Distribution.Mode = ENiagaraDistributionMode::NonUniformRange;
			Distribution.Min = Min;
			Distribution.Max = Max;

			return Distribution;
		}

		/** Starts an emitter's particles in a ball about the outlet, alive for a range of seconds, with a size and a random roll. */
		void Initialize(UNiagaraStatelessEmitter& Emitter, const float BallCentimetres, const FVector2f LifeSeconds, const FVector2f MinSize, const FVector2f MaxSize, const bool bRolls)
		{
			auto& Initial = StatelessEmitters::Enable<UNiagaraStatelessModule_InitializeParticle>(Emitter);
			Initial.LifetimeDistribution.InitRange(LifeSeconds.X, LifeSeconds.Y);
			Initial.ColorDistribution.InitConstant(FLinearColor::White);
			Initial.SpriteSizeDistribution = Range2(MinSize, MaxSize);
			Initial.SpriteRotationDistribution.InitRange(0.0f, bRolls ? 360.0f : 0.0f);

			auto& Shape = StatelessEmitters::Enable<UNiagaraStatelessModule_ShapeLocation>(Emitter);
			Shape.ShapePrimitive = ENSM_ShapePrimitive::Sphere;
			Shape.SphereRadius.InitRange(0.0f, BallCentimetres);
		}

		/** Launches an emitter's particles up a cone at a speed, metres a second, from a user parameter, and slows them by a drag, per second. */
		void Launch(UNiagaraStatelessEmitter& Emitter, const TCHAR* Speed, const float ConeDegrees, const FVector2f SpeedSpread, const FVector2f Drag)
		{
			auto& Velocity = StatelessEmitters::Enable<UNiagaraStatelessModule_AddVelocity>(Emitter);
			Velocity.VelocityType = ENSM_VelocityType::InCone;
			Velocity.ConeRotationType = ENSM_ConeRotationType::Direction;
			Velocity.ConeDirection.InitConstant(FVector3f::ZAxisVector);
			Velocity.ConeAngle = ConeDegrees;
			Velocity.ConeVelocityDistribution = Bound(Speed);
			Velocity.ConeVelocityScale.InitRange(SpeedSpread.X * Centimetres, SpeedSpread.Y * Centimetres);

			auto& Slowing = StatelessEmitters::Enable<UNiagaraStatelessModule_Drag>(Emitter);
			Slowing.DragDistribution.InitRange(Drag.X, Drag.Y);
		}

		/** Pushes an emitter's particles up (buoyancy) or down (gravity, the CO2's weight), metres a second squared. */
		void Push(UNiagaraStatelessEmitter& Emitter, const float Upward)
		{
			auto& Gravity = StatelessEmitters::Enable<UNiagaraStatelessModule_GravityForce>(Emitter);
			Gravity.GravityDistribution.InitConstant(FVector3f(0.0f, 0.0f, Upward * Centimetres));
		}

		/** Stirs an emitter's particles with curl noise, the turbulence a jet entrains. */
		void Stir(UNiagaraStatelessEmitter& Emitter, const float Strength, const float Frequency)
		{
			auto& Noise = StatelessEmitters::Enable<UNiagaraStatelessModule_CurlNoiseForce>(Emitter);
			Noise.NoiseStrength = Strength;
			Noise.NoiseFrequency = Frequency;
		}

		/** Grows an emitter's sprites over their life by a factor of their normalised age. */
		void Grow(UNiagaraStatelessEmitter& Emitter, TFunctionRef<float(float Age)> Factor)
		{
			auto& Scale = StatelessEmitters::Enable<UNiagaraStatelessModule_ScaleSpriteSize>(Emitter);
			StatelessEmitters::Curve(Scale.ScaleDistribution, 2, 33, [&Factor](const float Age, TArray<float>& Values) {
				Values.Add(Factor(Age));
				Values.Add(Factor(Age));
			});
		}

		/** Colours an emitter's particles over their life: linear RGB (a luminance in nits, or light per metre for a spark) and alpha. */
		void Paint(UNiagaraStatelessEmitter& Emitter, TFunctionRef<FLinearColor(float Age)> Color)
		{
			auto& Scale = StatelessEmitters::Enable<UNiagaraStatelessModule_ScaleColor>(Emitter);
			StatelessEmitters::Curve(Scale.ScaleDistribution, 4, 49, [&Color](const float Age, TArray<float>& Values) {
				const FLinearColor Value = Color(Age);
				Values.Append({Value.R, Value.G, Value.B, Value.A});
			});
		}

		/** A material the `EffectMaterials` step wrote, or the reason it is missing. */
		TValueOrError<UMaterialInterface*, FString> MaterialOf(FGeneratorContext& Context, const TCHAR* Name)
		{
			if (UMaterialInterface* Material = Context.FindMaterial(Name))
			{
				return MakeValue(Material);
			}

			return MakeError(FString::Printf(TEXT("%s is missing: run the EffectMaterials step first"), Name));
		}

		/** A new system at its path with the valve's user parameter. */
		UNiagaraSystem& NewSystem(FGeneratorContext& Context, const TCHAR* Name)
		{
			UNiagaraSystem& System = Context.NewAsset<UNiagaraSystem>(SystemPath(Name));
			UNiagaraSystemFactoryNew::InitializeSystem(&System, true);
			StatelessEmitters::AddUserFloat(System, SystemParameters::ValveSeconds, 1.0f);

			return System;
		}

		float Smooth(const float Edge0, const float Edge1, const float X)
		{
			return FMath::SmoothStep(Edge0, Edge1, X);
		}

		/**
		 * The jet's exit speed, metres a second, which its two streams' launches read.
		 */
		constexpr const TCHAR* ExitSpeed = TEXT("User.ExitSpeed");

		/**
		 * One of the CO2 jet's streams of puffs (`Co2Plume`): launched at the exit speed into the stream's cone, slowed by the air they entrain and sinking once spent, each as large, as drawn out
		 * and as dense at each age as the model says. A puff's alpha is its extinction at its centre, per metre, which the fog's material turns into what it hides.
		 */
		void AddPuffs(UNiagaraSystem& System, const TCHAR* Name, UMaterialInterface& Material, const Co2Plume::FPuffStream& Stream, const int32 Seed, const FBox& Bounds)
		{
			UNiagaraStatelessEmitter& Puffs =
				StatelessEmitters::AddEmitter(System, Name, Material, Stream.bIsHead ? ENiagaraSpriteAlignment::Unaligned : ENiagaraSpriteAlignment::VelocityAligned, FNiagaraDistributionRangeFloat(Stream.PuffsPerSecond), Bound(SystemParameters::ValveSeconds));
			const float Life = static_cast<float>(Stream.LifeSeconds);
			const float Width = static_cast<float>(2.0 * Co2Jet.NozzleRadiusMetres * Centimetres);
			const float Drag = static_cast<float>(Co2Jet.Drag);

			Initialize(Puffs, 2.0f, FVector2f(Life), FVector2f(Width), FVector2f(Width), Stream.bIsHead);
			Launch(Puffs, ExitSpeed, static_cast<float>(Stream.ConeDegrees), FVector2f(Stream.SpeedShares.Low, Stream.SpeedShares.High), FVector2f(Drag));
			Push(Puffs, static_cast<float>(-Co2Jet.SinkSpeed * Co2Jet.Drag));

			auto& Growth = StatelessEmitters::Enable<UNiagaraStatelessModule_ScaleSpriteSize>(Puffs);
			StatelessEmitters::Curve(Growth.ScaleDistribution, 2, 65, [&Stream](const float Age, TArray<float>& Values) {
				const Co2Plume::FPuff Puff = Co2Plume::PuffAt(Stream, Age * Stream.LifeSeconds);
				const double Grown = Puff.RadiusMetres / Co2Jet.NozzleRadiusMetres;
				Values.Append({static_cast<float>(Grown), static_cast<float>(Grown * Puff.Stretch)});
			});

			auto& Thinning = StatelessEmitters::Enable<UNiagaraStatelessModule_ScaleColor>(Puffs);
			StatelessEmitters::Curve(Thinning.ScaleDistribution, 4, 129, [&Stream](const float Age, TArray<float>& Values) {
				Values.Append({1.0f, 1.0f, 1.0f, static_cast<float>(Co2Plume::PuffAt(Stream, Age * Stream.LifeSeconds).Extinction)});
			});

			if (Stream.bIsHead)
			{
				Stir(Puffs, 45.0f, 40.0f);
			}

			StatelessEmitters::Settle(Puffs, Seed, Bounds);
		}

		/**
		 * The CO2 jet: the two streams of its plume, the hard white column and the head it blooms into, which hangs once the valve has closed.
		 */
		TValueOrError<void, FString> BuildCo2Jet(FGeneratorContext& Context)
		{
			const TValueOrError<UMaterialInterface*, FString> Material = MaterialOf(Context, Co2FogMaterial);
			if (Material.HasError())
			{
				return MakeError(Material.GetError());
			}

			UNiagaraSystem& System = NewSystem(Context, Co2JetSystem);
			StatelessEmitters::AddUserFloat(System, ExitSpeed, Co2Jet.ExitSpeed);
			const FBox Bounds(FVector(-450.0, -450.0, -200.0), FVector(450.0, 450.0, 900.0));
			AddPuffs(System, TEXT("Stem"), *Material.GetValue(), Co2Plume::Stem, 11, Bounds);
			AddPuffs(System, TEXT("Head"), *Material.GetValue(), Co2Plume::Head, 12, Bounds);

			return StatelessEmitters::Finish(System, Bounds);
		}

		/** How many of a flame's sprites a ray crosses through its body, which share its luminance between them. */
		constexpr double SpritesThroughFlame = 6.0;

		/**
		 * The flame unit: its burning body (sprites launched at the flame's speed, slowed by drag, lifted by buoyancy, rolling as they grow, glowing by the soot's black-body colour and eaten
		 * by turbulence as they cool), the blue premixed foot over the burner, and the shimmer of the hot gas that rises on after the flame.
		 */
		TValueOrError<void, FString> BuildFlameUnit(FGeneratorContext& Context)
		{
			const TValueOrError<UMaterialInterface*, FString> Flame = MaterialOf(Context, FlameMaterial);
			const TValueOrError<UMaterialInterface*, FString> Shimmer = MaterialOf(Context, HeatShimmerMaterial);
			if (Flame.HasError() || Shimmer.HasError())
			{
				return MakeError(Flame.HasError() ? Flame.GetError() : Shimmer.GetError());
			}

			UNiagaraSystem& System = NewSystem(Context, FlameUnitSystem);
			StatelessEmitters::AddUserFloat(System, SystemParameters::FlameSpeed, FlameSpeedFor(FlameUnit.HeightMetres));
			const FBox Bounds(FVector(-300.0, -300.0, -50.0), FVector(300.0, 300.0, 1000.0));
			const float Buoyancy = 4.0f;

			UNiagaraStatelessEmitter& Body = StatelessEmitters::AddEmitter(System, TEXT("Body"), *Flame.GetValue(), ENiagaraSpriteAlignment::Unaligned, FNiagaraDistributionRangeFloat(160.0f), Bound(SystemParameters::ValveSeconds));
			Initialize(Body, 12.0f, FVector2f(0.55f, 0.75f), FVector2f(25.0f), FVector2f(40.0f), true);
			Launch(Body, SystemParameters::FlameSpeed, 5.0f, FVector2f(0.95f, 1.05f), FVector2f(FlameUnit.Drag * 0.85, FlameUnit.Drag * 1.15));
			Push(Body, Buoyancy);
			Stir(Body, 160.0f, 60.0f);
			Grow(Body, [](const float Age) {
				return 1.0f + 2.6f * FMath::Sqrt(Age);
			});
			Paint(Body, [](const float Age) {
				const double Kelvin = FMath::Lerp(FlameUnit.SootKelvin, FlameUnit.TipKelvin, Smooth(0.35f, 1.0f, Age));
				const double Soot = FMath::Lerp(0.15, 1.0, Smooth(0.0f, 0.12f, Age));
				const double Nits = FlameEmissivity(FlameUnit.HeightMetres) * BlackBodyLuminance(Kelvin) * Soot / SpritesThroughFlame;
				FLinearColor Color = BlackBodyColor(Kelvin) * static_cast<float>(Nits);
				Color.A = 1.0f - Smooth(0.3f, 1.0f, Age);
				return Color;
			});
			StatelessEmitters::Settle(Body, 21, Bounds);

			UNiagaraStatelessEmitter& Foot = StatelessEmitters::AddEmitter(System, TEXT("Foot"), *Flame.GetValue(), ENiagaraSpriteAlignment::Unaligned, FNiagaraDistributionRangeFloat(90.0f), Bound(SystemParameters::ValveSeconds));
			Initialize(Foot, 6.0f, FVector2f(0.06f, 0.09f), FVector2f(20.0f), FVector2f(28.0f), true);
			Launch(Foot, SystemParameters::FlameSpeed, 3.0f, FVector2f(0.4f, 0.5f), FVector2f(FlameUnit.Drag));
			Paint(Foot, [](const float Age) {
				const FLinearColor Blue = FLinearColor(0.18f, 0.36f, 1.0f) / FLinearColor(0.18f, 0.36f, 1.0f).GetLuminance();
				FLinearColor Color = Blue * static_cast<float>(FlameUnit.FootLuminance / 3.0);
				Color.A = 1.0f - Smooth(0.5f, 1.0f, Age);
				return Color;
			});
			StatelessEmitters::Settle(Foot, 22, Bounds);

			UNiagaraStatelessEmitter& Hot = StatelessEmitters::AddEmitter(System, TEXT("Shimmer"), *Shimmer.GetValue(), ENiagaraSpriteAlignment::Unaligned, FNiagaraDistributionRangeFloat(30.0f), Bound(SystemParameters::ValveSeconds));
			Initialize(Hot, 15.0f, FVector2f(FlameUnit.ShimmerSeconds * 0.85, FlameUnit.ShimmerSeconds * 1.15), FVector2f(80.0f), FVector2f(120.0f), true);
			Launch(Hot, SystemParameters::FlameSpeed, 6.0f, FVector2f(0.9f, 1.0f), FVector2f(FlameUnit.Drag));
			Push(Hot, Buoyancy);
			Grow(Hot, [](const float Age) {
				return 1.0f + Age;
			});
			Paint(Hot, [](const float Age) {
				return FLinearColor(0.0f, 0.0f, 0.0f, Smooth(0.25f, 0.4f, Age) * (1.0f - Smooth(0.5f, 1.0f, Age)));
			});
			StatelessEmitters::Settle(Hot, 23, Bounds);

			return StatelessEmitters::Finish(System, Bounds);
		}

		/** A spark sprite's width, metres: wide enough to stay stable as it shrinks below a pixel, where the renderer's pixel coverage keeps its light. */
		constexpr double SparkWidthMetres = 0.004;

		/** The light per metre of a granule's streak at a temperature (its luminance times its area over the sprite's width), which the spark material divides by the streak's length. */
		FLinearColor GranuleLight(const double Kelvin)
		{
			const double Area = UE_DOUBLE_PI * FMath::Square(SparkMachine.GranuleDiameterMetres / 2.0);
			return BlackBodyColor(Kelvin) * static_cast<float>(SparkMachine.Emissivity * BlackBodyLuminance(Kelvin) * Area / SparkWidthMetres);
		}

		/**
		 * The spark fountain: thousands of granules a second, thrown up a narrow cone at the launch speed for the fountain's height, slowed by the air and pulled down by gravity, cooling from
		 * the nozzle's temperature as they fly and burning out; each drawn as the streak it leaves in one shutter, its length its speed times the shutter. A small hot glow sits on the nozzle.
		 */
		TValueOrError<void, FString> BuildSparkFountain(FGeneratorContext& Context)
		{
			const TValueOrError<UMaterialInterface*, FString> Material = MaterialOf(Context, SparkMaterial);
			if (Material.HasError())
			{
				return MakeError(Material.GetError());
			}

			UNiagaraSystem& System = NewSystem(Context, SparkFountainSystem);
			const FSparkMachineState Full = {.bIsArmed = true, .HeightMetres = SparkMachine.MaximumHeightMetres};
			StatelessEmitters::AddUserFloat(System, SystemParameters::LaunchSpeed, LaunchSpeedFor(Full.HeightMetres));
			StatelessEmitters::AddUserFloat(System, SystemParameters::GranuleRate, GranuleRate(Full));
			const FBox Bounds(FVector(-350.0, -350.0, -250.0), FVector(350.0, 350.0, 650.0));
			const float Width = SparkWidthMetres * Centimetres;
			const float FastestSpeed = LaunchSpeedFor(SparkMachine.MaximumHeightMetres) * Centimetres;

			UNiagaraStatelessEmitter& Granules = StatelessEmitters::AddEmitter(System, TEXT("Granules"), *Material.GetValue(), ENiagaraSpriteAlignment::VelocityAligned, Bound(SystemParameters::GranuleRate), Bound(SystemParameters::ValveSeconds));
			Initialize(Granules, 1.5f, FVector2f(SparkMachine.GlowSeconds * SparkMachine.ShortestGlowShare, SparkMachine.GlowSeconds), FVector2f(Width), FVector2f(Width), false);
			Launch(Granules, SystemParameters::LaunchSpeed, 7.0f, FVector2f(0.92f, 1.08f), FVector2f(SparkMachine.Drag * 0.85, SparkMachine.Drag * 1.15));
			Push(Granules, -9.81f);

			auto& Streak = StatelessEmitters::Enable<UNiagaraStatelessModule_ScaleSpriteSizeBySpeed>(Granules);
			Streak.VelocityThreshold.InitConstant(FastestSpeed);
			Streak.MinScaleFactor.InitConstant(FVector2f(1.0f, 1.0f));
			Streak.MaxScaleFactor.InitConstant(FVector2f(1.0f, FastestSpeed * ShutterSeconds / Width));

			Paint(Granules, [](const float Age) {
				const double Kelvin = FMath::Lerp(SparkMachine.NozzleKelvin, SparkMachine.FadingKelvin, FMath::Pow(Age, 0.7f));
				return GranuleLight(Kelvin) * (1.0f - Smooth(0.85f, 1.0f, Age));
			});
			Cast<UNiagaraSpriteRendererProperties>(Granules.GetRenderers()[0])->PixelCoverageMode = ENiagaraRendererPixelCoverageMode::Enabled_RGB;
			StatelessEmitters::Settle(Granules, 31, Bounds);

			UNiagaraStatelessEmitter& Glow = StatelessEmitters::AddEmitter(System, TEXT("NozzleGlow"), *Material.GetValue(), ENiagaraSpriteAlignment::Unaligned, FNiagaraDistributionRangeFloat(60.0f), Bound(SystemParameters::ValveSeconds));
			Initialize(Glow, 2.0f, FVector2f(0.08f, 0.14f), FVector2f(5.0f), FVector2f(8.0f), true);
			Paint(Glow, [](const float Age) {
				return GranuleLight(SparkMachine.NozzleKelvin) * 40.0f * (1.0f - Smooth(0.5f, 1.0f, Age));
			});
			StatelessEmitters::Settle(Glow, 32, Bounds);

			return StatelessEmitters::Finish(System, Bounds);
		}
	}
}

// The effect devices' Niagara systems: the CO2 jet, the flame unit and the spark fountain. They name the effects' materials, so they need the step that writes them.
PERIHELION_GENERATOR_STEP(EffectSystems, Perihelion::StepOrder::Meshes, EffectMaterials)
{
	using namespace Perihelion::EffectSystems;

	for (TValueOrError<void, FString> (*Build)(Perihelion::FGeneratorContext&) : {&BuildCo2Jet, &BuildFlameUnit, &BuildSparkFountain})
	{
		const TValueOrError<void, FString> Built = Build(Context);
		if (Built.HasError())
		{
			return MakeError(Built.GetError());
		}
	}

	return MakeValue();
}
