#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * How the score programs one head before its channels are set: a focus direction, a level, a colour and a beam that
 * covers a spot of a given radius at a given throw. The looks of the acts and the answer cues each give one, and a head
 * crosses between them.
 */
namespace Perihelion::Score
{
	/**
	 * One head's programmed beam.
	 */
	struct FBeamLook
	{
		/**
		 * Where the beam points, a direction of the stage plan of any length above 0.
		 */
		FVector Focus = FVector::UpVector;

		/**
		 * The level, 0 to 1 of the head's full output.
		 */
		double Level = 0.0;

		/**
		 * How much of an answer cue's light the act gives the head, 0 to 1: all of it, but none to the heads the finale
		 * leaves dark.
		 */
		double CueShare = 1.0;

		/**
		 * The colour, linear.
		 */
		FLinearColor Color = FLinearColor::Black;

		/**
		 * The radius of the spot the beam covers at its throw, metres.
		 */
		double Spread = 1.0;

		/**
		 * The distance the spot is measured at, metres.
		 */
		double Throw = 40.0;

		/**
		 * The pan the head's aim is taken nearest to, degrees, -90 to 90 (`FixtureAim::PanTiltFor`): a cue whose aims
		 * cross behind the heads names the side they cross on, so none turns round.
		 */
		double PanHome = 0.0;
	};

	/**
	 * What an answer cue asks of one head.
	 */
	struct FCueShape
	{
		/**
		 * The level the head comes to, 0 to 1 of its full output.
		 */
		double Level = 0.0;

		/**
		 * The radius of the spot it opens or closes to at its look's throw, metres, where the cue changes it.
		 */
		TOptional<double> Spread;

		/**
		 * Where it points, a direction of the stage plan, where the cue aims it.
		 */
		TOptional<FVector> Focus;
	};

	/**
	 * The radius of a head's front lens, metres: the beam starts this wide.
	 */
	inline constexpr double LensRadius = 0.133;

	/**
	 * Where a head hangs now, in the stage plan, metres: its carrier's height and tilt applied to its mounting
	 * position.
	 */
	FVector PlanPositionOf(const FRigFixture& Fixture, const FTrussState* Carrier);

	/**
	 * A gap column head's direction in the column's fan over the audience: the lowest head into the front of it, each
	 * one above higher, the top one well over it, all a touch in toward the hall's centre and leaning to the other side
	 * than their neighbours. A hundred heads aimed into the watcher's eyes melt into one bright wall; fanned out, only
	 * a few cross any one eye and the others stand as beams.
	 */
	FVector FanOverAudience(const FRigFixture& Fixture);

	/**
	 * An act's look for one head: its focus, level, colour and beam as the act programs its group, with the flown banks
	 * fanning out as they travel down. The act is the clock's, the one it leaves or the one it enters (`FActChange`).
	 */
	FBeamLook ActLook(const FShowState& State, int32 Act, const FRigFixture& Fixture, double CarrierTravel);

	/**
	 * Whether a cue takes a group: its heads go dark, move onto their marks in black and open with the cue, while the
	 * others hold the look below it.
	 */
	bool IsTaken(ECueFocus Focus, EFixtureGroup Group);

	/**
	 * What a cue asks of one head at a beat of the cue, over the level its look has. The movement runs on past the
	 * cue's eight beats, so a head that eases back out of it starts at the speed it had.
	 */
	FCueShape CueShapeOf(ECueFocus Focus, double CueBeat, const FRigFixture& Fixture, const FVector& PlanPosition, double LookLevel);

	/**
	 * How far a head's circuit is open, 0 to 1. The heads of a row take turns on four interleaved circuits, two
	 * neighbours of which are open: every sixteen beats one hands its light to the next over eight, so a row's picture
	 * changes while the light it gives does not.
	 */
	double CircuitShare(double Beat, const FRigFixture& Fixture);
}
