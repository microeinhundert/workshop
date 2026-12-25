#include "PerihelionPerformer.h"

#include "PropsLayout.h"
#include "StageSpace.h"

namespace Perihelion::PerformerLayout
{
	namespace
	{
		/**
		 * How far behind the desk's operator edge the performer stands, metres: the design sheet's -3.325 against the
		 * desk's edge at -2.997, the toes clear of the drape that hangs from it.
		 */
		constexpr double StandBack = 0.328;

		/**
		 * The turn, degrees about Unreal's up axis, that faces a body of the cast (which looks along its mesh's +y)
		 * along the stage plan's +z, toward the audience.
		 */
		constexpr double FacingAudienceYaw = 90.0;

		/**
		 * The middle of a player's jog surface, in the player's own frame, metres. `BoothMeshes.cpp` models the decks
		 * with this number and the others here.
		 */
		const FVector JogTop(0.0, 0.127, -0.035);

		/**
		 * The jog surface's radius, metres before the player's own scale.
		 */
		constexpr double JogSurfaceRadius = 0.177;

		/**
		 * The distance from one channel fader to the next across the console, metres.
		 */
		constexpr double ChannelSpacing = 0.085;

		/**
		 * The height of a channel fader's cap's top in the console's frame, metres.
		 */
		constexpr double FaderCapTop = 0.107;

		/**
		 * The middle of the channel faders' tracks in the console's frame, metres along z.
		 */
		constexpr double FaderTrackCentre = -0.206;

		/**
		 * How far off that middle the channels' caps stand at most, each at its own place, metres.
		 */
		constexpr double FaderSpread = 0.051;

		/**
		 * The top of the crossfader's cap in the console's frame, metres.
		 */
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
