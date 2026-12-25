#include "ConfettiFall.h"

#include "Confetti/HlslNames.h"
#include "ConfettiCannons.h"

/**
 * The shaders' text of the fall.
 */
namespace Perihelion::ConfettiText
{
	using namespace HlslNames;

// The numbers of the text are HLSL's floats, which C++ reads as doubles.
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wimplicit-float-conversion"
#pragma clang diagnostic ignored "-Wshorten-64-to-32"
#include "StageConfettiFall.ush"
#pragma clang diagnostic pop
}

namespace Perihelion::ConfettiFall
{
	namespace
	{
		// NOLINTNEXTLINE(readability-identifier-naming): the name is HLSL's own, which the shaders' text calls it by.
		using HlslNames::float3;

		/**
		 * The mean mass of a piece, kilograms: three parts of 55 by 17 mm of 17 g/m² tissue to one of 35 g/m² film.
		 */
		constexpr double PieceMass = 0.00002;

		/**
		 * The mass of the air a barrel's tank blows with its pieces, kilograms.
		 */
		constexpr double BlastMass = 0.1;

		/**
		 * A vector as the shaders' text has it.
		 */
		float3 AsText(const FVector& Vector)
		{
			return {Vector.X, Vector.Y, Vector.Z};
		}

		/**
		 * One of the text's as the engine has it.
		 */
		FVector FromText(const float3& Vector)
		{
			return FVector(Vector.x, Vector.y, Vector.z);
		}

		/**
		 * How a piece that lies so is bent.
		 */
		ConfettiText::FStageConfettiBend BendOf(const int32 Index, const FPose& Pose)
		{
			return ConfettiText::StageConfettiBendOf(Index, static_cast<float>(Pose.Rests), Pose.Face.Y < 0.0 ? -1.0f : 1.0f);
		}

		/**
		 * A vector along a piece's length, across it and out of its face, on the plan.
		 */
		FVector OnPlan(const FPose& Pose, const float3& Own)
		{
			return Own.x * Pose.Lengthwise + Own.y * (Pose.Face ^ Pose.Lengthwise) + Own.z * Pose.Face;
		}
	}

	double StepSeconds()
	{
		return ConfettiText::StageConfettiStep;
	}

	double LoadOf(const int32 Pieces)
	{
		return BlastMass + PieceMass * Pieces / ConfettiLayout::ConfettiBarrels;
	}

	double WayAt(const double Seconds, const double Load)
	{
		return ConfettiText::StageConfettiWay(static_cast<float>(Seconds), static_cast<float>(Load));
	}

	FVector AirAt(const FVector& Point, const double Seconds)
	{
		return FromText(ConfettiText::StageConfettiAir(AsText(Point), static_cast<float>(Seconds)));
	}

	FPiece Loaded(const int32 Index)
	{
		return {.Place = ConfettiCannons::Barrels()[Index % ConfettiLayout::ConfettiBarrels].Muzzle};
	}

	FPiece Stepped(const int32 Index, const FPiece& Piece, const int32 Step, const double Load, const TFunctionRef<double(double X, double Z)>& Ground)
	{
		if (Piece.Landed > 0)
		{
			return Piece;
		}

		const ConfettiCannons::FBarrel& Barrel = ConfettiCannons::Barrels()[Index % ConfettiLayout::ConfettiBarrels];
		const float Moments = ConfettiText::StageConfettiStep;
		const FVector Next = FromText(ConfettiText::StageConfettiCarried(Index, AsText(Piece.Place), AsText(Barrel.Muzzle), AsText(Barrel.Aim), static_cast<float>(Load), Moments * static_cast<float>(Step), Moments));
		const ConfettiText::FStageConfettiPiece Landed = ConfettiText::StageConfettiLanded(AsText(Piece.Place), AsText(Next), static_cast<float>(Ground(Piece.Place.X, Piece.Place.Z)), static_cast<float>(Ground(Next.X, Next.Z)), Step + 1);

		return {.Place = FromText(Landed.Place), .Landed = Landed.Landed};
	}

	FVector BesidePerson(const FVector& Before, const FVector& Next, const FVector& Foot, const double Height)
	{
		return FromText(ConfettiText::StageConfettiRound(AsText(Before), AsText(Next), AsText(Foot), static_cast<float>(Height)));
	}

	FPose PoseOf(const int32 Index, const FPiece& Piece, const double Load, const double Seconds)
	{
		const ConfettiText::FStageConfettiPose Pose = ConfettiText::StageConfettiPoseOf(Index, AsText(Piece.Place), Piece.Landed, static_cast<float>(Load), static_cast<float>(Seconds));
		return {.Place = FromText(Pose.Place), .Lengthwise = FromText(Pose.Lengthwise), .Face = FromText(Pose.Face), .Rests = Pose.Rests};
	}

	FVector PointOf(const int32 Index, const FPose& Pose, const double Along, const double Across)
	{
		return Pose.Place + OnPlan(Pose, ConfettiText::StageConfettiBent(BendOf(Index, Pose), static_cast<float>(Along), static_cast<float>(Across)));
	}

	FVector FaceOf(const int32 Index, const FPose& Pose, const double Along, const double Across)
	{
		return OnPlan(Pose, ConfettiText::StageConfettiBentFace(BendOf(Index, Pose), static_cast<float>(Along), static_cast<float>(Across)));
	}
}
