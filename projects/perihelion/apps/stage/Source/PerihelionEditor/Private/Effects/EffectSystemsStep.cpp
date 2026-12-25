#include "Materials/MaterialInterface.h"
#include "NiagaraSystem.h"
#include "NiagaraSystemFactoryNew.h"
#include "Stateless/Modules/NiagaraStatelessModule_AddVelocity.h"
#include "Stateless/Modules/NiagaraStatelessModule_CurlNoiseForce.h"
#include "Stateless/Modules/NiagaraStatelessModule_Drag.h"
#include "Stateless/Modules/NiagaraStatelessModule_GravityForce.h"
#include "Stateless/Modules/NiagaraStatelessModule_InitializeParticle.h"
#include "Stateless/Modules/NiagaraStatelessModule_ScaleColor.h"
#include "Stateless/Modules/NiagaraStatelessModule_ScaleSpriteSize.h"
#include "Stateless/Modules/NiagaraStatelessModule_ShapeLocation.h"

#include "Co2Plume.h"
#include "EffectDevices.h"
#include "Effects/StatelessEmitters.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"

/**
 * The effect devices' Niagara systems, each a set of lightweight emitters whose particles follow the device's physics
 * in closed form: launched at a speed, slowed by a linear drag, pushed by gravity or buoyancy. Niagara works in
 * centimetres with z up; the model's numbers are metres, so speeds and sizes are scaled here. Every emitter fires once,
 * for the shot's valve time (the `ValveSeconds` user parameter), so a component held at an age shows the shot at that
 * age.
 */
namespace Perihelion::EffectSystems
{
	namespace
	{
		using namespace EffectDevices;

		/**
		 * Niagara's centimetres in one of the model's metres.
		 */
		constexpr float Centimetres = 100.0f;

		/**
		 * A user-bound range, for the speeds and rates the stage sets per device.
		 */
		FNiagaraDistributionRangeFloat Bound(const TCHAR* Name)
		{
			FNiagaraDistributionRangeFloat Distribution;
			StatelessEmitters::Bind(Distribution, Name);

			return Distribution;
		}

		/**
		 * A range of two vectors.
		 */
		FNiagaraDistributionRangeVector2 Range2(const FVector2f Min, const FVector2f Max)
		{
			FNiagaraDistributionRangeVector2 Distribution;
			Distribution.Mode = ENiagaraDistributionMode::NonUniformRange;
			Distribution.Min = Min;
			Distribution.Max = Max;

			return Distribution;
		}

		/**
		 * Starts an emitter's particles in a ball about the outlet, alive for a range of seconds, with a size and a
		 * random roll.
		 */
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

		/**
		 * Launches an emitter's particles up a cone at a speed, metres a second, from a user parameter, and slows them
		 * by a drag, per second.
		 */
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

		/**
		 * Pushes an emitter's particles up (buoyancy) or down (gravity, the CO2's weight), metres a second squared.
		 */
		void Push(UNiagaraStatelessEmitter& Emitter, const float Upward)
		{
			auto& Gravity = StatelessEmitters::Enable<UNiagaraStatelessModule_GravityForce>(Emitter);
			Gravity.GravityDistribution.InitConstant(FVector3f(0.0f, 0.0f, Upward * Centimetres));
		}

		/**
		 * Stirs an emitter's particles with curl noise, the turbulence a jet entrains.
		 */
		void Stir(UNiagaraStatelessEmitter& Emitter, const float Strength, const float Frequency)
		{
			auto& Noise = StatelessEmitters::Enable<UNiagaraStatelessModule_CurlNoiseForce>(Emitter);
			Noise.NoiseStrength = Strength;
			Noise.NoiseFrequency = Frequency;
		}

		/**
		 * Grows an emitter's sprites over their life by a factor of their normalised age.
		 */
		void Grow(UNiagaraStatelessEmitter& Emitter, const TFunctionRef<float(float Age)>& Factor)
		{
			auto& Scale = StatelessEmitters::Enable<UNiagaraStatelessModule_ScaleSpriteSize>(Emitter);
			StatelessEmitters::Curve(Scale.ScaleDistribution, 2, 33, [&Factor](const float Age, TArray<float>& Values) {
				Values.Add(Factor(Age));
				Values.Add(Factor(Age));
			});
		}

		/**
		 * Colours an emitter's particles over their life: linear RGB (a luminance in nits, or light per metre for a
		 * spark) and alpha.
		 */
		void Paint(UNiagaraStatelessEmitter& Emitter, const TFunctionRef<FLinearColor(float Age)>& Color)
		{
			auto& Scale = StatelessEmitters::Enable<UNiagaraStatelessModule_ScaleColor>(Emitter);
			StatelessEmitters::Curve(Scale.ScaleDistribution, 4, 49, [&Color](const float Age, TArray<float>& Values) {
				const FLinearColor Value = Color(Age);
				Values.Append({Value.R, Value.G, Value.B, Value.A});
			});
		}

		/**
		 * A material the `EffectMaterials` step wrote, or the reason it is missing.
		 */
		TValueOrError<UMaterialInterface*, FString> MaterialOf(FGeneratorContext& Context, const TCHAR* Name)
		{
			if (UMaterialInterface* Material = Context.FindMaterial(Name))
			{
				return MakeValue(Material);
			}

			return MakeError(FString::Printf(TEXT("%s is missing: run the EffectMaterials step first"), Name));
		}

		/**
		 * A new system at its path with the valve's user parameter.
		 */
		UNiagaraSystem& NewSystem(FGeneratorContext& Context, const TCHAR* Name)
		{
			UNiagaraSystem& System = Context.NewAsset<UNiagaraSystem>(SystemPath(Name));
			UNiagaraSystemFactoryNew::InitializeSystem(&System, true);
			StatelessEmitters::AddUserFloat(System, SystemParameters::ValveSeconds, 1.0f);

			return System;
		}

		/**
		 * A smooth step from 0 at the first edge to 1 at the second.
		 */
		float Smooth(const float Edge0, const float Edge1, const float X)
		{
			return FMath::SmoothStep(Edge0, Edge1, X);
		}

		/**
		 * The jet's exit speed, metres a second, which its two streams' launches read.
		 */
		constexpr const TCHAR* ExitSpeed = TEXT("User.ExitSpeed");

		/**
		 * One of the CO2 jet's streams of puffs (`Co2Plume`): launched at the exit speed into the stream's cone, slowed
		 * by the air they entrain and sinking once spent, each as large, as drawn out and as dense at each age as the
		 * model says. A puff's red is the share of its snow that is left and its alpha its extinction at its centre,
		 * per metre, which the fog's material turns into what it hides.
		 */
		void AddPuffs(UNiagaraSystem& System, const TCHAR* Name, UMaterialInterface& Material, const Co2Plume::FPuffStream& Stream, const int32 Seed, const FBox& Bounds)
		{
			UNiagaraStatelessEmitter& Puffs =
				StatelessEmitters::AddEmitter(System, Name, Material, Stream.bIsHead ? ENiagaraSpriteAlignment::Unaligned : ENiagaraSpriteAlignment::VelocityAligned, FNiagaraDistributionRangeFloat(Stream.PuffsPerSecond), Bound(SystemParameters::ValveSeconds));
			const float Life = static_cast<float>(Stream.LifeSeconds);
			const float Width = static_cast<float>(2.0 * Co2Jet.NozzleRadiusMetres * Centimetres);
			const float Drag = static_cast<float>(Co2Jet.Drag);

			Initialize(Puffs, 2.0f, FVector2f(Life), FVector2f(Width * Co2Plume::SizeShares.Low), FVector2f(Width * Co2Plume::SizeShares.High), Stream.bIsHead);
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
				const Co2Plume::FPuff Puff = Co2Plume::PuffAt(Stream, Age * Stream.LifeSeconds);
				Values.Append({static_cast<float>(Puff.SnowLeft), 0.0f, 0.0f, static_cast<float>(Puff.Extinction)});
			});

			if (Stream.bIsHead)
			{
				Stir(Puffs, 45.0f, 40.0f);
			}

			StatelessEmitters::Settle(Puffs, Seed, Bounds);
		}

		/**
		 * The CO2 jet: the two streams of its plume, the hard white column and the head it blooms into, which hangs
		 * once the valve has closed.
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

		/**
		 * How many of a flame's sprites a ray crosses through its body, which share its luminance between them.
		 */
		constexpr double SpritesThroughFlame = 4.5;

		/**
		 * The colour a flame's parcel carries to the flame's material: its soot's temperature in thousands of kelvin in
		 * red, the emissivity its sprite adds in green, and how much of it is left to burn in alpha.
		 */
		FLinearColor Burning(const double Kelvin, const double Emissivity, const float Left)
		{
			return FLinearColor(static_cast<float>(Kelvin / 1000.0), static_cast<float>(Emissivity), 0.0f, Left);
		}

		/**
		 * Grows an emitter's sprites from their size at the nozzle as the air slows them and they spread, by a factor
		 * where it has stopped them, and draws them out along their flight by as many times while they are fast. Their
		 * life is given in seconds, their drag per second.
		 */
		void Spread(UNiagaraStatelessEmitter& Emitter, const float Life, const float Drag, const float Factor, const float Stretch)
		{
			auto& Scale = StatelessEmitters::Enable<UNiagaraStatelessModule_ScaleSpriteSize>(Emitter);
			StatelessEmitters::Curve(Scale.ScaleDistribution, 2, 33, [=](const float Age, TArray<float>& Values) {
				const float Slowed = FMath::Exp(-Drag * Age * Life);
				const float Width = FMath::Lerp(Factor, 1.0f, Slowed);
				Values.Append({Width, Width * FMath::Lerp(1.0f, Stretch, Slowed)});
			});
		}

		/**
		 * The flame unit. Each sprite is a parcel of gas that burns for `DieSeconds`, the time it takes to fly the
		 * flame's height, so no sprite outlives the flame the model says is out. The body is a column of them, launched
		 * fast and slowed hard, which pile up into a ball at its top; tongues tear off it higher up and wander off on
		 * the turbulence; the blue foot stands over the nozzle; a small flame gutters there after the valve has closed;
		 * and the hot gas shimmers on over the spent flame.
		 */
		TValueOrError<void, FString> BuildFlameUnit(FGeneratorContext& Context)
		{
			const TValueOrError<UMaterialInterface*, FString> Flame = MaterialOf(Context, FlameMaterial);
			const TValueOrError<UMaterialInterface*, FString> BlueFoot = MaterialOf(Context, FlameFootMaterial);
			const TValueOrError<UMaterialInterface*, FString> Shimmer = MaterialOf(Context, HeatShimmerMaterial);

			for (const TValueOrError<UMaterialInterface*, FString>* const Material : {&Flame, &BlueFoot, &Shimmer})
			{
				if (Material->HasError())
				{
					return MakeError(Material->GetError());
				}
			}

			UNiagaraSystem& System = NewSystem(Context, FlameUnitSystem);
			StatelessEmitters::AddUserFloat(System, SystemParameters::FlameSpeed, FlameSpeedFor(FlameUnit.HeightMetres));
			const FBox Bounds(FVector(-300.0, -300.0, -50.0), FVector(300.0, 300.0, 1000.0));
			const float Buoyancy = 4.0f;
			const float Burns = static_cast<float>(FlameUnit.DieSeconds);
			const float Drag = static_cast<float>(FlameUnit.Drag);
			const double Glow = FlameEmissivity(FlameUnit.HeightMetres) / SpritesThroughFlame;

			// How far through its life a parcel has climbed the blue foot, from where its soot glows.
			const float SootShare = static_cast<float>(FlameUnit.FootHeightMetres / FlameSpeedFor(FlameUnit.HeightMetres)) / Burns;

			UNiagaraStatelessEmitter& Body = StatelessEmitters::AddEmitter(System, TEXT("Body"), *Flame.GetValue(), ENiagaraSpriteAlignment::VelocityAligned, FNiagaraDistributionRangeFloat(280.0f), Bound(SystemParameters::ValveSeconds));
			Initialize(Body, 3.0f, FVector2f(Burns * 0.75f, Burns), FVector2f(11.0f), FVector2f(15.0f), false);
			Launch(Body, SystemParameters::FlameSpeed, 9.0f, FVector2f(FlameUnit.SlowestLaunchShare, 1.0f), FVector2f(Drag * 0.9f, Drag * 1.1f));
			Push(Body, Buoyancy);
			Stir(Body, 60.0f, 90.0f);
			Spread(Body, Burns, Drag, 5.5f, 2.2f);
			Paint(Body, [Glow, SootShare](const float Age) {
				const double Kelvin = FMath::Lerp(FlameUnit.SootKelvin, FlameUnit.TipKelvin, Smooth(0.5f, 1.0f, Age));
				return Burning(Kelvin, Glow * Smooth(0.3f * SootShare, 1.5f * SootShare, Age), 1.0f - Smooth(static_cast<float>(FlameUnit.BurningShare), 1.0f, Age));
			});
			StatelessEmitters::Settle(Body, 21, Bounds);

			UNiagaraStatelessEmitter& Tongues = StatelessEmitters::AddEmitter(System, TEXT("Tongues"), *Flame.GetValue(), ENiagaraSpriteAlignment::VelocityAligned, FNiagaraDistributionRangeFloat(160.0f), Bound(SystemParameters::ValveSeconds));
			Initialize(Tongues, 6.0f, FVector2f(Burns * 0.5f, Burns * 0.8f), FVector2f(7.0f), FVector2f(13.0f), false);
			Launch(Tongues, SystemParameters::FlameSpeed, 12.0f, FVector2f(0.4f, 1.02f), FVector2f(Drag * 0.9f, Drag * 1.1f));
			Push(Tongues, Buoyancy);
			Stir(Tongues, 160.0f, 120.0f);
			Spread(Tongues, Burns, Drag, 3.0f, 2.5f);
			Paint(Tongues, [Glow](const float Age) {
				const double Kelvin = FMath::Lerp(FlameUnit.SootKelvin - 80.0, FlameUnit.TipKelvin - 80.0, Smooth(0.3f, 1.0f, Age));
				return Burning(Kelvin, 0.7 * Glow * Smooth(0.1f, 0.3f, Age), 0.75f * (1.0f - Smooth(0.3f, 1.0f, Age)));
			});
			StatelessEmitters::Settle(Tongues, 24, Bounds);

			UNiagaraStatelessEmitter& Foot = StatelessEmitters::AddEmitter(System, TEXT("Foot"), *BlueFoot.GetValue(), ENiagaraSpriteAlignment::VelocityAligned, FNiagaraDistributionRangeFloat(200.0f), Bound(SystemParameters::ValveSeconds));
			Initialize(Foot, 3.0f, FVector2f(0.05f, 0.07f), FVector2f(11.0f), FVector2f(15.0f), false);
			Launch(Foot, SystemParameters::FlameSpeed, 8.0f, FVector2f(0.15f, 0.3f), FVector2f(Drag));
			Spread(Foot, 0.07f, Drag, 2.0f, 2.0f);
			Paint(Foot, [](const float Age) {
				const FLinearColor Blue = FLinearColor(0.08f, 0.22f, 1.0f) / FLinearColor(0.08f, 0.22f, 1.0f).GetLuminance();
				// About three sprites lie one behind the other across the foot.
				FLinearColor Color = Blue * static_cast<float>(FlameUnit.FootLuminance / 3.0);
				Color.A = 0.8f * (1.0f - Smooth(0.4f, 1.0f, Age));
				return Color;
			});
			StatelessEmitters::Settle(Foot, 22, Bounds);

			UNiagaraStatelessEmitter& Guttering = StatelessEmitters::AddEmitter(System, TEXT("Guttering"), *Flame.GetValue(), ENiagaraSpriteAlignment::VelocityAligned, FNiagaraDistributionRangeFloat(45.0f), Bound(SystemParameters::ValveSeconds));
			Initialize(Guttering, 2.0f, FVector2f(Burns * 0.5f, Burns), FVector2f(7.0f), FVector2f(11.0f), false);
			Launch(Guttering, SystemParameters::FlameSpeed, 10.0f, FVector2f(0.03f, 0.1f), FVector2f(Drag * 0.5f));
			Push(Guttering, Buoyancy);
			Spread(Guttering, Burns, Drag * 0.5f, 1.6f, 2.5f);
			Paint(Guttering, [Glow](const float Age) {
				return Burning(FlameUnit.SootKelvin - 50.0, Glow, 0.9f * (1.0f - Smooth(0.3f, 1.0f, Age)));
			});
			StatelessEmitters::Settle(Guttering, 25, Bounds);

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

		/**
		 * The room a spark's sprite leaves around its streak, centimetres: some pixels' worth from the back of the
		 * hall, where the material draws the streak a pixel wide.
		 */
		constexpr double SparkRoom = 6.0;

		/**
		 * The luminance of a bursting granule's rays at their root, nits: some fifteen times what the Floor View
		 * shows as a bright white, as they read in the maker's film.
		 */
		constexpr float BurstNits = 900.0f;

		/**
		 * The light of a granule at a temperature, candela: its luminance times its disc, which the sparks' material
		 * spreads over the streak it leaves.
		 */
		FLinearColor GranuleLight(const double Kelvin)
		{
			const double Disc = UE_DOUBLE_PI * FMath::Square(GranuleDiameterMetres() / 2.0);
			return BlackBodyColor(Kelvin) * static_cast<float>(SparkMachine.Emissivity * BlackBodyLuminance(Kelvin) * Disc);
		}

		/**
		 * The spark fountain: hundreds of burning granules a second, thrown up a narrow cone at the launch speed for
		 * the fountain's height, slowed by the air and pulled down by gravity, burning at their combustion temperature
		 * to the end of their flight, most of them near its top; each drawn as the streak it leaves in one shutter, on
		 * a sprite that holds the longest. A few burst as they go out into a star of finer sparks.
		 */
		TValueOrError<void, FString> BuildSparkFountain(FGeneratorContext& Context)
		{
			const TValueOrError<UMaterialInterface*, FString> Material = MaterialOf(Context, SparkMaterial);
			const TValueOrError<UMaterialInterface*, FString> Star = MaterialOf(Context, SparkBurstMaterial);
			if (Material.HasError() || Star.HasError())
			{
				return MakeError(Material.HasError() ? Material.GetError() : Star.GetError());
			}

			UNiagaraSystem& System = NewSystem(Context, SparkFountainSystem);
			const FSparkMachineState Full = {.bIsArmed = true, .HeightMetres = SparkMachine.MaximumHeightMetres};
			StatelessEmitters::AddUserFloat(System, SystemParameters::LaunchSpeed, LaunchSpeedFor(Full.HeightMetres));
			StatelessEmitters::AddUserFloat(System, SystemParameters::GranuleRate, GranuleRate(Full));
			const FBox Bounds(FVector(-350.0, -350.0, -250.0), FVector(350.0, 350.0, 650.0));
			const FVector2f GlowSeconds(SparkMachine.GlowSeconds * SparkMachine.ShortestGlowShare, SparkMachine.GlowSeconds);
			const FVector2f SpeedShares(SparkMachine.SlowestLaunchShare, SparkMachine.FastestLaunchShare);

			/**
			 * Both emitters throw granules alike: the streaks, and those among them that burst.
			 */
			const auto Throw = [&GlowSeconds, &SpeedShares](UNiagaraStatelessEmitter& Emitter, const FVector2f SmallestSize, const FVector2f LargestSize, const bool bRolls) {
				Initialize(Emitter, 1.5f, GlowSeconds, SmallestSize, LargestSize, bRolls);
				Launch(Emitter, SystemParameters::LaunchSpeed, 8.0f, SpeedShares, FVector2f(SparkMachine.Drag * 0.9, SparkMachine.Drag * 1.1));
				Push(Emitter, -9.81f);
			};

			// A sprite as long as the longest streak, the fastest granule's as it leaves the nozzle, and the room
			// around it.
			const double LongestStreak = LaunchSpeedFor(SparkMachine.MaximumHeightMetres) * SpeedShares.Y * ShutterSeconds * Centimetres;
			const FVector2f Sprite(SparkRoom, LongestStreak + SparkRoom);

			UNiagaraStatelessEmitter& Granules = StatelessEmitters::AddEmitter(System, TEXT("Granules"), *Material.GetValue(), ENiagaraSpriteAlignment::VelocityAligned, Bound(SystemParameters::GranuleRate), Bound(SystemParameters::ValveSeconds));
			Throw(Granules, Sprite, Sprite, false);
			Paint(Granules, [](const float Age) {
				return GranuleLight(GranuleKelvin(Age));
			});
			StatelessEmitters::Settle(Granules, 31, Bounds);

			UNiagaraStatelessEmitter& Bursts = StatelessEmitters::AddEmitter(System, TEXT("Bursts"), *Star.GetValue(), ENiagaraSpriteAlignment::Unaligned, FNiagaraDistributionRangeFloat(SparkMachine.BurstsPerSecond), Bound(SystemParameters::ValveSeconds));
			Throw(Bursts, FVector2f(10.0f), FVector2f(26.0f), true);
			Paint(Bursts, [](const float Age) {
				// Unseen until the granule goes out, then a flash of a few hundredths of a second.
				return BlackBodyColor(SparkMachine.BurningKelvin) * (BurstNits * Smooth(0.94f, 0.955f, Age) * (1.0f - Smooth(0.97f, 1.0f, Age)));
			});
			StatelessEmitters::Settle(Bursts, 32, Bounds);

			return StatelessEmitters::Finish(System, Bounds);
		}
	}
}

/**
 * The effect devices' Niagara systems: the CO2 jet, the flame unit and the spark fountain. They name the effects'
 * materials, so they need the step that writes them.
 */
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
