#include "Motes.h"

#include "Algo/Sort.h"

#include "Light/CustomData.h"

namespace Perihelion::Motes
{
	namespace
	{
		using namespace StageMoteLayout;

		/**
		 * The radius of the ball about the block, metres.
		 */
		const double BlockRadius = 0.5 * UE_DOUBLE_SQRT_3 * MoteBlock;

		/**
		 * The lens's own width a beam is taken to have at least, metres, so
		 * that a mote before a lens is no brighter than the glass lights it.
		 */
		constexpr double LeastWidth = 0.1;
	}

	double NumberPerCubicMetre(const double Diameter)
	{
		const double All = MoteCount / FMath::Cube(static_cast<double>(MoteBlock));
		return All * FMath::Min(FMath::Pow(Diameter / MoteLeast, -static_cast<double>(MoteFall)), 1.0);
	}

	FVector MiddleBefore(const FVector& Camera, const FVector& Looking)
	{
		return Camera + MoteAhead * MoteBlock * Looking;
	}

	bool Crosses(const RigLights::FHeadBeam& Beam, const FVector& Middle)
	{
		const double Along = FMath::Clamp((Middle - Beam.Apex) | Beam.Axis, Beam.Start, Beam.End);
		return FVector::Dist(Beam.Apex + Along * Beam.Axis, Middle) < BlockRadius + (Along + BlockRadius) * Beam.TanHalfAngle;
	}

	bool Crosses(const LaserBeams::FBeamLine& Line, const FVector& Middle)
	{
		// A single beam's edges are one, and a triangle of no width has no closest point.
		const bool bIsSheet = ((Line.FromEnd - Line.Start) ^ (Line.ToEnd - Line.Start)).SizeSquared() > UE_KINDA_SMALL_NUMBER;
		const FVector Closest = bIsSheet ? FMath::ClosestPointOnTriangleToPoint(Middle, Line.Start, Line.FromEnd, Line.ToEnd) : FMath::ClosestPointOnSegment(Middle, Line.Start, Line.FromEnd);
		return FVector::Dist(Closest, Middle) < BlockRadius;
	}

	FMoteLights::FMoteLights(const FVector& Middle) : Centre(Middle)
	{
	}

	const FVector& FMoteLights::Middle() const
	{
		return Centre;
	}

	void FMoteLights::Take(const RigLights::FHeadBeam& Beam, const TConstArrayView<float> Data)
	{
		if (Beam.TanHalfAngle > 0.0 && Crosses(Beam, Centre))
		{
			const double Along = FMath::Clamp((Centre - Beam.Apex) | Beam.Axis, Beam.Start, Beam.End);
			Take(FLinearColor(CustomData::Read(Data, RigLights::BeamIntensityData)).GetLuminance() / FMath::Max(Along * Along, 1.0), Data, false);
		}
	}

	void FMoteLights::Take(const LaserBeams::FBeamLine& Line, const TConstArrayView<float> Data)
	{
		if (Crosses(Line, Centre))
		{
			const double Along = FMath::Max(FVector::Dist(Line.Start, Centre), 1.0);
			const double Width = FMath::Max(Along * FVector::Dist((Line.FromEnd - Line.Start).GetSafeNormal(), (Line.ToEnd - Line.Start).GetSafeNormal()), LeastWidth);
			Take(Line.Flux.GetLuminance() / (Width * LeastWidth), Data, true);
		}
	}

	void FMoteLights::Take(const double Strength, const TConstArrayView<float> Data, const bool bIsLaser)
	{
		if (Strength <= 0.0)
		{
			return;
		}

		FTaken& Light = Taken.AddDefaulted_GetRef();
		Light.Strength = Strength;
		FMemory::Memcpy(Light.Row.GetData(), Data.GetData(), FMath::Min(Data.Num(), RowFloats) * sizeof(float));

		if (bIsLaser)
		{
			// What the shader tells the two apart by: no head has a number below 0.
			static_assert(RigLights::BeamDataFloats == RowFloats && LaserBeams::InstanceDataFloats <= RigLights::BeamHeadData, "A row holds a beam, and a laser's numbers end before the head's.");
			Light.Row[RigLights::BeamHeadData] = -1.0f;
		}
	}

	int32 FMoteLights::Num() const
	{
		return FMath::Min(Taken.Num(), MoteLights);
	}

	TArray<FVector4f> FMoteLights::Texels() const
	{
		TArray<const FTaken*> Strongest;
		Strongest.Reserve(Taken.Num());

		for (const FTaken& Light : Taken)
		{
			Strongest.Add(&Light);
		}

		// A stable order, so two lights as strong as each other never change places from frame to frame.
		Algo::StableSort(Strongest, [](const FTaken* const First, const FTaken* const Second) {
			return First->Strength > Second->Strength;
		});

		TArray<FVector4f> Rows;
		Rows.Init(FVector4f(ForceInitToZero), MoteLights * MoteLightTexels);

		for (int32 Row = 0; Row < Num(); ++Row)
		{
			FMemory::Memcpy(&Rows[Row * MoteLightTexels], Strongest[Row]->Row.GetData(), RowFloats * sizeof(float));
		}

		return Rows;
	}
}
