#pragma once

#include "PerihelionScreenEffect.h"
#include "ScreenContent.h"
#include "Stage/HeldCount.h"
#include "Stage/HeldNumber.h"

namespace Perihelion
{
	/**
	 * One effect of a layer the programmer has on the screens, over its kind's own defaults.
	 */
	class FHeldScreenEffect
	{
	public:
		/**
		 * Reads what a command asks for.
		 */
		explicit FHeldScreenEffect(const FPerihelionScreenEffect& Asked);

		/**
		 * Carries on, at a beat of the show, from where the cycle of the effect it takes
		 * the place of is; where that is of another kind it runs on the show's clock.
		 */
		void CarryOnFrom(const FHeldScreenEffect& Before, double Beat);

		/**
		 * Whether it changes with the show's beat.
		 */
		bool IsRunning() const;

		/**
		 * The effect at a moment of its phasers.
		 */
		FScreenEffect At(const FPhaserClock& Clock) const;

	private:
		/**
		 * The effect with what runs through no phaser.
		 */
		FScreenEffect Plain;

		/**
		 * How much of it shows.
		 */
		FHeldNumber Wet;

		/**
		 * How strong it is.
		 */
		FHeldNumber Amount;

		/**
		 * In which direction it works.
		 */
		FHeldNumber Angle;

		/**
		 * How large its forms are.
		 */
		FHeldNumber Size;

		/**
		 * How many times or in how many steps.
		 */
		FHeldCount Count;

		/**
		 * How far its cycle runs ahead of the show's clock, cycles.
		 */
		double Ahead = 0.0;
	};
}
