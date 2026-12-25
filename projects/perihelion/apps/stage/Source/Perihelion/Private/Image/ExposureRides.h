#pragma once

#include "CoreMinimal.h"

#include "Mechanics.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * How the Views' exposures move through a show, in stops open of their line-ups (`ViewExposure`), every View's at
	 * once whichever is watched, so a View cut to is exposed for the show from its first frame, as a vision engineer
	 * shades the cameras that are not on air.
	 *
	 * A camera's is ridden by hand to the acts: it opens once a dark act has begun and is closed again before a bright
	 * one does, and answers nothing within an act, no hit, strobe or flame. A person's eye follows how bright the show
	 * has been to it over the last seconds: soon to more light, slowly to less. The hall's working light opens them
	 * all. It runs in whole steps of the desk like the heads' and hoists' mechanics, so a moment's exposures do not
	 * depend on the frames that led to it.
	 */
	class FExposureRides
	{
	public:
		/**
		 * What a moment of the show asks of the rides.
		 */
		struct FAsked
		{
			/**
			 * How far open each camera is asked for, stops, in `EPerihelionView`'s order; a person's entry is not read.
			 */
			TStaticArray<double, ViewCount> Stops = TStaticArray<double, ViewCount>(InPlace, 0.0);

			/**
			 * How bright the show is to a person in the hall, stops over the opening's look.
			 */
			double Brightness = 0.0;

			/**
			 * How much of its full light the hall's working light burns at, 0 to 1.
			 */
			double WorkingLight = 0.0;
		};

		/**
		 * How bright the LED walls' picture is on the mean, a share of the opening's at the show's level: the look's,
		 * crossing into the next one's, sunk behind a cue's graphic.
		 */
		static double ScreenBrightness(const FScreenState& Screens);

		/**
		 * What a frame of the show asks for, with a share of the hall's working light on.
		 */
		static FAsked AskedOf(const FShowFrame& Frame, double WorkingLight);

		/**
		 * Stands every View where a moment asks it, as after it has had time to settle.
		 */
		void Settle(const FAsked& Asked);

		/**
		 * Rides every View for a span of seconds toward what is asked; whether any still moves or is on its way.
		 */
		bool Run(const FAsked& Asked, double Seconds);

		/**
		 * Writes how far open every View stands into a frame, a part of a step after the last one.
		 */
		void Show(FShowFrame& Frame, double Seconds) const;

	private:
		/**
		 * One View's ride.
		 */
		struct FRide
		{
			/**
			 * How far open it stands, stops, and how fast it opens.
			 */
			Mechanics::FMotion Motion;

			/**
			 * What it heads for.
			 */
			double Target = 0.0;
		};

		/**
		 * Takes what each ride heads for from what is asked and what the eye has got used to.
		 */
		void Head(const FAsked& Asked);

		/**
		 * The rides, in `EPerihelionView`'s order.
		 */
		TStaticArray<FRide, ViewCount> Rides;

		/**
		 * The brightness a person's eye is used to, `FAsked::Brightness` averaged over the last seconds.
		 */
		double UsedTo = 0.0;
	};
}
