#pragma once

#include "CoreMinimal.h"

#include "FixturePersonality.h"
#include "Mechanics.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * Where every moving head of the rig really is: each function's motor, lens carriage, flag, wheel and blade moving toward the desk's target at the personality's speeds
	 * (`FFixturePersonality::Speeds`), so that what the stage draws is the head's actual state, never the target. The desk runs it in whole steps of its grid and asks for the state a part of a step
	 * later (`Show`), so the state at a moment does not depend on the frames that led to it. It allocates once, when it is made.
	 */
	class FRigMechanics
	{
	public:
		/** Makes the rig's heads, each at rest on a default-constructed state. */
		FRigMechanics();

		/** Places every head at rest on its target, as a head stands after it has had time to settle, with the heads' clock at a moment, seconds. */
		void Settle(TConstArrayView<FFixtureState> Targets, double Moment);

		/**
		 * Runs every head toward its target for a span of seconds, and the heads' clock with them. Whether any head is still moving, short of its target or strobing afterwards: a strobing head
		 * changes what it shows while it stands still.
		 */
		bool Run(TConstArrayView<FFixtureState> Targets, double Seconds);

		/** Writes over each target where its head is a span of seconds after the last run, without running it: the state the stage draws, each strobing head's strobe clock with it. */
		void Show(TArrayView<FFixtureState> Targets, double Seconds) const;

		/** The heads' clock a span of seconds after the last run, seconds: the rig's devices' clock (`FShowFrame::DeviceSeconds`). */
		double ClockAt(double Seconds) const;

	private:
		/** Every moving part of one head, each in its own unit: degrees, a share of its travel, slots. */
		struct FHead
		{
			Mechanics::FMotion Pan;
			Mechanics::FMotion Tilt;
			Mechanics::FMotion Dimmer;
			Mechanics::FMotion Cyan;
			Mechanics::FMotion Magenta;
			Mechanics::FMotion Yellow;
			Mechanics::FMotion Cto;
			Mechanics::FMotion ColorWheel;

			/** The zoom's carriage, 0 at the narrowest to 1 at the widest, the angle growing by the same factor over equal travel. */
			Mechanics::FMotion Zoom;

			/** The focus carriage, 0 at the nearest to 1 at the furthest sharp distance, even in dioptres. */
			Mechanics::FMotion Focus;

			Mechanics::FMotion Iris;
			Mechanics::FMotion LightFrost;
			Mechanics::FMotion HeavyFrost;
			Mechanics::FMotion GoboWheel;
			Mechanics::FMotion GoboAngle;
			Mechanics::FMotion StaticGobo;
			Mechanics::FMotion AnimationInsertion;
			Mechanics::FMotion AnimationAngle;
			Mechanics::FMotion PrismInsertion;
			Mechanics::FMotion PrismAngle;
			Mechanics::FMotion BladeInsertion[4];
			Mechanics::FMotion BladeAngle[4];
			Mechanics::FMotion FramingRotation;

			/** The prism on the arm: a change of prism draws the arm out of the beam, swaps the prism and swings it back in. */
			EPrism Prism = EPrism::None;
		};

		/** Runs one head toward its target for a span; whether it is still moving or short of its target afterwards. One code path per function, for every head. */
		static bool Step(FHead& Head, const FFixtureState& Target, const FFixturePersonality& Personality, double Seconds);

		/** A head's actual state over its target: the moving functions where the head has them, the instant ones (shutter, strobe, move speed) as the target sets them. */
		static void Write(const FHead& Head, FFixtureState& Target, const FFixturePersonality& Personality);

		/** The rig's heads, in `RigLayout::Fixtures()` order. */
		TArray<FHead> Heads;

		/** The heads' clock, seconds: the time they have run since they were settled, from the moment they were settled at. Each strobe generator runs on it (`FFixtureState::StrobeSeconds`). */
		double Clock = 0.0;
	};
}
