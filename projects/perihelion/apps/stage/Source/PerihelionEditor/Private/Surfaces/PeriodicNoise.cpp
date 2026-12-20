#include "Surfaces/PeriodicNoise.h"

namespace Perihelion::PeriodicNoise
{
	float Hash(const FIntPoint Cell, const uint32 Seed)
	{
		const uint32 Mixed = HashCombineFast(HashCombineFast(::GetTypeHash(Cell.X), ::GetTypeHash(Cell.Y)), Seed * 0x9E3779B9u);

		// The low bits of a combined hash repeat with small inputs; a multiplicative finish spreads them before the top 24 bits become the value.
		return static_cast<float>((Mixed * 0x85EBCA6Bu) >> 8) / static_cast<float>(1u << 24);
	}

	float Value(const FVector2D Point, const FIntPoint Period, const uint32 Seed)
	{
		const FVector2D Scaled(Point.X * Period.X, Point.Y * Period.Y);
		const FIntPoint Cell(FMath::FloorToInt(Scaled.X), FMath::FloorToInt(Scaled.Y));
		const FVector2D Within(FMath::SmoothStep(0.0, 1.0, Scaled.X - Cell.X), FMath::SmoothStep(0.0, 1.0, Scaled.Y - Cell.Y));

		const auto Corner = [Period, Seed, Cell](const int32 OffsetX, const int32 OffsetY) {
			const FIntPoint Wrapped(((Cell.X + OffsetX) % Period.X + Period.X) % Period.X, ((Cell.Y + OffsetY) % Period.Y + Period.Y) % Period.Y);

			return Hash(Wrapped, Seed);
		};

		const float Top = FMath::Lerp(Corner(0, 0), Corner(1, 0), static_cast<float>(Within.X));
		const float Bottom = FMath::Lerp(Corner(0, 1), Corner(1, 1), static_cast<float>(Within.X));

		return FMath::Lerp(Top, Bottom, static_cast<float>(Within.Y));
	}

	float Fractal(const FVector2D Point, const FIntPoint Period, const int32 Octaves, const uint32 Seed)
	{
		float Sum = 0.0f;
		float Weight = 1.0f;
		float Weights = 0.0f;

		for (int32 Octave = 0; Octave < Octaves; ++Octave)
		{
			Sum += Value(Point, Period * (1 << Octave), Seed + Octave) * Weight;
			Weights += Weight;
			Weight *= 0.5f;
		}

		return Sum / Weights;
	}
}
