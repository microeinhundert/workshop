#pragma once

#include "Effects/ConfettiMemory.h"
#include "Effects/DeviceHistory.h"
#include "Effects/LeftInAir.h"
#include "Fixtures/HoistMechanics.h"
#include "Fixtures/RigMechanics.h"
#include "Image/ExposureRides.h"
#include "PerihelionColorPresetRemoval.h"
#include "PerihelionColorPresets.h"
#include "PerihelionFixtures.h"
#include "PerihelionFlashes.h"
#include "PerihelionLasers.h"
#include "PerihelionPixelLines.h"
#include "PerihelionRelease.h"
#include "PerihelionScreenDrawingRemoval.h"
#include "PerihelionScreenPresetRemoval.h"
#include "PerihelionScreenPresets.h"
#include "PerihelionScreens.h"
#include "PerihelionShowParameters.h"
#include "PerihelionStageState.h"
#include "PerihelionStrobes.h"
#include "PerihelionTransport.h"
#include "PerihelionTrusses.h"
#include "PerihelionViewCommand.h"
#include "Score/ScoreSource.h"
#include "ShowFrame.h"
#include "Stage/FlashForecaster.h"
#include "Stage/MeasuredPicture.h"
#include "Stage/PicturesAhead.h"
#include "Stage/Playback.h"
#include "Stage/Programmer.h"
#include "Stage/RoomLights.h"
#include "Stage/ShowMoment.h"
#include "Stage/ShowPart.h"

namespace Perihelion
{
	struct FWallName;

	/**
	 * The stage's lighting desk: playback (a score at the transport's moment, or the opening before it), the
	 * programmer the Director's values go into, and the View. Everything it shows follows from the
	 * commands and the time advanced alone, never from the wall clock, so the same commands always
	 * give the same show. It takes commands as their boundary checked them, every number finite and in
	 * its range (`CommandRules`): Remote Control's (`RemoteControlGuard`) and the command line's (`FLaunchSwitches`).
	 */
	class FDesk
	{
	public:
		/**
		 * The longest step one advance takes on the timeline, seconds,
		 * so a hitch of the game thread does not jump the show.
		 */
		static constexpr double LongestStepSeconds = 0.5;

		/**
		 * How far into the next act a jump lands, seconds.
		 */
		static constexpr double NextActEntrySeconds = 1.25;

		/**
		 * Sets whether and how fast the show plays, and jumps to a moment where it is given one, which ends the
		 * opening. Without a moment, the opening or the show holds where it is or plays on from there, and without a
		 * rate it keeps the one it has. A moment the show stands at already is no jump. At the end of a show with a
		 * track it stands, whatever is asked, and one that is over is played from its start again (`StartsOver`).
		 * One that waits for the flash warning plays only once that is answered.
		 */
		void SetTransport(const FPerihelionTransport& Command, bool bWaitsForWarning = false);

		/**
		 * Whether a command for the transport plays a show that is
		 * over again: one that has it play and names no moment.
		 */
		bool StartsOver(const FPerihelionTransport& Command) const;

		/**
		 * Plays another score from now on, over and over or for the seconds of a track, in which it goes round, as a
		 * desk made with it plays it at this moment: standing, playing, frozen or in the opening as before, at the
		 * same moment, or at the show's end where it is over by then. The score that plays already goes on in its
		 * round once it has no track. The View, the flashes and all the programmer holds stay, and so does the dark
		 * after a show that is over, until something is played.
		 */
		void PlayScore(TSharedRef<const IScoreSource> Score, TOptional<double> ForSeconds = {});

		/**
		 * The same with a part of a show. What follows it stays.
		 */
		void PlayScore(const FShowPart& Part);

		/**
		 * Plays another part of the show from a moment of it on, or from its first, as a jump does. What follows it is
		 * told before (`FollowWith`). What the programmer holds stays, as over every change of a part. One that waits
		 * for the flash warning plays only once that is answered; a command of its own plays whether it is or not.
		 */
		void PlayPart(const FShowPart& Part, const FPerihelionTransport& Command, bool bWaitsForWarning = false);

		/**
		 * Says what comes after the part that plays, in place of what was said before; none where the show ends
		 * with it, as it does at once in a pause. Once the part's sound has ended, and the pause after it, the
		 * desk goes over into the next by itself (`Turns`), and nothing follows that one until it is said again.
		 */
		void FollowWith(TOptional<FFollowing> InFollowing);

		/**
		 * How often the desk went over into what followed.
		 */
		uint32 Turns() const;

		/**
		 * Whether there is an act after the moment the desk is at
		 * that `NextAct` comes into before the part that plays ends.
		 */
		bool HasActAfter() const;

		/**
		 * Whether the show stands only until the flash warning is answered, and plays on then.
		 */
		bool WaitsToPlay() const;

		/**
		 * Plays the show from a moment on, at the rate the transport has: from its first beat,
		 * or from a moment of the opening before it, which shows a name on the LED wall and has
		 * an announcement go with it, by its ID, where it is given them. It is the only way
		 * into the opening. Until the viewer has been warned of the flashes, it stands there.
		 */
		void StartShow(const FShowMoment& From, TSharedPtr<const FWallName> Name = nullptr, FString Announcement = FString());

		/**
		 * Has the opening show another name than the one it was started with, as an artist's that is drawn by now.
		 */
		void NameOpening(TSharedPtr<const FWallName> Name);

		/**
		 * Whether the opening, since it was last started or skipped on, has played up to
		 * where its pictures follow from its name (`Opening::NameBeat`). One that was
		 * started or skipped to a later moment has not: its name may come in there still.
		 */
		bool IsNameDue() const;

		/**
		 * Ends an opening that plays: at the breath before the show's first beat, which
		 * then comes within a second, or at that beat itself where the opening stands.
		 */
		void SkipOpening();

		/**
		 * Clears what the programmer holds on channels, so playback takes them over again.
		 */
		void Release(const FPerihelionRelease& Command);

		/**
		 * Programs the fields of the show's state the command sets, and answers with the forecast of the flashes: at
		 * once where no held picture moves, and otherwise that the desk is looking (`State` tells what it finds).
		 */
		EPerihelionFlashForecast SetShow(const FPerihelionShowParameters& Command);

		/**
		 * Programs the heads the command names, entry by entry, and answers as `SetShow` does.
		 */
		EPerihelionFlashForecast SetFixtures(const FPerihelionFixtures& Command);

		/**
		 * Programs the rails and flown battens the command names, entry by entry.
		 */
		void SetTrusses(const FPerihelionTrusses& Command);

		/**
		 * Programs the laser projectors the command names, entry by entry.
		 */
		void SetLasers(const FPerihelionLasers& Command);

		/**
		 * Programs the strobes the command names, entry by entry, and answers as `SetShow` does.
		 */
		EPerihelionFlashForecast SetStrobes(const FPerihelionStrobes& Command);

		/**
		 * Programs the stretches of the pixel lines the command names, entry by entry, and answers as `SetShow` does.
		 */
		EPerihelionFlashForecast SetPixelLines(const FPerihelionPixelLines& Command);

		/**
		 * Stores the colour presets the command gives, which whatever names
		 * one shows from the next frame on, and answers as `SetShow` does.
		 */
		EPerihelionFlashForecast SetColorPresets(const FPerihelionColorPresets& Command);

		/**
		 * Removes the colour presets the command names; what followed one keeps the colour it had.
		 */
		void RemoveColorPresets(const FPerihelionColorPresetRemoval& Command);

		/**
		 * The colour presets a command's colour may name.
		 */
		const FColorPresets& ColorPresets() const;

		/**
		 * Programs what the LED panels the command covers show, use by use, and answers as `SetShow` does.
		 */
		EPerihelionFlashForecast SetScreens(const FPerihelionScreens& Command);

		/**
		 * Stores the screen presets the command gives, which every use that
		 * names one shows from the next frame on, and answers as `SetShow` does.
		 */
		EPerihelionFlashForecast SetScreenPresets(const FPerihelionScreenPresets& Command);

		/**
		 * Removes the screen presets the command names; what showed one keeps the layers it had.
		 */
		void RemoveScreenPresets(const FPerihelionScreenPresetRemoval& Command);

		/**
		 * The screen presets a use may show.
		 */
		const FScreenPresets& ScreenPresets() const;

		/**
		 * Stores drawings, which every layer that names one shows
		 * from the next frame on, and answers as `SetShow` does.
		 */
		EPerihelionFlashForecast StoreScreenDrawings(TConstArrayView<FScreenDrawings::FBuilt> Built);

		/**
		 * Removes the drawings the command names; the layers that name one go on showing it.
		 */
		void RemoveScreenDrawings(const FPerihelionScreenDrawingRemoval& Command);

		/**
		 * The drawings a layer may show.
		 */
		const FScreenDrawings& ScreenDrawings() const;

		/**
		 * The uses held on the LED panels, as they were asked for.
		 */
		TArray<FPerihelionScreenUse> ScreenUses() const;

		/**
		 * Sets whether the flashes are softened, and whether the viewer has been warned of them. Until the warning is
		 * given they are softened whatever the viewer chose, and the transport stands; giving it plays the show on
		 * where the transport played before and no command has set it meanwhile. A desk starts with the warning given.
		 */
		void SetFlashes(const FPerihelionFlashes& Command);

		/**
		 * Changes the View.
		 */
		void SetView(const FPerihelionViewCommand& Command);

		/**
		 * Says how much of its full light the hall's working light burns at, 0 to 1, which opens the Views' cameras.
		 */
		void SetWorkingLight(double Share);

		/**
		 * Jumps to 1.25 s into the next act; from a show that is over into the first, which plays.
		 */
		void NextAct();

		/**
		 * Holds the transport's moment frozen, as a capture holds it (the command line's `-PerihelionPaused`): the
		 * transport stops, and the heads stand where a jump to the moment lands them, their mechanics and their clock
		 * still, however long the world runs; a command lands them again as a jump to the moment would. Setting the
		 * transport ends the freeze. A desk's own hold (`SetTransport`, not playing) is another state: the rig's
		 * devices run on in the world's time there, as a real rig strobes and spins with its timecode stopped.
		 */
		void Freeze();

		/**
		 * Advances by a span of the world's time, seconds, at most `LongestStepSeconds`: the transport moves on by it
		 * times the rate, and the heads' mechanics with the show while it plays at a rate above 0, with the world's
		 * time otherwise, in whole steps of `MechanicsStepSeconds`. Frozen (`Freeze`), nothing moves.
		 */
		void Advance(double WorldSeconds);

		/**
		 * A count that changes whenever what the desk shows may have changed: with every command and every advance that
		 * moves the transport or a head. An unchanged count means an unchanged `Frame`.
		 */
		uint64 Revision() const;

		/**
		 * The moment the desk is at.
		 */
		FShowMoment Now() const;

		/**
		 * Whether that moment moves with the mechanics' time.
		 */
		bool IsShowMoving() const;

		/**
		 * How often the moment was set rather than played up to, which whatever plays along has to follow at
		 * once. Another score counts for none unless it is over by the moment that plays, and moves it.
		 */
		uint32 Jumps() const;

		/**
		 * The transport's moment, seconds, from 0 up to the show's length; 0 while the opening plays.
		 */
		double Seconds() const;

		/**
		 * How fast the show plays, a multiple of real time, whether it plays now or not.
		 */
		double Rate() const;

		/**
		 * The moment, seconds, that what moves through a show without a cue goes by, such as the hall's air: counted
		 * from the show's first beat over all its parts and the pauses between them, and under 0 in the opening.
		 */
		double AmbientSeconds() const;

		/**
		 * Where the crane's operators have its camera now.
		 */
		FCranePose Crane() const;

		/**
		 * The ID of the announcement that goes with the opening that plays; empty where that has none, and in the show.
		 */
		FStringView Announcement() const;

		/**
		 * The View, with the watcher's turn, tilt and zoom.
		 */
		const FPerihelionViewCommand& View() const;

		/**
		 * Whether the viewer chose softened flashes, and whether the viewer has been warned; both set.
		 */
		FPerihelionFlashes Flashes() const;

		/**
		 * What the stage shows now: playback's frame at the desk's moment, for the View's set, with the
		 * programmer over it, and every head, truss and View's exposure where its mechanics have it.
		 */
		FShowFrame Frame() const;

		/**
		 * What the desk asks of the stage now: `Frame` with every head's and truss's targets, before their mechanics.
		 */
		FShowFrame Targets() const;

		/**
		 * What the effect devices fired since the show's start.
		 */
		const FDeviceHistory& DeviceFirings() const;

		/**
		 * What the stage reports of itself, computing the show's state.
		 */
		FPerihelionStageState State() const;

		/**
		 * What the stage reports of itself while it shows a frame of this
		 * desk, so a tick that has the frame computes nothing again.
		 */
		FPerihelionStageState StateOf(const FShowFrame& Shown) const;

		/**
		 * Waits until the forecast of the flashes is there, for whoever needs it before going on.
		 */
		void AwaitForecast() const;

		/**
		 * How many steps of the heads' mechanics a second holds: the targets are sampled
		 * at this rate, as a desk sends DMX. The show's loop holds a whole number.
		 */
		static constexpr double MechanicsStepsASecond = Mechanics::FSmoothedMotion::StepsASecond;

		/**
		 * How long one of those steps lasts, seconds.
		 */
		static constexpr double MechanicsStepSeconds = FRigMechanics::StepSeconds;

		/**
		 * How long a jump's heads run up to the moment, seconds, from where they rest at the moment this long before
		 * it: longer than the longest move a head makes (its whole pan, 4.5 s).
		 */
		static constexpr double PreRollSeconds = 6.0;

		/**
		 * Sets up the desk at the start of a score, the built-in one where it is
		 * given none, its heads at rest on their targets there.
		 */
		explicit FDesk(TSharedRef<const IScoreSource> InScore = Score::BuiltIn());

	private:
		/**
		 * Jumps to a moment, which plays on or stands as the transport does.
		 */
		void JumpTo(const FShowMoment& Moment);

		/**
		 * Takes a moment for the one the desk stands at. A show that is over does not play on.
		 */
		void StandAt(const FShowMoment& Moment);

		/**
		 * Moves on by a span of the world's time, seconds: the opening by as much, and the show by as much times its
		 * rate, over the hand-over from one to the other too, up to the end of a show with a
		 * track. Gives how far that was on the mechanics' clock: nothing where it went over
		 * into another part, whose mechanics stand at its moment already.
		 */
		double MoveOn(double World);

		/**
		 * What the end of the part that plays came to in a move.
		 */
		enum class ECrossing : uint8
		{
			/**
			 * The part plays on.
			 */
			None,

			/**
			 * The stage is dark.
			 */
			Dark,

			/**
			 * The next part plays.
			 */
			Turned,
		};

		/**
		 * Moves on into the dark after the part that plays, or through it into what follows, where
		 * the sound has ended by the place the moment moves on to, seconds on its own clock.
		 */
		ECrossing Cross(const FShowMoment& Before, double Position);

		/**
		 * Goes over into the part that follows, some seconds past its first
		 * moment, in a move of the show by some seconds.
		 */
		void Turn(double Past, double Moved);

		/**
		 * The show state the stage plays at a moment: playback's, its tempo
		 * times the rate, with the programmer's fields over it.
		 */
		FShowState ShowStateAt(const FShowMoment& Moment) const;

		/**
		 * The show's beat at the transport's moment: its first while the
		 * opening plays, so that what is programmed then starts with the show.
		 */
		double BeatNow() const;

		/**
		 * The moment at the start of the mechanics' current step, where a step takes
		 * its targets: the show's own step nearest it while the show moves, as far
		 * back into the dark where that is, and the moment the desk is at otherwise.
		 */
		FShowMoment StepMoment() const;

		/**
		 * Takes the heads' targets, the hoists' heights, the exposures and the room's lights at a moment and at a
		 * reading of the devices' clock: what playback and the programmer ask of them while the trusses hang at `Hung`.
		 */
		void TargetAt(const FShowMoment& Moment, FDeviceSeconds DeviceSeconds, const FHoistMechanics::FHeights& Hung);

		/**
		 * Takes the same from a frame of what playback and the programmer ask.
		 */
		void Target(FShowFrame&& Frame);

		/**
		 * What playback and the programmer ask of the stage at a moment and at a reading of the
		 * devices' clock, while the trusses hang at `Hung`. It writes nothing but `Picture`, the light of the screens
		 * the caller keeps, so several threads may ask for frames at once, each with its own.
		 */
		FShowFrame AskedAt(const FShowMoment& Moment, FDeviceSeconds DeviceSeconds, const FHoistMechanics::FHeights& Hung, FMeasuredPicture& Picture) const;

		/**
		 * The same with the heads and the screens as playback has them,
		 * and without the screens' light (`FProgrammer::FrameUnderHeads`).
		 */
		FShowFrame UnderHeadsAt(const FShowMoment& Moment, FDeviceSeconds DeviceSeconds, const FHoistMechanics::FHeights& Hung) const;

		/**
		 * Has the room's lights play the step that ends on a reading
		 * of the devices' clock, as the last targets ask them.
		 */
		void PlayLights(FDeviceSeconds DeviceSeconds);

		/**
		 * Looks ahead whether the limit on flicker will leave a flash out of what the desk is now asked for, after a
		 * command that can change the room's light: at once where no held picture moves, and otherwise on the worker
		 * threads. What a look before it drew of the held pictures serves this one.
		 */
		EPerihelionFlashForecast LookAhead();

		/**
		 * The same after a command that can change the held pictures or the show's moment, so none drawn before serves.
		 */
		EPerihelionFlashForecast LookAheadAnew();

		/**
		 * Whether the flashes are softened now: where the viewer chose it, and until the viewer has been warned.
		 */
		bool ShouldSoften() const;

		/**
		 * How many seconds the desk's moment moves in one of the world's: the show's rate, 1 while the opening plays,
		 * whatever that rate is, and 0 where the transport holds.
		 */
		double Pace() const;

		/**
		 * Has what the stage shows follow a command: the heads and hoists take its targets with the mechanics' next
		 * step, so a programmed value moves from where one is and how it moves.
		 */
		void Retarget();

		/**
		 * Lands the heads at the transport's moment as playing up to it would: settled
		 * at the moment `PreRollSeconds` before, then run up to it through the same
		 * steps of the show. A show that is over has them settled at its end.
		 */
		void PreRoll();

		/**
		 * The hoists as playing up to some steps of the show leaves them, one after
		 * the other and counted from its start, for a jump to a moment. They run up
		 * from far enough back that it makes no difference where they hung before.
		 */
		TArray<FHoistMechanics> HoistsUpTo(const FShowMoment& Moment, int32 First, int32 Last) const;

		/**
		 * Hands the effect devices' memories the devices as the show has them at the transport's moment. Where the
		 * show may be another than the one they followed, after a jump or a command once the show ran
		 * on, the devices' firings are read from it anew; the show at its moment is followed otherwise.
		 */
		void TakeDevices(bool bIsAnew);

		/**
		 * The devices with each shot the transport's moment holds aged to a reading of the devices' clock:
		 * running on while the desk holds, standing under a capture's hold.
		 */
		FEffectDevicesState AgedDevices(FEffectDevicesState Devices, FDeviceSeconds DeviceSeconds) const;

		/**
		 * Whether what the desk plays moves, and how fast.
		 */
		struct FTransport
		{
			/**
			 * Whether it, or the opening before it, plays on.
			 */
			bool bIsPlaying = true;

			/**
			 * How fast it plays, a multiple of real time.
			 */
			double Rate = 1.0;
		};

		/**
		 * What plays: the score, and the opening with the name the last one shows.
		 */
		FPlayback Playback;

		/**
		 * The transport.
		 */
		FTransport Transport;

		/**
		 * What `Jumps` counts.
		 */
		uint32 JumpCount = 0;

		/**
		 * What `Turns` counts.
		 */
		uint32 TurnCount = 0;

		/**
		 * What comes after the part that plays; none where the show ends with it.
		 */
		TOptional<FFollowing> Following;

		/**
		 * What `IsNameDue` says.
		 */
		bool bIsNameDue = false;

		/**
		 * What `Now` says.
		 */
		FShowMoment Stands{.Seconds = FPerihelionTransport::LaunchSeconds};

		/**
		 * The ID of the announcement that goes with the last opening; empty where it was given none.
		 */
		FString OpeningAnnouncement;

		/**
		 * Where the heads really are.
		 */
		FRigMechanics Heads;

		/**
		 * The heads' targets over the current step of the mechanics, sampled at its start; allocated once.
		 */
		TArray<FFixtureState> HeadTargets;

		/**
		 * The frame those targets are of; allocated once.
		 */
		TUniquePtr<FShowFrame> Asked;

		/**
		 * The light of the screens at the transport's moment, which every frame of a show that stands asks for.
		 */
		mutable FMeasuredPicture Measured;

		/**
		 * The light of the screens at each step of the last run-up (`PreRoll`): a command to a frozen stage runs up to
		 * the same moment again, a changed Score to one close by, and mostly either leaves the pictures as they are.
		 */
		TArray<FMeasuredPicture> RunUpPictures;

		/**
		 * The step of the show the first of those is of.
		 */
		int32 RunUpFirst = 0;

		/**
		 * Every light that can flash the room, behind the limit on flicker.
		 */
		FRoomLights Lights;

		/**
		 * The light of the held pictures to come, as the looks ahead
		 * since they last changed drew it; none where none has.
		 */
		TSharedPtr<FPicturesAhead> Pictures;

		/**
		 * The forecast of the flashes to come.
		 */
		FFlashForecaster Forecaster;

		/**
		 * The devices' clock when the show last moved or was set to a
		 * moment: since then a flash of the score runs on by itself.
		 */
		FDeviceSeconds StoodSince;

		/**
		 * Where the rails, the flown battens and the baffles really hang.
		 */
		FHoistMechanics Hoists;

		/**
		 * The heights the hoists were asked for at the last step.
		 */
		FHoistMechanics::FHeights HoistHeights;

		/**
		 * The mechanics' time since the current step started, seconds, under `MechanicsStepSeconds`.
		 */
		double SinceStep = 0.0;

		/**
		 * How the Views' exposures move with the show.
		 */
		FExposureRides Exposures;

		/**
		 * What the last step asked of them.
		 */
		FExposureRides::FAsked ExposuresAsked;

		/**
		 * How much of its full light the hall's working light burns at, 0 to 1.
		 */
		double WorkingLight = 0.0;

		/**
		 * Whether any head, hoist or exposure was moving or short of its target at the last step.
		 */
		bool bIsRigMoving = false;

		/**
		 * Whether the moment is frozen, as a capture holds it (`Freeze`).
		 */
		bool bIsFrozen = false;

		/**
		 * What the effect devices fired up to the transport's moment.
		 */
		FDeviceHistory Firings;

		/**
		 * Whether the show ran on since the last command or jump that had the firings read anew.
		 */
		bool bHasShowRun = false;

		/**
		 * The confetti cannons' last shots, which outlive the show's start over.
		 */
		FConfettiMemory Confetti;

		/**
		 * What the part before left in the air, as long as the show plays on from it.
		 */
		FLeftInAir LeftInAir;

		/**
		 * The View last commanded with the watcher's zoom, turn and tilt, the turn within half a circle either way.
		 */
		FPerihelionViewCommand ViewCommand;

		/**
		 * The programmer.
		 */
		FProgrammer Programmer;

		/**
		 * Whether the viewer chose softened flashes.
		 */
		bool bAreFlashesSoftened = false;

		/**
		 * Whether the viewer has been warned of the flashes.
		 */
		bool bIsWarningGiven = true;

		/**
		 * Whether the show plays on once the warning is given: it played when
		 * the warning stopped it, and nobody has set the transport since.
		 */
		bool bWaitsToPlay = false;

		/**
		 * The count `Revision` reports.
		 */
		uint64 Changes = 0;
	};
}
