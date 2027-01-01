#include "Fixtures/RigMechanics.h"

#include "Async/ParallelFor.h"

namespace Perihelion
{
	namespace
	{
		using Mechanics::FLimits;
		using Mechanics::FMotion;
		using Mechanics::FSmoothedMotion;

		/**
		 * The least share of the top speed a move speed leaves pan and tilt, so a head set to 0 still arrives.
		 */
		constexpr double SlowestMoveShare = 0.01;

		/**
		 * A turn, degrees.
		 */
		constexpr double Turn = 360.0;

		/**
		 * How far in its arm counts a prism as in the beam, the share of its insertion at which its images appear.
		 */
		constexpr double PrismShown = 0.5;

		/**
		 * The zoom carriage's share of its travel for a beam angle within the
		 * head's range: the angle grows by the same factor over equal travel.
		 */
		double ZoomShareOf(const double Zoom, const FFixturePersonality& Personality)
		{
			const double Angle = FMath::Clamp(Zoom, Personality.NarrowestZoom, Personality.WidestZoom);

			return FMath::Loge(Angle / Personality.NarrowestZoom) / FMath::Loge(Personality.WidestZoom / Personality.NarrowestZoom);
		}

		/**
		 * The beam angle at a share of the zoom carriage's travel.
		 */
		double ZoomOf(const double Share, const FFixturePersonality& Personality)
		{
			return Personality.NarrowestZoom * FMath::Pow(Personality.WidestZoom / Personality.NarrowestZoom, Share);
		}

		/**
		 * The focus carriage's share of its travel for a sharp distance within the head's range, even in dioptres.
		 */
		double FocusShareOf(const double Distance, const FFixturePersonality& Personality)
		{
			const double Sharp = FMath::Clamp(Distance, Personality.NearestFocus, Personality.FurthestFocus);

			return (1.0 / Personality.NearestFocus - 1.0 / Sharp) / (1.0 / Personality.NearestFocus - 1.0 / Personality.FurthestFocus);
		}

		/**
		 * The sharp distance at a share of the focus carriage's travel.
		 */
		double FocusOf(const double Share, const FFixturePersonality& Personality)
		{
			return 1.0 / (1.0 / Personality.NearestFocus - Share * (1.0 / Personality.NearestFocus - 1.0 / Personality.FurthestFocus));
		}

		/**
		 * The span's motion of a part heading for a target; whether it moves or is short of the target afterwards.
		 */
		bool Move(FMotion& Motion, const double Target, const FLimits& Limits, const double Seconds)
		{
			Motion = Mechanics::Advance(Motion, Target, Limits, Seconds);

			return Motion.Velocity != 0.0 || Motion.Position != Target;
		}

		/**
		 * The span's motion of a part that turns: spinning at a speed, or, at a speed
		 * of 0, braking onto the turn of its index nearest where it is. Its position
		 * stays within a turn of 0, so a part that spins for hours keeps its precision.
		 */
		bool Rotate(FMotion& Motion, const double Index, const double Speed, const double Period, const FLimits& Limits, const double Seconds)
		{
			bool bIsMoving = false;

			if (Speed != 0.0)
			{
				Motion = Mechanics::Spin(Motion, Speed, Limits, Seconds);
				bIsMoving = true;
			}
			else
			{
				bIsMoving = Move(Motion, Mechanics::NearestTurn(Index, Period, Motion.Position), Limits, Seconds);
			}

			Motion.Position -= Period * FMath::RoundToDouble(Motion.Position / Period);

			return bIsMoving;
		}

		/**
		 * A motion at rest on a position.
		 */
		FMotion RestingOn(const double Position)
		{
			return {.Position = Position, .Velocity = 0.0};
		}

		/**
		 * A position within a turn of a period, from 0.
		 */
		double WithinTurn(const double Position, const double Period)
		{
			const double Wrapped = FMath::Fmod(Position, Period);

			return Wrapped < 0.0 ? Wrapped + Period : Wrapped;
		}

		/**
		 * The slots of a wheel with an open slot before its gobos or filters.
		 */
		double SlotsOf(const int32 Filled)
		{
			return Filled + 1.0;
		}

		/**
		 * Whether a head's shutter strobes: a mode but steady, at a rate above 0.
		 */
		bool IsStrobing(const FFixtureState& Target)
		{
			return Target.ShutterMode != EShutterMode::Steady && Target.StrobeRate > 0.0;
		}
	}

	/**
	 * What a head's smoothed motors head for, each in its motor's
	 * own unit (`FMotors`), and how fast pan and tilt may go there.
	 */
	struct FRigMechanics::FMotorTargets
	{
		/**
		 * The pan, degrees, within the head's travel.
		 */
		double Pan = 0.0;

		/**
		 * The tilt, degrees, within the head's travel.
		 */
		double Tilt = 0.0;

		/**
		 * The share of the zoom carriage's travel.
		 */
		double Zoom = 0.0;

		/**
		 * The share of the focus carriage's travel.
		 */
		double Focus = 0.0;

		/**
		 * The pan's limits at the state's move speed.
		 */
		FLimits PanLimits;

		/**
		 * The tilt's limits at the state's move speed.
		 */
		FLimits TiltLimits;
	};

	FRigMechanics::FRigMechanics()
	{
		Heads.SetNum(FixtureCount);
	}

	void FRigMechanics::Settle(const TConstArrayView<FFixtureState> Targets, const FDeviceSeconds Moment)
	{
		const FFixturePersonality& Personality = Personalities::Profile;
		Clock = Moment;

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const FFixtureState& Target = Targets[Id];
			FHead& Head = Heads[Id];
			const FMotorTargets Asked = MotorTargetsOf(Target, Personality);
			Head = {.Motors = {.Pan = FSmoothedMotion(Asked.Pan), .Tilt = FSmoothedMotion(Asked.Tilt), .Zoom = FSmoothedMotion(Asked.Zoom), .Focus = FSmoothedMotion(Asked.Focus)}, .Parts = FParts()};
			Head.Parts.Prism = Target.Prism;
			Head.Parts.PrismInsertion = RestingOn(Target.Prism == EPrism::None ? 0.0 : 1.0);

			// The light parts come to their targets in one long span from their default positions: one long enough to
			// settle them leaves each on its target, at rest or at its spin.
			constexpr double SettlingSeconds = 3600.0;
			RunParts(Head.Parts, Target, Personality, SettlingSeconds);
		}
	}

	bool FRigMechanics::Run(const TConstArrayView<FFixtureState> Targets)
	{
		bool bIsMoving = false;
		Clock += StepSeconds;

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			bIsMoving |= RunHead(Heads[Id], Targets[Id]);
		}

		return bIsMoving;
	}

	void FRigMechanics::RunThrough(const TConstArrayView<FShowFrame> Frames)
	{
		for (int32 Step = 0; Step < Frames.Num(); ++Step)
		{
			Clock += StepSeconds;
		}

		ParallelFor(FixtureCount, [this, Frames](const int32 Id) {
			for (const FShowFrame& Frame : Frames)
			{
				RunHead(Heads[Id], Frame.Fixtures[Id]);
			}
		});
	}

	bool FRigMechanics::RunHead(FHead& Head, const FFixtureState& Target)
	{
		const FFixturePersonality& Personality = Personalities::Profile;
		FMotors& Motors = Head.Motors;
		const FMotorTargets Asked = MotorTargetsOf(Target, Personality);
		Motors.Pan.Step(Asked.Pan, Asked.PanLimits);
		Motors.Tilt.Step(Asked.Tilt, Asked.TiltLimits);
		Motors.Zoom.Step(Asked.Zoom, Personality.Speeds.Zoom);
		Motors.Focus.Step(Asked.Focus, Personality.Speeds.Focus);

		const bool bAreMotorsResting = Motors.Pan.IsRestingOn(Asked.Pan) && Motors.Tilt.IsRestingOn(Asked.Tilt) && Motors.Zoom.IsRestingOn(Asked.Zoom) && Motors.Focus.IsRestingOn(Asked.Focus);

		return RunParts(Head.Parts, Target, Personality, StepSeconds) || !bAreMotorsResting || IsStrobing(Target);
	}

	void FRigMechanics::Show(const TArrayView<FFixtureState> Targets, const double Seconds) const
	{
		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			FParts Parts = Heads[Id].Parts;
			RunParts(Parts, Targets[Id], Personalities::Profile, Seconds);
			Write(Heads[Id].Motors, Targets[Id], Personalities::Profile, Seconds);
			Write(Parts, Targets[Id], Personalities::Profile);
		}
	}

	FDeviceSeconds FRigMechanics::ClockAt(const double Seconds) const
	{
		return Clock + Seconds;
	}

	FRigMechanics::FMotorTargets FRigMechanics::MotorTargetsOf(const FFixtureState& Target, const FFixturePersonality& Personality)
	{
		const FFixtureSpeeds& Speeds = Personality.Speeds;
		const double MoveShare = FMath::Clamp(Target.MoveSpeed, SlowestMoveShare, 1.0);

		return {.Pan = FMath::Clamp(Target.Pan, -Personality.FurthestPan(), Personality.FurthestPan()),
			.Tilt = FMath::Clamp(Target.Tilt, 0.0, Personality.FurthestTilt()),
			.Zoom = ZoomShareOf(Target.Zoom, Personality),
			.Focus = FocusShareOf(Target.FocusDistance, Personality),
			.PanLimits = {.Speed = Speeds.Pan.Speed * MoveShare, .Acceleration = Speeds.Pan.Acceleration},
			.TiltLimits = {.Speed = Speeds.Tilt.Speed * MoveShare, .Acceleration = Speeds.Tilt.Acceleration}};
	}

	bool FRigMechanics::RunParts(FParts& Head, const FFixtureState& Target, const FFixturePersonality& Personality, const double Seconds)
	{
		const FFixtureSpeeds& Speeds = Personality.Speeds;
		bool bIsMoving = false;

		bIsMoving |= Move(Head.Dimmer, FMath::Clamp(Target.Dimmer, 0.0, 1.0), Speeds.Dimmer, Seconds);
		bIsMoving |= Move(Head.Cyan, FMath::Clamp(Target.Cyan, 0.0, 1.0), Speeds.Flags, Seconds);
		bIsMoving |= Move(Head.Magenta, FMath::Clamp(Target.Magenta, 0.0, 1.0), Speeds.Flags, Seconds);
		bIsMoving |= Move(Head.Yellow, FMath::Clamp(Target.Yellow, 0.0, 1.0), Speeds.Flags, Seconds);
		bIsMoving |= Move(Head.Cto, FMath::Clamp(Target.Cto, 0.0, 1.0), Speeds.Flags, Seconds);
		// A wheel takes the direct way, through the slots between.
		bIsMoving |= Move(Head.ColorWheel, FMath::Clamp(Target.ColorWheel, 0.0, static_cast<double>(Personality.ColorWheel.Num())), Speeds.ColorWheel, Seconds);
		bIsMoving |= Move(Head.Iris, FMath::Clamp(Target.Iris, 0.0, 1.0), Speeds.Iris, Seconds);
		bIsMoving |= Move(Head.LightFrost, FMath::Clamp(Target.LightFrost, 0.0, 1.0), Speeds.Frost, Seconds);
		bIsMoving |= Move(Head.HeavyFrost, FMath::Clamp(Target.HeavyFrost, 0.0, 1.0), Speeds.Frost, Seconds);
		bIsMoving |= Move(Head.GoboWheel, FMath::Clamp(Target.RotatingGobo, 0, Personality.RotatingGobos.Num()), Speeds.GoboWheel, Seconds);
		bIsMoving |= Rotate(Head.GoboAngle, Target.RotatingGoboAngle, Target.RotatingGoboSpeed, Turn, Speeds.GoboRotation, Seconds);
		bIsMoving |= Rotate(Head.StaticGobo, Target.StaticGobo, Target.StaticGoboSpeed, SlotsOf(Personality.StaticGobos.Num()), Speeds.GoboWheel, Seconds);
		bIsMoving |= Move(Head.AnimationInsertion, FMath::Clamp(Target.AnimationWheel, 0.0, 1.0), Speeds.AnimationInsertion, Seconds);
		// The animation wheel has no index: at a speed of 0 it coasts to a stop where it is.
		Head.AnimationAngle = Mechanics::Spin(Head.AnimationAngle, Target.AnimationWheelSpeed, Speeds.AnimationRotation, Seconds);
		Head.AnimationAngle.Position = WithinTurn(Head.AnimationAngle.Position, Turn);
		bIsMoving |= Head.AnimationAngle.Velocity != 0.0;

		// A change of prism draws the arm out first; the new prism goes
		// on once the arm is out, and swings in from the next step.
		if (Head.Prism != Target.Prism && Head.PrismInsertion.Position == 0.0 && Head.PrismInsertion.Velocity == 0.0)
		{
			Head.Prism = Target.Prism;
		}

		const bool bIsPrismIn = Head.Prism == Target.Prism && Target.Prism != EPrism::None;
		bIsMoving |= Move(Head.PrismInsertion, bIsPrismIn ? 1.0 : 0.0, Speeds.PrismInsertion, Seconds) || Head.Prism != Target.Prism;
		bIsMoving |= Rotate(Head.PrismAngle, Target.PrismAngle, Target.PrismSpeed, Turn, Speeds.PrismRotation, Seconds);

		for (int32 Blade = 0; Blade < Target.Framing.Num(); ++Blade)
		{
			bIsMoving |= Move(Head.BladeInsertion[Blade], FMath::Clamp(Target.Framing[Blade].Insertion, 0.0, 1.0), Speeds.BladeInsertion, Seconds);
			bIsMoving |= Move(Head.BladeAngle[Blade], FMath::Clamp(Target.Framing[Blade].Angle, -Personality.BladeTurn, Personality.BladeTurn), Speeds.BladeAngle, Seconds);
		}

		bIsMoving |= Move(Head.FramingRotation, FMath::Clamp(Target.FramingRotation, -Personality.FramingTurn, Personality.FramingTurn), Speeds.FramingRotation, Seconds);

		return bIsMoving;
	}

	void FRigMechanics::Write(const FMotors& Motors, FFixtureState& Target, const FFixturePersonality& Personality, const double Seconds)
	{
		const FMotorTargets Asked = MotorTargetsOf(Target, Personality);

		Target.Pan = Motors.Pan.After(Asked.Pan, Asked.PanLimits, Seconds).Position;
		Target.Tilt = Motors.Tilt.After(Asked.Tilt, Asked.TiltLimits, Seconds).Position;
		Target.Zoom = ZoomOf(Motors.Zoom.After(Asked.Zoom, Personality.Speeds.Zoom, Seconds).Position, Personality);
		Target.FocusDistance = FocusOf(Motors.Focus.After(Asked.Focus, Personality.Speeds.Focus, Seconds).Position, Personality);
	}

	void FRigMechanics::Write(const FParts& Head, FFixtureState& Target, const FFixturePersonality& Personality)
	{
		Target.Dimmer = Head.Dimmer.Position;
		Target.Cyan = Head.Cyan.Position;
		Target.Magenta = Head.Magenta.Position;
		Target.Yellow = Head.Yellow.Position;
		Target.Cto = Head.Cto.Position;
		Target.ColorWheel = Head.ColorWheel.Position;
		Target.Iris = Head.Iris.Position;
		Target.LightFrost = Head.LightFrost.Position;
		Target.HeavyFrost = Head.HeavyFrost.Position;
		Target.RotatingGobo = FMath::RoundToInt32(Head.GoboWheel.Position);
		Target.RotatingGoboAngle = WithinTurn(Head.GoboAngle.Position, Turn);
		Target.RotatingGoboSpeed = Head.GoboAngle.Velocity;
		Target.StaticGobo = WithinTurn(Head.StaticGobo.Position, SlotsOf(Personality.StaticGobos.Num()));
		Target.StaticGoboSpeed = Head.StaticGobo.Velocity;
		Target.AnimationWheel = Head.AnimationInsertion.Position;
		Target.AnimationWheelSpeed = Head.AnimationAngle.Velocity;
		Target.AnimationWheelAngle = Head.AnimationAngle.Position;
		Target.Prism = Head.PrismInsertion.Position >= PrismShown ? Head.Prism : EPrism::None;
		Target.PrismInsertion = Head.PrismInsertion.Position;
		Target.PrismAngle = WithinTurn(Head.PrismAngle.Position, Turn);
		Target.PrismSpeed = Head.PrismAngle.Velocity;

		for (int32 Blade = 0; Blade < Target.Framing.Num(); ++Blade)
		{
			Target.Framing[Blade] = {.Insertion = Head.BladeInsertion[Blade].Position, .Angle = Head.BladeAngle[Blade].Position};
		}

		Target.FramingRotation = Head.FramingRotation.Position;
	}
}
