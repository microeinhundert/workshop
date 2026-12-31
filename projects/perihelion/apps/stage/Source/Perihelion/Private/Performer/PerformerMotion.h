#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

#include "Crowd/LayeredPose.h"
#include "PerihelionPerformer.h"
#include "ShowFrame.h"

namespace Perihelion
{
	class FMusic;
}

/**
 * What the performer does at a show time, decided beat by beat from the music and the energy the crowd
 * feels: the hands nudge the jog wheel, ride a fader into each drop and go up through the cheer (the design
 * sheet's beats 12.4 to 22.3 of each act the music has cheered, when the crowd's energy allows), and the
 * head comes up to the crowd as the drop lands. Once the show is over the groove runs down and they stand
 * at the decks. A pure function of the music, the time and the desk, so a held moment holds the same pose.
 */
namespace Perihelion::PerformerMotion
{
	/**
	 * The layers the performer's pose lays, bottom to top.
	 */
	enum class ELayer : uint8
	{
		/**
		 * The body's groove, which always shows.
		 */
		Groove,

		/**
		 * The head raised to the crowd.
		 */
		LookUp,

		/**
		 * The move the hands leave, on the arms alone.
		 */
		FadingHands,

		/**
		 * The move the hands take up or hold, on the arms alone.
		 */
		Hands,
	};

	/**
	 * The layers of `ELayer`.
	 */
	inline constexpr int32 LayerCount = static_cast<int32>(ELayer::Hands) + 1;

	/**
	 * How long the performer takes to change from one move to another, beats.
	 */
	inline constexpr double ChangeBeats = 0.5;

	/**
	 * The beat of an act its cheer starts on, the design sheet's.
	 */
	inline constexpr double CheerStart = 12.4;

	/**
	 * The beat of an act its cheer ends on, the design sheet's.
	 */
	inline constexpr double CheerEnd = 22.3;

	/**
	 * What the performer decides at a moment.
	 */
	struct FDecision
	{
		/**
		 * What the hands do.
		 */
		EPerihelionPerformerMove Hands = EPerihelionPerformerMove::NudgeJog;

		/**
		 * Whether the head is up to the crowd.
		 */
		bool bLooksUp = false;

		/**
		 * Whether two decisions are the same.
		 */
		bool operator==(const FDecision& Other) const = default;
	};

	/**
	 * What the performer decides at a beat of the music, counted from its
	 * start (fractional, since the cheer starts and ends between beats).
	 */
	FDecision Decide(const FMusic& Music, double ShowBeat, const FCrowdState& Desk);

	/**
	 * The performer's layers at a time of the music, each a clip of
	 * `EPerihelionPerformerMove` (by its index), its beat and weight.
	 */
	TStaticArray<FPoseLayer, LayerCount> PoseAt(const FMusic& Music, double ShowSeconds, const FCrowdState& Desk);
}
