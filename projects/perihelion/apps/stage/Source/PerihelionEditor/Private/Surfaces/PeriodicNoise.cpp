#include "Surfaces/PeriodicNoise.h"

namespace Perihelion::PeriodicNoise
{
	float Hash(const FIntPoint Cell, const uint32 Seed)
	{
		const uint32 Mixed = HashCombineFast(HashCombineFast(::GetTypeHash(Cell.X), ::GetTypeHash(Cell.Y)), Seed * 0x9E3779B9u);

		// The low bits of a combined hash repeat with small inputs; a multiplicative finish spreads them before the top
		// 24 bits become the value.
		return static_cast<float>((Mixed * 0x85EBCA6Bu) >> 8) / static_cast<float>(1u << 24);
	}

	float Value(const FVector2D Point, const FIntPoint Period, const uint32 Seed)
	{
		const FVector2D Scaled(Point.X * Period.X, Point.Y * Period.Y);
		const FIntPoint Cell(FMath::FloorToInt32(Scaled.X), FMath::FloorToInt32(Scaled.Y));
		const FVector2D Within(FMath::SmoothStep(0.0, 1.0, Scaled.X - Cell.X), FMath::SmoothStep(0.0, 1.0, Scaled.Y - Cell.Y));

		/**
		 * The value at a corner of the point's cell, wrapped into the period.
		 */
		const auto Corner = [Period, Seed, Cell](const int32 OffsetX, const int32 OffsetY) {
			const FIntPoint Wrapped(((Cell.X + OffsetX) % Period.X + Period.X) % Period.X, ((Cell.Y + OffsetY) % Period.Y + Period.Y) % Period.Y);

			return Hash(Wrapped, Seed);
		};

		const float Top = FMath::Lerp(Corner(0, 0), Corner(1, 0), static_cast<float>(Within.X));
		const float Bottom = FMath::Lerp(Corner(0, 1), Corner(1, 1), static_cast<float>(Within.X));

		return FMath::Lerp(Top, Bottom, static_cast<float>(Within.Y));
	}

	namespace
	{
		/**
		 * One octave of the billows: a dome over the nearest of the points scattered one to a cell, 1 at the point and
		 * falling with the square of the distance to it.
		 */
		float Domes(const FVector2D Point, const FIntPoint Period, const uint32 Seed)
		{
			const FVector2D Scaled(Point.X * Period.X, Point.Y * Period.Y);
			const FIntPoint Cell(FMath::FloorToInt32(Scaled.X), FMath::FloorToInt32(Scaled.Y));
			double Nearest = 2.0;

			for (int32 OffsetY = -1; OffsetY <= 1; ++OffsetY)
			{
				for (int32 OffsetX = -1; OffsetX <= 1; ++OffsetX)
				{
					const FIntPoint Neighbour(Cell.X + OffsetX, Cell.Y + OffsetY);
					const FIntPoint Wrapped((Neighbour.X % Period.X + Period.X) % Period.X, (Neighbour.Y % Period.Y + Period.Y) % Period.Y);
					const FVector2D Scattered = FVector2D(Neighbour) + FVector2D(Hash(Wrapped, Seed), Hash(Wrapped, Seed + 0x5BD1u));
					Nearest = FMath::Min(Nearest, FVector2D::DistSquared(Scaled, Scattered));
				}
			}

			return static_cast<float>(FMath::Max(0.0, 1.0 - Nearest));
		}

		/**
		 * Octaves of a noise, each with twice the cells and half the weight of the last, normalised to 0 to 1.
		 */
		float SumOctaves(float (*Noise)(FVector2D, FIntPoint, uint32), const FVector2D Point, const FIntPoint Period, const int32 Octaves, const uint32 Seed)
		{
			FIntPoint Cells = Period;
			float Sum = 0.0f;
			float Weight = 1.0f;
			float Weights = 0.0f;

			for (int32 Octave = 0; Octave < Octaves; ++Octave)
			{
				Sum += Noise(Point, Cells, Seed + Octave) * Weight;
				Cells *= 2;
				Weights += Weight;
				Weight *= 0.5f;
			}

			return Sum / Weights;
		}
	}

	float Fractal(const FVector2D Point, const FIntPoint Period, const int32 Octaves, const uint32 Seed)
	{
		return SumOctaves(&Value, Point, Period, Octaves, Seed);
	}

	float Billows(const FVector2D Point, const FIntPoint Period, const int32 Octaves, const uint32 Seed)
	{
		return SumOctaves(&Domes, Point, Period, Octaves, Seed);
	}
}
