#include "FrontOfHouse.h"

#include "StageSpace.h"

namespace Perihelion::FrontOfHouse
{
	namespace
	{
		/**
		 * How far one section of barrier stands from the next, as in front of the pit.
		 */
		constexpr double SectionWidth = 1.18;

		/**
		 * How many sections run across the position.
		 */
		constexpr int32 SectionsAcross = 4;

		/**
		 * How many run along each side.
		 */
		constexpr int32 SectionsAlong = 6;

		/**
		 * How far past the barriers nobody stands: the width of a person leaning on them.
		 */
		constexpr double LeaningRoom = 0.35;

		/**
		 * The half width of the barriers' line.
		 */
		constexpr double LineHalfWidth = SectionWidth * SectionsAcross / 2.0;

		/**
		 * Where that line runs in front.
		 */
		constexpr double LineFront = FrontZ - BarrierMargin;

		/**
		 * Where it runs behind.
		 */
		constexpr double LineBack = LineFront + SectionWidth * SectionsAlong;
	}

	TArray<FTransform> Barriers()
	{
		using StageSpace::PlanTurn;

		TArray<FTransform> Sections;
		const FVector Up = FVector::YAxisVector;

		for (int32 Section = 0; Section < SectionsAcross; ++Section)
		{
			const double X = SectionWidth * (Section + 0.5) - LineHalfWidth;
			// A section holds against whoever leans on its +z side.
			Sections.Add(FTransform(PlanTurn(Up, 180.0), FVector(X, 0.0, LineFront)));

			if (Section != 0)
			{
				Sections.Add(FTransform(FVector(X, 0.0, LineBack)));
			}
		}

		for (int32 Section = 0; Section < SectionsAlong; ++Section)
		{
			const double Z = LineFront + SectionWidth * (Section + 0.5);

			for (const double Side : {-1.0, 1.0})
			{
				Sections.Add(FTransform(PlanTurn(Up, 90.0 * Side), FVector(Side * LineHalfWidth, 0.0, Z)));
			}
		}

		return Sections;
	}

	FBox Footprint()
	{
		return FBox(FVector(-LineHalfWidth - LeaningRoom, 0.0, LineFront - LeaningRoom), FVector(LineHalfWidth + LeaningRoom, 2.2, LineBack + LeaningRoom));
	}

	TArray<FDeskLamp> Lamps()
	{
		/**
		 * A lamp whose neck leaves a desk's back edge at a point beside its middle and leans out over its keys.
		 */
		const auto Over = [](const FVector& Desk, const double Across, const double Back, const double Top) {
			const FVector Foot = Desk + FVector(Across, Top, Back);
			return FDeskLamp{.Foot = Foot, .Head = Foot + FVector(-0.1 * FMath::Sign(Across), 0.3, 0.26), .Beam = FVector(-0.1 * FMath::Sign(Across), -1.0, 0.15).GetSafeNormal()};
		};

		return {Over(SoundDesk, 0.52, -0.34, 1.12), Over(LightDesk, -0.45, -0.3, 1.06), Over(LightDesk, 0.45, -0.3, 1.06)};
	}

	TConstArrayView<FCrewMember> Crew()
	{
		static const FCrewMember Members[] = {
			{.Position = SoundDesk + FVector(-0.15, 0.0, 0.85), .Facing = 2.0},
			{.Position = FVector(1.15, 0.0, FrontZ + 2.1), .Facing = 24.0},
			{.Position = LightDesk + FVector(0.05, 0.0, 0.82), .Facing = -3.0},
			{.Position = VideoTable + FVector(0.1, 0.0, 0.75), .Facing = 6.0},
		};

		return Members;
	}
}
