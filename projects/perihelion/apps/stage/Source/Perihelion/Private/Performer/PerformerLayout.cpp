#include "PerihelionPerformer.h"

#include "PropsLayout.h"
#include "StageSpace.h"

namespace Perihelion::PerformerLayout
{
	namespace
	{
		/**
		 * How far behind the desk's operator edge the performer stands, metres: the design sheet's -3.215 against the
		 * desk's edge at -2.997.
		 */
		constexpr double StandBack = 0.218;

		/**
		 * The turn, degrees about Unreal's up axis, that faces a body of the cast (which looks along its mesh's +y)
		 * along the stage plan's +z, toward the audience.
		 */
		constexpr double FacingAudienceYaw = 90.0;

		/**
		 * Where the controls sit on the booth's meshes, in a player's and the console's own frames, metres: the jog
		 * surface's top and radius, a channel fader's cap (its height and its place along the track), the crossfader's
		 * cap. The props step models the decks with these numbers (`BoothMeshes.cpp`); they belong in `PropsLayout`
		 * beside the decks' places.
		 */
		const FVector JogTop(0.0, 0.127, -0.035);
		constexpr double JogSurfaceRadius = 0.177;
		constexpr double ChannelSpacing = 0.085;
		constexpr double FaderCapTop = 0.107;
		constexpr double FaderTrackCentre = -0.206;
		constexpr double FaderSpread = 0.051;
		const FVector CrossfaderTop(0.024, 0.104, -0.34);
	}

	FVector Stand()
	{
		return FVector(PropsLayout::Console().X, PropsLayout::BoothBox().Max.Y, PropsLayout::Desk().Min.Z - StandBack);
	}

	FTransform Root()
	{
		return FTransform(FRotator(0.0, FacingAudienceYaw, 0.0), StageSpace::Position(Stand()));
	}

	FVector JogWheel(const int32 Player)
	{
		return PropsLayout::BoothPlayers()[Player].TransformPosition(JogTop);
	}

	double JogRadius(const int32 Player)
	{
		return JogSurfaceRadius * PropsLayout::BoothPlayers()[Player].GetScale3D().X;
	}

	FVector ChannelFader(const int32 Channel)
	{
		return PropsLayout::Console() + FVector(ChannelSpacing * Channel, FaderCapTop, FaderTrackCentre + FaderSpread * FMath::Cos(static_cast<double>(Channel)));
	}

	FVector Crossfader()
	{
		return PropsLayout::Console() + CrossfaderTop;
	}
}
