#include "EffectDevices.h"

#include "Algo/AnyOf.h"

namespace Perihelion::EffectDevices
{
	namespace
	{
		/** The luminous efficacy of radiation at 555 nm, lumens a watt. */
		constexpr double LuminousEfficacy = 683.0;

		/** Gravity, metres a second squared. */
		constexpr double Gravity = 9.81;

		/** Stefan–Boltzmann's constant, watts a square metre per kelvin to the fourth. */
		constexpr double StefanBoltzmann = 5.670374419e-8;

		/** How long a built-in show's shot keeps each valve open, seconds. */
		constexpr double BlastSeconds = 2.0;
		constexpr double FlameShotSeconds = 0.55;
		constexpr double SparkShotSeconds = 0.5;

		/** One lobe of the eye's colour matching functions: a Gaussian with a different width on each side of its peak, nanometres. */
		double Lobe(const double Nanometres, const double Peak, const double WidthBelow, const double WidthAbove)
		{
			const double Width = Nanometres < Peak ? WidthBelow : WidthAbove;
			return FMath::Exp(-0.5 * FMath::Square((Nanometres - Peak) / Width));
		}

		/**
		 * The CIE 1931 colour matching functions at a wavelength, as the sums of lobes fitted by Wyman, Sloan and Shirley ("Simple Analytic Approximations to the CIE XYZ Color Matching
		 * Functions", JCGT 2013), within a few per cent of the tables; ȳ is the eye's photopic response V(λ).
		 */
		FVector3d ColorMatching(const double Nanometres)
		{
			const double X = 1.056 * Lobe(Nanometres, 599.8, 37.9, 31.0) + 0.362 * Lobe(Nanometres, 442.0, 16.0, 26.7) - 0.065 * Lobe(Nanometres, 501.1, 20.4, 26.2);
			const double Y = 0.821 * Lobe(Nanometres, 568.8, 46.9, 40.5) + 0.286 * Lobe(Nanometres, 530.9, 16.3, 31.1);
			const double Z = 1.217 * Lobe(Nanometres, 437.0, 11.8, 36.0) + 0.681 * Lobe(Nanometres, 459.0, 26.0, 13.8);

			return FVector3d(X, Y, Z);
		}

		/** A black body's tristimulus values at a temperature, candela per square metre: Planck's spectral radiance weighted by the matching functions over the visible band, in 1 nm steps. */
		FVector3d BlackBodyTristimulus(const double Kelvin)
		{
			constexpr double Planck = 6.62607015e-34;
			constexpr double Light = 2.99792458e8;
			constexpr double Boltzmann = 1.380649e-23;

			FVector3d Sum = FVector3d::ZeroVector;
			for (int32 Nanometres = 360; Nanometres <= 830; ++Nanometres)
			{
				const double Metres = Nanometres * 1e-9;
				const double Radiance = 2.0 * Planck * Light * Light / FMath::Pow(Metres, 5.0) / (FMath::Exp(Planck * Light / (Metres * Boltzmann * Kelvin)) - 1.0);
				Sum += ColorMatching(Nanometres) * (Radiance * 1e-9);
			}

			return Sum * LuminousEfficacy;
		}

		/** Rises smoothly from 0 to 1 as a share goes from 0 to 1. */
		double Ease(const double Share)
		{
			const double X = FMath::Clamp(Share, 0.0, 1.0);
			return X * X * (3.0 - 2.0 * X);
		}

		/** The heat a flame standing at a height releases, watts: Heskestad's flame height, L = 0.235 Q^(2/5) − 1.02 D (metres, Q in kilowatts), solved for Q. */
		double HeatWatts(const double HeightMetres)
		{
			return 1000.0 * FMath::Pow((HeightMetres + 1.02 * FlameUnit.NozzleDiameterMetres) / 0.235, 2.5);
		}

		/** The light the soot's radiation carries, lumens a watt: a black body's luminous exitance over its radiant exitance at the soot's temperature, worked out once. */
		double SootEfficacy()
		{
			static const double Efficacy = UE_DOUBLE_PI * BlackBodyLuminance(FlameUnit.SootKelvin) / (StefanBoltzmann * FMath::Pow(FlameUnit.SootKelvin, 4.0));
			return Efficacy;
		}

		/** How long a flame unit's valve keeps its gas on: the shot, but never less than the valve's shortest flame. */
		double BurnSeconds(const FDeviceShot& Shot)
		{
			return FMath::Max(Shot.DurationSeconds, FlameUnit.MinimumBurnSeconds);
		}

		/** The apex a granule launched straight up reaches against a linear drag: its speed over the drag, less what gravity takes back. */
		double ApexFor(const double Speed)
		{
			const double Drag = SparkMachine.Drag;
			return Speed / Drag - Gravity / (Drag * Drag) * FMath::Loge(1.0 + Drag * Speed / Gravity);
		}

		/** A granule's temperature at a share of its life: it cools fast from the nozzle, then slower. */
		double GranuleKelvin(const double LifeShare)
		{
			return FMath::Lerp(SparkMachine.NozzleKelvin, SparkMachine.FadingKelvin, FMath::Pow(LifeShare, 0.7));
		}

		/** The shot a cue fired: its age since it started and the valve's time, kept once the cue ends; none before it started or where no cue was set. */
		FDeviceShot ShotOf(const FEffectCue& Cue, const double ValveSeconds)
		{
			if (Cue.DurationSeconds <= 0.0 || Cue.Elapsed < 0.0)
			{
				return {};
			}

			return FDeviceShot{.bHasFired = true, .SinceFiredSeconds = Cue.Elapsed, .DurationSeconds = ValveSeconds};
		}

		/** The devices' shots in `ShotsOf`'s order, as `TShot` (`FDeviceShot`, or `const FDeviceShot` to read them). */
		template <typename TShot, typename TDevices> TStaticArray<TShot*, ShotCount> ShotsIn(TDevices& Devices)
		{
			TStaticArray<TShot*, ShotCount> Shots;
			int32 Index = 0;

			for (auto& Jet : Devices.Co2Jets)
			{
				Shots[Index++] = &Jet.Shot;
			}

			for (auto& Unit : Devices.FlameUnits)
			{
				Shots[Index++] = &Unit.Shot;
			}

			for (auto& Machine : Devices.SparkMachines)
			{
				Shots[Index++] = &Machine.Shot;
			}

			return Shots;
		}
	}

	double BlackBodyLuminance(const double Kelvin)
	{
		return BlackBodyTristimulus(Kelvin).Y;
	}

	FLinearColor BlackBodyColor(const double Kelvin)
	{
		const FVector3d Tristimulus = BlackBodyTristimulus(Kelvin);
		const FVector3d Xyz = Tristimulus / Tristimulus.Y;

		// XYZ to linear Rec. 709 (sRGB's primaries, D65); a channel below zero is outside the primaries' gamut and is clipped before the luminance is restored.
		const double R = FMath::Max(0.0, 3.2404542 * Xyz.X - 1.5371385 * Xyz.Y - 0.4985314 * Xyz.Z);
		const double G = FMath::Max(0.0, -0.9692660 * Xyz.X + 1.8760108 * Xyz.Y + 0.0415560 * Xyz.Z);
		const double B = FMath::Max(0.0, 0.0556434 * Xyz.X - 0.2040259 * Xyz.Y + 1.0572252 * Xyz.Z);
		const double Luminance = 0.2126 * R + 0.7152 * G + 0.0722 * B;

		return FLinearColor(static_cast<float>(R / Luminance), static_cast<float>(G / Luminance), static_cast<float>(B / Luminance));
	}

	bool IsValveOpen(const FDeviceShot& Shot, const bool bIsArmed)
	{
		return bIsArmed && Shot.bHasFired && Shot.SinceFiredSeconds >= 0.0 && Shot.SinceFiredSeconds < Shot.DurationSeconds;
	}

	FFlameBurn FlameAt(const FFlameUnitState& Unit)
	{
		const FDeviceShot& Shot = Unit.Shot;
		if (!Unit.bIsArmed || !Shot.bHasFired || Shot.SinceFiredSeconds < 0.0)
		{
			return {};
		}

		const double Burn = BurnSeconds(Shot);
		const double Since = Shot.SinceFiredSeconds;
		const double Rise = Ease(FMath::Min(Since, Burn) / FlameUnit.RiseSeconds);
		const double Level = Since <= Burn ? Rise : Rise * (1.0 - Ease((Since - Burn) / FlameUnit.DieSeconds));
		const double FullHeight = Unit.bIsBigFlame ? FlameUnit.BigFlameHeightMetres : FlameUnit.HeightMetres;

		// The flame burns its full fuel while it stands; rising and dying, its light follows its height.
		return FFlameBurn{.Level = Level, .HeightMetres = Level * FullHeight, .LuminousFlux = Level * FlameUnit.RadiantFraction * HeatWatts(FullHeight) * SootEfficacy()};
	}

	double FuelGramsPerSecond(const double HeightMetres)
	{
		return HeatWatts(HeightMetres) / FlameUnit.FuelJoulesPerGram;
	}

	double FlameEmissivity(const double HeightMetres)
	{
		const double Surface = UE_DOUBLE_PI * FlameUnit.DiameterMetres * HeightMetres;
		return FlameUnit.RadiantFraction * HeatWatts(HeightMetres) / (StefanBoltzmann * FMath::Pow(FlameUnit.SootKelvin, 4.0) * Surface);
	}

	double FlameSpeedFor(const double HeightMetres)
	{
		return HeightMetres * FlameUnit.Drag;
	}

	double LaunchSpeedFor(const double HeightMetres)
	{
		// The apex grows with the speed, so halving the bracket closes on the speed that reaches the height.
		double Slow = 0.0;
		double Fast = 100.0;
		for (int32 Step = 0; Step < 60; ++Step)
		{
			const double Speed = 0.5 * (Slow + Fast);
			(ApexFor(Speed) < HeightMetres ? Slow : Fast) = Speed;
		}

		return 0.5 * (Slow + Fast);
	}

	double GranuleRate(const FSparkMachineState& Machine)
	{
		const double Height = FMath::Clamp(Machine.HeightMetres, SparkMachine.MinimumHeightMetres, SparkMachine.MaximumHeightMetres);
		const double Throw = (Height - SparkMachine.MinimumHeightMetres) / (SparkMachine.MaximumHeightMetres - SparkMachine.MinimumHeightMetres);
		const double Feed = SparkMachine.FeedGramsPerSecond * FMath::Lerp(0.5, 1.0, Throw) * FMath::Clamp(Machine.Density, 0.0, 1.0);

		return Feed / SparkMachine.GranuleGrams;
	}

	double FountainFlux(const FSparkMachineState& Machine)
	{
		// Each granule is a glowing sphere (its flux pi times its luminance times its surface); a full fountain holds every granule of the last lifetime, each at its own share of its life.
		// The mean over a life is worked out once.
		static const double MeanFlux = [] {
			constexpr int32 Steps = 64;
			const double Surface = UE_DOUBLE_PI * FMath::Square(SparkMachine.GranuleDiameterMetres);

			double Sum = 0.0;
			for (int32 Step = 0; Step < Steps; ++Step)
			{
				Sum += UE_DOUBLE_PI * SparkMachine.Emissivity * BlackBodyLuminance(GranuleKelvin((Step + 0.5) / Steps)) * Surface / Steps;
			}

			return Sum;
		}();

		const double MeanLifeSeconds = SparkMachine.GlowSeconds * 0.5 * (1.0 + SparkMachine.ShortestGlowShare);

		return GranuleRate(Machine) * MeanLifeSeconds * MeanFlux;
	}

	double FountainFluxAt(const FSparkMachineState& Machine)
	{
		const FDeviceShot& Shot = Machine.Shot;
		if (!Shot.bHasFired || Shot.SinceFiredSeconds < 0.0)
		{
			return 0.0;
		}

		// The granules in the air are those thrown in the last lifetime while the valve was open: averaged over the granules' spread of lifetimes, as a share of a full fountain's.
		constexpr int32 Lives = 16;
		const double Since = Shot.SinceFiredSeconds;
		double Airborne = 0.0;
		for (int32 Life = 0; Life < Lives; ++Life)
		{
			const double Seconds = SparkMachine.GlowSeconds * FMath::Lerp(SparkMachine.ShortestGlowShare, 1.0, (Life + 0.5) / Lives);
			Airborne += FMath::Max(0.0, FMath::Min(Since, Shot.DurationSeconds) - FMath::Max(0.0, Since - Seconds)) / Lives;
		}

		const double MeanLifeSeconds = SparkMachine.GlowSeconds * 0.5 * (1.0 + SparkMachine.ShortestGlowShare);

		return FountainFlux(Machine) * Airborne / MeanLifeSeconds;
	}

	double Co2VisibleSeconds(const FDeviceShot& Shot)
	{
		return Shot.DurationSeconds + Co2Jet.LingerSeconds * 1.06;
	}

	double FlameVisibleSeconds(const FDeviceShot& Shot)
	{
		return BurnSeconds(Shot) + FMath::Max(FlameUnit.DieSeconds, FlameUnit.ShimmerSeconds * 1.15);
	}

	double SparksVisibleSeconds(const FDeviceShot& Shot)
	{
		return Shot.DurationSeconds + SparkMachine.GlowSeconds;
	}

	bool IsShowing(const FDeviceShot& Shot, const double VisibleSeconds)
	{
		return Shot.bHasFired && Shot.SinceFiredSeconds >= 0.0 && Shot.SinceFiredSeconds < VisibleSeconds;
	}

	bool IsAnyShowing(const FEffectDevicesState& Devices)
	{
		return Algo::AnyOf(Devices.Co2Jets, [](const FCo2JetState& Jet) {
			return IsShowing(Jet.Shot, Co2VisibleSeconds(Jet.Shot));
		}) || Algo::AnyOf(Devices.FlameUnits, [](const FFlameUnitState& Unit) {
			return Unit.bIsArmed && IsShowing(Unit.Shot, FlameVisibleSeconds(Unit.Shot));
		}) || Algo::AnyOf(Devices.SparkMachines, [](const FSparkMachineState& Machine) {
			return IsShowing(Machine.Shot, SparksVisibleSeconds(Machine.Shot));
		});
	}

	TStaticArray<FDeviceShot*, ShotCount> ShotsOf(FEffectDevicesState& Devices)
	{
		return ShotsIn<FDeviceShot>(Devices);
	}

	TStaticArray<const FDeviceShot*, ShotCount> ShotsOf(const FEffectDevicesState& Devices)
	{
		return ShotsIn<const FDeviceShot>(Devices);
	}

	bool IsSameShot(const FDeviceShot& Shot, const FDeviceShot& Other)
	{
		return Shot.bHasFired == Other.bHasFired && Shot.SinceFiredSeconds == Other.SinceFiredSeconds && Shot.DurationSeconds == Other.DurationSeconds;
	}

	double OnSeconds(const FDeviceFirings& Firings, const FDeviceShot& Latest, const double DeviceSeconds)
	{
		return Firings.EarlierOnSeconds + (Latest.bHasFired ? FMath::Clamp(DeviceSeconds - Firings.LatestFiredAt, 0.0, Latest.DurationSeconds) : 0.0);
	}

	FEffectDevicesState Program(const FEffectsState& Cues, const uint8 BlastJets)
	{
		FEffectDevicesState Devices;

		for (int32 Jet = 0; Jet < JetCount; ++Jet)
		{
			const bool bIsInBlast = (BlastJets & (1u << Jet)) != 0u;
			Devices.Co2Jets[Jet] = FCo2JetState{.bIsArmed = bIsInBlast && Cues.Jets.bIsRunning, .Shot = bIsInBlast ? ShotOf(Cues.Jets, BlastSeconds) : FDeviceShot()};
		}

		for (int32 Unit = 0; Unit < FlameUnitCount; ++Unit)
		{
			Devices.FlameUnits[Unit] = FFlameUnitState{.bIsArmed = Cues.Flames.bIsRunning, .Shot = ShotOf(Cues.Flames, FlameShotSeconds)};
		}

		for (int32 Machine = 0; Machine < SparkMachineCount; ++Machine)
		{
			Devices.SparkMachines[Machine] = FSparkMachineState{.bIsArmed = Cues.Sparks.bIsRunning, .Shot = ShotOf(Cues.Sparks, SparkShotSeconds), .HeightMetres = SparkMachine.MaximumHeightMetres};
		}

		return Devices;
	}

	FString SystemPath(const FStringView Name)
	{
		return FString::Printf(TEXT("/Game/Generated/Effects/%.*s"), Name.Len(), Name.GetData());
	}
}
