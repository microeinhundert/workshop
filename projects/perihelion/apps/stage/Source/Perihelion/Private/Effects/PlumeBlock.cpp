#include "PlumeBlock.h"

#include "Engine/World.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"

#include "Co2Plume.h"
#include "EffectDevices.h"
#include "StageAssets.h"

namespace Perihelion::PlumeBlock
{
	namespace
	{
		/**
		 * What the plumes' block says of itself.
		 */
		DEFINE_LOG_CATEGORY_STATIC(LogPerihelionPlumes, Log, All);

		/**
		 * The puffs of a stream that are in the air, gathered: how much they
		 * hide and where, as the moments of their fog about the nozzle's axis.
		 */
		struct FGathered
		{
			/**
			 * The area they hide, square metres.
			 */
			double Hidden = 0.0;

			/**
			 * That area times its height over the outlet, and times its height squared.
			 */
			double HeightSum = 0.0;
			double HeightSquareSum = 0.0;

			/**
			 * That area times its variance across, along one axis, and up and down within its puffs.
			 */
			double AcrossSum = 0.0;
			double WithinSum = 0.0;
		};

		/**
		 * The variance of a stream's fog across the nozzle's axis at an age, along one axis, square metres:
		 * a puff's own, a ninth of its radius squared for a ball whose density falls as (1 - r²)², and that
		 * of the puffs' places over the cone, whose angle to the axis each draws evenly up to its half.
		 */
		double VarianceAcross(const Co2Plume::FPuffStream& Stream, const Co2Plume::FPuff& Puff)
		{
			const double Offset = Puff.HeightMetres * FMath::Tan(FMath::DegreesToRadians(Stream.ConeDegrees / 2.0));
			return FMath::Square(Puff.RadiusMetres) / 9.0 + FMath::Square(Offset) / 6.0;
		}

		/**
		 * The radius at which the column's fog has fallen to e⁻² of its axis's, two standard deviations, metres.
		 */
		double StemRadiusOf(const Co2Plume::FPuff& Puff)
		{
			return 2.0 * FMath::Sqrt(VarianceAcross(Co2Plume::Stem, Puff));
		}

		/**
		 * Gathers a stream's puffs between two ages, seconds.
		 */
		FGathered Gather(const Co2Plume::FPuffStream& Stream, const double YoungestSeconds, const double OldestSeconds)
		{
			constexpr int32 Steps = 24;
			const double Step = (OldestSeconds - YoungestSeconds) / Steps;
			FGathered Gathered;

			for (int32 Index = 0; Index < Steps; ++Index)
			{
				const Co2Plume::FPuff Puff = Co2Plume::PuffAt(Stream, YoungestSeconds + (Index + 0.5) * Step);
				const double Hidden = Puff.HiddenSquareMetres * Stream.PuffsPerSecond * Step;
				// The puffs leave at speeds spread evenly over a range,
				// which spreads the heights they reach in proportion.
				const double Spread = Puff.HeightMetres * (Stream.SpeedShares.High - Stream.SpeedShares.Low) / Stream.SpeedShares.Middle();
				Gathered.Hidden += Hidden;
				Gathered.HeightSum += Hidden * Puff.HeightMetres;
				Gathered.HeightSquareSum += Hidden * FMath::Square(Puff.HeightMetres);
				Gathered.AcrossSum += Hidden * VarianceAcross(Stream, Puff);
				Gathered.WithinSum += Hidden * (FMath::Square(Puff.RadiusMetres) / 9.0 + FMath::Square(Spread) / 12.0);
			}

			return Gathered;
		}

		/**
		 * Fits the plume's stem to the column's puffs that are in the air: from
		 * the youngest to where the column hands its snow over to the head.
		 */
		void FitStem(FPlume& Plume, const FVector& Outlet, const double YoungestSeconds, const double OldestSeconds)
		{
			const Co2Plume::FPuff Foot = Co2Plume::PuffAt(Co2Plume::Stem, YoungestSeconds);
			const Co2Plume::FPuff Top = Co2Plume::PuffAt(Co2Plume::Stem, FMath::Min(OldestSeconds, Co2Plume::StallingSeconds.Middle()));

			Plume.StemBase = Outlet + FVector(0.0, Foot.HeightMetres, 0.0);
			Plume.StemRadius = StemRadiusOf(Foot);
			Plume.StemLength = Top.HeightMetres - Foot.HeightMetres;
			Plume.StemSpread = (StemRadiusOf(Top) - Plume.StemRadius) / Plume.StemLength;
			// The drag takes the column's speed in proportion to the
			// height it has climbed, down to the speed it sinks at.
			Plume.StallLength = (Foot.RiseSpeed + EffectDevices::Co2Jet.SinkSpeed) / EffectDevices::Co2Jet.Drag;
			// The area that crosses the foot a second is its extinction
			// over the Gaussian there, π R² / 2, times its speed.
			Plume.StemExtinction = Co2Plume::HiddenSquareMetresPerSecond() / (UE_DOUBLE_HALF_PI * FMath::Square(Plume.StemRadius) * Foot.RiseSpeed);
		}

		/**
		 * Fits the plume's cap to the head's puffs that are in the air: the
		 * Gaussian ellipsoid of their moments, which hides as much as they do.
		 */
		void FitCap(FPlume& Plume, const FVector& Outlet, const FGathered& Head)
		{
			const double Height = Head.HeightSum / Head.Hidden;
			const double Across = Head.AcrossSum / Head.Hidden;
			const double Upright = FMath::Max(0.0, Head.HeightSquareSum / Head.Hidden - FMath::Square(Height)) + Head.WithinSum / Head.Hidden;

			Plume.CapCentre = Outlet + FVector(0.0, Height, 0.0);
			Plume.CapRadius = 2.0 * FMath::Sqrt(Across);
			Plume.CapHalfHeight = 2.0 * FMath::Sqrt(Upright);
			Plume.CapExtinction = Head.Hidden / (FMath::Pow(UE_DOUBLE_HALF_PI, 1.5) * FMath::Square(Plume.CapRadius) * Plume.CapHalfHeight);
		}

		/**
		 * The plume's vectors as the header's table lays them out.
		 */
		void Store(const TArrayView<FVector4f> Vectors, const FPlume& Plume)
		{
			Vectors[0] = FVector4f(FVector4(Plume.StemBase, Plume.StemRadius));
			Vectors[1] = FVector4f(FVector4(Plume.StemSpread, Plume.StemLength, Plume.StemExtinction, Plume.StallLength));
			Vectors[2] = FVector4f(FVector4(Plume.CapCentre, Plume.CapRadius));
			Vectors[3] = FVector4f(FVector4(Plume.CapHalfHeight, Plume.CapExtinction, Plume.Albedo, Plume.Anisotropy));
		}
	}

	TOptional<FPlume> JetPlumeAt(const FDeviceShot& Shot, const FVector& Outlet)
	{
		if (!EffectDevices::IsShowing(Shot, EffectDevices::Co2VisibleSeconds(Shot)))
		{
			return {};
		}

		// The puffs in the air left the nozzle while the valve was
		// open: the youngest as it closed, the oldest as it opened.
		const double Youngest = FMath::Max(0.0, Shot.SinceFiredSeconds - Shot.DurationSeconds);
		FPlume Plume = {.Albedo = FogAlbedo, .Anisotropy = FogAnisotropy};

		if (Youngest < Co2Plume::StallingSeconds.Middle() && Shot.SinceFiredSeconds > 0.0)
		{
			FitStem(Plume, Outlet, Youngest, Shot.SinceFiredSeconds);
		}

		const FGathered Head = Gather(Co2Plume::Head, FMath::Max(Youngest, Co2Plume::StallingSeconds.Low), FMath::Max(Co2Plume::StallingSeconds.Low, FMath::Min(Shot.SinceFiredSeconds, Co2Plume::Head.LifeSeconds)));

		if (Head.Hidden > 0.0)
		{
			FitCap(Plume, Outlet, Head);
		}

		return Plume;
	}

	FBlock BlockOf(const FEffectDevicesState& Devices, const TConstArrayView<FVector> JetOutlets)
	{
		check(JetOutlets.Num() == JetCount);
		FBlock Block;

		for (int32 Jet = 0; Jet < JetCount; ++Jet)
		{
			if (const TOptional<FPlume> Plume = JetPlumeAt(Devices.Co2Jets[Jet].Shot, JetOutlets[Jet]))
			{
				Store(MakeArrayView(Block.Vectors).Slice(Block.Count * VectorsPerPlume, VectorsPerPlume), *Plume);
				++Block.Count;
			}
		}

		return Block;
	}

	FString VectorName(const int32 Plume, const int32 Vector)
	{
		return FString::Printf(TEXT("Plume%d_%d"), Plume, Vector);
	}

	UMaterialParameterCollection* FindCollection()
	{
		const FString Path = StageAssets::ObjectPath(StageAssets::MaterialPath(Collection));
		UMaterialParameterCollection* const Written = LoadObject<UMaterialParameterCollection>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet);

		if (!Written)
		{
			UE_LOGFMT(LogPerihelionPlumes, Error, "The beams see no plume: the Generator has not written {Collection} (npm run unreal:generate).", Path);
		}

		return Written;
	}

	void Write(const UWorld& World, const UMaterialParameterCollection& Plumes, const FBlock& Block)
	{
		UMaterialParameterCollectionInstance& Instance = *World.GetParameterCollectionInstance(&Plumes);
		static const FName CountName = Count;
		static const TStaticArray<FName, Capacity * VectorsPerPlume> VectorNames = [] {
			TStaticArray<FName, Capacity * VectorsPerPlume> Names;

			for (int32 Index = 0; Index < Names.Num(); ++Index)
			{
				Names[Index] = FName(VectorName(Index / VectorsPerPlume, Index % VectorsPerPlume));
			}

			return Names;
		}();

		Instance.SetScalarParameterValue(CountName, static_cast<float>(Block.Count));

		for (int32 Index = 0; Index < Block.Count * VectorsPerPlume; ++Index)
		{
			Instance.SetVectorParameterValue(VectorNames[Index], FLinearColor(Block.Vectors[Index]));
		}
	}
}
