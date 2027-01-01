#pragma once

#include "CoreMinimal.h"

#include "Flash.h"

namespace Perihelion
{
	/**
	 * One light of a show whose flashes are softened
	 * (`projects/perihelion/docs/design-sheet/programme.md#decision-15`): it swells to a glow and fades where it was
	 * asked to flash, and swells to its level where it was asked to strike. Every light is a share of the light's own
	 * full.
	 */
	class FSoftenedLight
	{
	public:
		/**
		 * What a step asks of the light.
		 */
		struct FAsked
		{
			/**
			 * What it gives at the full of its flash.
			 */
			double Level = 0.0;

			/**
			 * The share of that it is asked to show in the step.
			 */
			double Share = 1.0;

			/**
			 * Whether it flashes: held to a glow, however long it is lit.
			 * A light that does not is held back only where it strikes.
			 */
			bool bFlashes = false;
		};

		/**
		 * The most light of a softened flash: half the swing the limit on flicker counts
		 * as one (`FFlickerLimit`), so a whole system of them never makes a flash.
		 */
		static constexpr double MostLight = 0.05;

		/**
		 * How fast a softened light swells, shares of its full a second of the world.
		 */
		static constexpr double SwellASecond = 0.2;

		/**
		 * How long a glow stands after its last flash, seconds: longer than two flashes stand apart
		 * (`FlashLimits::LeastSeconds`), so a row of them is one even glow.
		 */
		static constexpr double HoldSeconds = 0.5;

		/**
		 * The time constant a glow fades with after that, seconds.
		 */
		static constexpr double FadeSeconds = 0.25;

		/**
		 * How far a light that does not flash brightens within one step of the desk at most before it counts as
		 * struck: no head of the score passes it outside the accents.
		 */
		static constexpr double Strike = 0.1;

		/**
		 * Plays a step that lasts a time of the world, seconds, and answers the
		 * light shown. The first step shows what it asks, a flash as its full glow.
		 */
		double Play(const FAsked& Asked, double WorldSeconds);

	private:
		/**
		 * Plays a step of a light that flashes.
		 */
		void Glow(const FAsked& Asked, double WorldSeconds);

		/**
		 * Plays a step of a light that does not.
		 */
		void Follow(double Asked, double WorldSeconds);

		/**
		 * The light it shows; none before the first step.
		 */
		TOptional<double> Light;

		/**
		 * The glow it swells to or stands at.
		 */
		double Goal = 0.0;

		/**
		 * The most that was asked for since it stands at that, which it goes to once it has stood for its time.
		 */
		double Next = 0.0;

		/**
		 * How long ago the last flash was that reached the glow,
		 * or the glow sank to a weaker one, seconds of the world.
		 */
		double SinceFlash = 0.0;

		/**
		 * Whether it still swells to where it was struck.
		 */
		bool bIsStruck = false;
	};
}
