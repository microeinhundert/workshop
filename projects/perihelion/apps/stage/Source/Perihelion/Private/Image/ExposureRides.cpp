#include "Image/ExposureRides.h"

#include "RigLights.h"
#include "Score.h"
#include "ViewExposure.h"

namespace Perihelion
{
	namespace
	{
		using Mechanics::FLimits;

		/**
		 * How fast a hand rides a camera's iris on air, stops a second, and how it starts and stops: a stop takes three
		 * seconds, which reads as the light changing rather than the camera.
		 */
		constexpr FLimits Hand{.Speed = 0.5, .Acceleration = 0.5};

		/**
		 * How fast an eye gets used to more light: a stop in a second and a half.
		 */
		constexpr FLimits EyeToLight{.Speed = 1.0, .Acceleration = 2.0};

		/**
		 * How fast it gets used to less: a stop in five seconds.
		 */
		constexpr FLimits EyeToDark{.Speed = 0.25, .Acceleration = 0.25};

		/**
		 * The seconds of the show an eye averages before it answers, so a strobe, a hit or a flame leaves it where it
		 * is.
		 */
		constexpr double EyeSeconds = 2.0;

		/**
		 * The difference of brightness under which an eye counts as used to it, stops.
		 */
		constexpr double UsedToWithin = 0.01;

		/**
		 * How much of a change of brightness an eye makes up for: half, so a dark look still looks darker.
		 */
		constexpr double EyeShare = 0.5;

		/**
		 * The furthest an eye opens for a dark look, stops.
		 */
		constexpr double EyeOpens = 1.0;

		/**
		 * The furthest it closes for a bright one, stops.
		 */
		constexpr double EyeCloses = 0.5;

		/**
		 * The beats before an act a hand starts closing for it: at the show's tempo 3.75 s, so a ride of a stop is over
		 * by its first beat.
		 */
		constexpr double CloseBeats = 8.0;

		/**
		 * How far open the acts ask for the cameras that look at the LED wall, stops: Floor and Crane. The finale's
		 * first act is dark but for the wall, whose stripes are as bright as any act's.
		 */
		constexpr double WallRides[ActCount] = {0.0, 1.0, 0.0, 0.0, 0.5, 1.0};

		/**
		 * How far open they ask for the cameras that look at the audience and across the deck: Booth, Stage and Hall.
		 */
		constexpr double AudienceRides[ActCount] = {0.0, 1.0, 0.0, 0.0, 1.0, 1.0};

		/**
		 * How far open the hall's working light asks for each View, stops, in `EPerihelionView`'s order: to EV100 3.9
		 * or 3.6, where some 60 lx on dark clothes, black steel and grey concrete read.
		 */
		constexpr double WorkingLightStops[ViewCount] = {2.0, 2.0, 2.0, 1.0, 1.0, 1.0, 1.0};

		/**
		 * The LED wall's mean brightness in each act's look, a share of the opening's, as the In crowd View measures
		 * it.
		 */
		constexpr double LookBrightness[ActCount] = {1.0, 0.1, 1.5, 1.6, 1.2, 0.4};

		/**
		 * How bright a cue's graphic is on the mean, in the same share.
		 */
		constexpr double MotifBrightness = 0.35;

		/**
		 * The rig's light in the opening, in heads at full.
		 */
		constexpr double OpeningHeads = 12.0;

		/**
		 * The share of the brightness a person sees that is the rig's and its beams', in the opening.
		 */
		constexpr double RigShare = 0.25;

		/**
		 * The least brightness an eye still tells from black, a share of the opening's.
		 */
		constexpr double Blackout = 0.01;

		/**
		 * The act a show plays a number of beats on.
		 */
		int32 ActIn(const FShowClock& Clock, const double Beats)
		{
			constexpr double LoopBeats = ActCount * Score::BeatsPerAct;

			return FMath::FloorToInt32(FMath::Fmod(Clock.Beat + Beats, LoopBeats) / Score::BeatsPerAct);
		}

		/**
		 * How far open a table of the acts asks for a camera: the act's stops, and before a brighter act its already.
		 * An act the programmer holds is followed by none.
		 */
		double RiddenTo(const double (&Rides)[ActCount], const FShowState& Show)
		{
			const double Here = Rides[Show.Clock.Act];

			return Show.bIsActHeld ? Here : FMath::Min(Here, Rides[ActIn(Show.Clock, CloseBeats)]);
		}

		/**
		 * How bright the LED walls' picture is on the mean, a share of the opening's at the show's level: the look's,
		 * crossing into the next one's, sunk behind a cue's graphic.
		 */
		double WallBrightness(const FScreenState& Screens)
		{
			const double Look = FMath::Lerp(LookBrightness[static_cast<int32>(Screens.Look)], LookBrightness[static_cast<int32>(Screens.NextLook)], Screens.ActCross);
			const double Picture = Look * FMath::Lerp(1.0, Screens.BackdropLevel, Screens.MotifLevel) + MotifBrightness * Screens.MotifLevel;

			return Picture * Screens.WallLevel / WallLevelIndoors;
		}

		/**
		 * How fast a View's ride goes on its way from where it stands to where it heads: a camera's by a hand, a
		 * person's by an eye, which closes for more light sooner than it opens for less.
		 */
		const FLimits& LimitsOf(const int32 View, const double Stops, const double Target)
		{
			if (!ViewExposure::IsPerson(static_cast<EPerihelionView>(View)))
			{
				return Hand;
			}

			return Target < Stops ? EyeToLight : EyeToDark;
		}

		/**
		 * Where a ride stands a span of seconds later.
		 */
		Mechanics::FMotion RideOn(const int32 View, const Mechanics::FMotion& Motion, const double Target, const double Seconds)
		{
			return Mechanics::Advance(Motion, Target, LimitsOf(View, Motion.Position, Target), Seconds);
		}
	}

	FExposureRides::FAsked FExposureRides::AskedOf(const FShowFrame& Frame, const double WorkingLight)
	{
		double Heads = 0.0;

		for (const FFixtureState& Head : Frame.Fixtures)
		{
			Heads += RigLights::Output(Head);
		}

		FAsked Asked;
		Asked.WorkingLight = FMath::Clamp(WorkingLight, 0.0, 1.0);
		Asked.Brightness = FMath::Log2(FMath::Max(FMath::Lerp(WallBrightness(Frame.Show.Screens), Heads / OpeningHeads, RigShare), Blackout));

		for (const EPerihelionView View : {EPerihelionView::Floor, EPerihelionView::Crane})
		{
			Asked.Stops[static_cast<int32>(View)] = RiddenTo(WallRides, Frame.Show);
		}

		for (const EPerihelionView View : {EPerihelionView::Booth, EPerihelionView::Stage, EPerihelionView::Hall})
		{
			Asked.Stops[static_cast<int32>(View)] = RiddenTo(AudienceRides, Frame.Show);
		}

		return Asked;
	}

	void FExposureRides::Settle(const FAsked& Asked)
	{
		UsedTo = Asked.Brightness;
		Head(Asked);

		for (FRide& Ride : Rides)
		{
			Ride.Motion = {.Position = Ride.Target, .Velocity = 0.0};
		}
	}

	bool FExposureRides::Run(const FAsked& Asked, const double Seconds)
	{
		const double Left = Asked.Brightness - UsedTo;
		UsedTo = FMath::Abs(Left) < UsedToWithin ? Asked.Brightness : UsedTo + Left * (1.0 - FMath::Exp(-Seconds / EyeSeconds));
		Head(Asked);
		bool bIsAnyMoving = UsedTo != Asked.Brightness;

		for (int32 View = 0; View < ViewCount; ++View)
		{
			FRide& Ride = Rides[View];
			Ride.Motion = RideOn(View, Ride.Motion, Ride.Target, Seconds);
			bIsAnyMoving |= Ride.Motion.Velocity != 0.0 || Ride.Motion.Position != Ride.Target;
		}

		return bIsAnyMoving;
	}

	void FExposureRides::Show(FShowFrame& Frame, const double Seconds) const
	{
		for (int32 View = 0; View < ViewCount; ++View)
		{
			const FRide& Ride = Rides[View];
			Frame.OpenStops[View] = RideOn(View, Ride.Motion, Ride.Target, Seconds).Position;
		}
	}

	void FExposureRides::Head(const FAsked& Asked)
	{
		const double Eye = FMath::Clamp(-EyeShare * UsedTo, -EyeCloses, EyeOpens);

		for (int32 View = 0; View < ViewCount; ++View)
		{
			const EPerihelionView Place = static_cast<EPerihelionView>(View);
			const double InShow = ViewExposure::IsPerson(Place) ? Eye : Asked.Stops[View];
			Rides[View].Target = FMath::Lerp(InShow, WorkingLightStops[View], Asked.WorkingLight);
		}
	}
}
