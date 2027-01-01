#pragma once

#include "CoreMinimal.h"

#include "FixturePersonality.h"
#include "Mechanics.h"
#include "ShowFrame.h"
#include "SmoothedMotion.h"

namespace Perihelion
{
	/**
	 * Where every moving head of the rig really is: each function's motor, lens carriage, flag, wheel and blade moving
	 * toward the desk's target at the personality's speeds (`FFixturePersonality::Speeds`), so that what the stage
	 * draws is the head's actual state, never the target. The desk runs it in whole steps of its frames, a target each,
	 * as a fixture takes a desk's DMX frames, and asks for the state a part of a step later, so the state at a moment
	 * does not depend on the stage's frames that led to it. It allocates once, when it is made.
	 */
	class FRigMechanics
	{
	public:
		/**
		 * The span of one step, seconds.
		 */
		static constexpr double StepSeconds = Mechanics::FSmoothedMotion::StepSeconds;

		/**
		 * Makes the rig's heads, each at rest on a default-constructed state.
		 */
		FRigMechanics();

		/**
		 * Places every head at rest on its target, as a head stands after it
		 * has had time to settle, with the heads' clock at a reading.
		 */
		void Settle(TConstArrayView<FFixtureState> Targets, FDeviceSeconds Moment);

		/**
		 * Runs every head one step toward its target, and the heads' clock with them. Whether any head is still moving,
		 * short of its target or strobing afterwards: a strobing head changes what it shows while it stands still.
		 */
		bool Run(TConstArrayView<FFixtureState> Targets);

		/**
		 * Runs every head one step toward its target in each of some frames. No head hangs
		 * on another, so they run side by side, and end as `Run` after `Run` leaves them.
		 */
		void RunThrough(TConstArrayView<FShowFrame> Frames);

		/**
		 * Writes over each target where its head is a part of a step, 0 to `StepSeconds`, after the last one, without
		 * running it: the state the stage draws, each strobing head's strobe clock with it.
		 */
		void Show(TArrayView<FFixtureState> Targets, double Seconds) const;

		/**
		 * The heads' clock a span of seconds after the last run: the
		 * rig's devices' clock (`FShowFrame::DeviceSeconds`).
		 */
		FDeviceSeconds ClockAt(double Seconds) const;

	private:
		struct FMotorTargets;

		/**
		 * The motors that carry mass and sweep slowly in a look, where a step of
		 * the acceleration or a ripple of the speed shows: each move is smoothed.
		 */
		struct FMotors
		{
			/**
			 * The yoke about the base's axis, degrees.
			 */
			Mechanics::FSmoothedMotion Pan;

			/**
			 * The head in the yoke, degrees from the base's axis.
			 */
			Mechanics::FSmoothedMotion Tilt;

			/**
			 * The zoom's carriage, 0 at the narrowest to 1 at the widest,
			 * the angle growing by the same factor over equal travel.
			 */
			Mechanics::FSmoothedMotion Zoom;

			/**
			 * The focus carriage, 0 at the nearest to 1 at the furthest sharp distance, even in dioptres.
			 */
			Mechanics::FSmoothedMotion Focus;
		};

		/**
		 * The light parts of one head, each in its own unit: a share of its travel, slots, degrees.
		 */
		struct FParts
		{
			/**
			 * The dimmer, 0 to 1 of full output.
			 */
			Mechanics::FMotion Dimmer;

			/**
			 * The cyan flag, 0 (out) to 1 (fully in).
			 */
			Mechanics::FMotion Cyan;

			/**
			 * The magenta flag, 0 (out) to 1 (fully in).
			 */
			Mechanics::FMotion Magenta;

			/**
			 * The yellow flag, 0 (out) to 1 (fully in).
			 */
			Mechanics::FMotion Yellow;

			/**
			 * The colour correction, 0 (the source's white) to 1 (its warmest).
			 */
			Mechanics::FMotion Cto;

			/**
			 * The colour wheel, slots from its open one.
			 */
			Mechanics::FMotion ColorWheel;

			/**
			 * The iris, 0 (closed to its smallest) to 1 (open).
			 */
			Mechanics::FMotion Iris;

			/**
			 * The light frost, 0 (out) to 1 (fully in).
			 */
			Mechanics::FMotion LightFrost;

			/**
			 * The heavy frost, 0 (out) to 1 (fully in).
			 */
			Mechanics::FMotion HeavyFrost;

			/**
			 * The rotating gobos' wheel, slots from its open one.
			 */
			Mechanics::FMotion GoboWheel;

			/**
			 * The rotating gobo in its slot, degrees within half a turn of 0.
			 */
			Mechanics::FMotion GoboAngle;

			/**
			 * The static gobos' wheel, which may spin, slots within half a turn of its open one.
			 */
			Mechanics::FMotion StaticGobo;

			/**
			 * The animation wheel's arm, 0 (out) to 1 (fully in).
			 */
			Mechanics::FMotion AnimationInsertion;

			/**
			 * The animation wheel, degrees from 0 to 360: it has no index, so it stands wherever it has turned to.
			 */
			Mechanics::FMotion AnimationAngle;

			/**
			 * The prism's arm, 0 (out) to 1 (in).
			 */
			Mechanics::FMotion PrismInsertion;

			/**
			 * The prism on its arm, degrees within half a turn of 0.
			 */
			Mechanics::FMotion PrismAngle;

			/**
			 * The framing blades' travel into the beam, 0 (out) to 1 (past the centre), clockwise from the top.
			 */
			Mechanics::FMotion BladeInsertion[4];

			/**
			 * The framing blades' angles against their own edges of the gate, degrees, in the same order.
			 */
			Mechanics::FMotion BladeAngle[4];

			/**
			 * The whole framing module, degrees.
			 */
			Mechanics::FMotion FramingRotation;

			/**
			 * The prism on the arm: a change of prism draws the arm
			 * out of the beam, swaps the prism and swings it back in.
			 */
			EPrism Prism = EPrism::None;
		};

		/**
		 * One head.
		 */
		struct FHead
		{
			/**
			 * Its smoothed motors.
			 */
			FMotors Motors;

			/**
			 * Its light parts.
			 */
			FParts Parts;
		};

		/**
		 * What a head's motors head for: a state's pan and tilt within the head's travel, and
		 * the carriages' shares of theirs, at the state's move speed. The state alone sets them,
		 * never where the head is, so heads that reach a cue by different ways end it alike.
		 */
		static FMotorTargets MotorTargetsOf(const FFixtureState& Target, const FFixturePersonality& Personality);

		/**
		 * Runs one head a step toward its target; whether it is still moving, short of it or strobing afterwards.
		 */
		static bool RunHead(FHead& Head, const FFixtureState& Target);

		/**
		 * Runs one head's light parts toward its target for a span; whether one is still moving or short of its target
		 * afterwards. One code path per function, for every head.
		 */
		static bool RunParts(FParts& Head, const FFixtureState& Target, const FFixturePersonality& Personality, double Seconds);

		/**
		 * Writes a head's motors a part of a step after their last over its target:
		 * the beam's aim, its angle and its focus where the mechanics have them.
		 */
		static void Write(const FMotors& Motors, FFixtureState& Target, const FFixturePersonality& Personality, double Seconds);

		/**
		 * Writes a head's light parts over its target: where the head has them, the
		 * instant functions (shutter, strobe, move speed) as the target sets them.
		 */
		static void Write(const FParts& Head, FFixtureState& Target, const FFixturePersonality& Personality);

		/**
		 * The rig's heads, in `RigLayout::Fixtures()` order.
		 */
		TArray<FHead> Heads;

		/**
		 * The heads' clock: the time they have run since they were settled,
		 * from the moment they were settled at. The rig's strobes flash on it.
		 */
		FDeviceSeconds Clock;
	};
}
