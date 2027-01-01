#pragma once

#include "Containers/StaticArray.h"

#include "Fixtures/HoistMechanics.h"
#include "PerihelionChannel.h"
#include "PerihelionColorPresetRemoval.h"
#include "PerihelionColorPresets.h"
#include "PerihelionFixtures.h"
#include "PerihelionLasers.h"
#include "PerihelionPixelLines.h"
#include "PerihelionScreenDrawingRemoval.h"
#include "PerihelionScreenPresetRemoval.h"
#include "PerihelionScreenPresets.h"
#include "PerihelionScreenUseState.h"
#include "PerihelionScreens.h"
#include "PerihelionShowParameters.h"
#include "PerihelionStrobes.h"
#include "PerihelionTrusses.h"
#include "ShowFrame.h"
#include "Stage/ColorPresets.h"
#include "Stage/HeldHead.h"
#include "Stage/HeldLaser.h"
#include "Stage/HeldScreens.h"
#include "Stage/MeasuredPicture.h"
#include "Stage/ScreenDrawings.h"
#include "Stage/ScreenPresets.h"

namespace Perihelion
{
	/**
	 * A lighting desk's programmer: the values the Director programmed, as the rules let them through
	 * (`CommandRules`), which override playback field by field until their channel is released. It lays itself over
	 * playback's show state and frame; a field it does not hold is playback's.
	 */
	class FProgrammer
	{
	public:
		/**
		 * Holds nothing yet, over a score that plays.
		 */
		explicit FProgrammer(TSharedRef<const IScoreSource> InScore = Score::BuiltIn());

		/**
		 * Goes on over another score with all it holds, from a beat of the one that played to a beat of that one.
		 */
		void PlayOver(TSharedRef<const IScoreSource> Score, double Before, double Now);

		/**
		 * Takes the beats asked about from now on for those that lead up to one,
		 * until told none, so that no picture has come in before it was asked for.
		 */
		void RunUpTo(TOptional<double> Beat);

		/**
		 * Holds the fields of the show's state a command sets.
		 */
		void Program(const FPerihelionShowParameters& Command);

		/**
		 * Holds the channels a command sets on the heads it names. A head whose light it is the first to
		 * hold keeps the gobo it has in among the heads as playback shows them then (`FHeldHead`).
		 */
		void Program(const FPerihelionFixtures& Command, TConstArrayView<FFixtureState> Shown);

		/**
		 * Holds the fields a command sets on the rails and flown battens it names.
		 */
		void Program(const FPerihelionTrusses& Command);

		/**
		 * Holds the fields a command sets on the laser projectors it names.
		 */
		void Program(const FPerihelionLasers& Command);

		/**
		 * Holds the fields a command sets on the strobes it names. Where it sets
		 * their mode, their flashes start at a reading of the devices' clock.
		 */
		void Program(const FPerihelionStrobes& Command, FDeviceSeconds DeviceSeconds);

		/**
		 * Holds the fields a command sets on the stretches of the pixel lines it names. Where it sets their source,
		 * what travels on them starts at a reading of the devices' clock.
		 */
		void Program(const FPerihelionPixelLines& Command, FDeviceSeconds DeviceSeconds);

		/**
		 * Stores the presets a command gives, which every held colour that names one follows.
		 */
		void Store(const FPerihelionColorPresets& Command);

		/**
		 * Removes the presets a command names; what followed one holds the colour it had last as its own.
		 */
		void Remove(const FPerihelionColorPresetRemoval& Command);

		/**
		 * The colour presets.
		 */
		const FColorPresets& ColorPresets() const;

		/**
		 * Holds what a command given at a beat of the show has the LED panels show.
		 */
		void Program(const FPerihelionScreens& Command, double Beat);

		/**
		 * Stores the screen presets a command given at a beat of the show gives, which
		 * every held use that names one shows, its cycles carrying on from where they are.
		 */
		void Store(const FPerihelionScreenPresets& Command, double Beat);

		/**
		 * Removes the screen presets a command names; what showed one holds the layers it had last as its own.
		 */
		void Remove(const FPerihelionScreenPresetRemoval& Command);

		/**
		 * The screen presets.
		 */
		const FScreenPresets& ScreenPresets() const;

		/**
		 * Stores drawings, which every layer that names one shows.
		 */
		void Store(TConstArrayView<FScreenDrawings::FBuilt> Built);

		/**
		 * Removes the drawings a command names; the layers that name one go on showing it.
		 */
		void Remove(const FPerihelionScreenDrawingRemoval& Command);

		/**
		 * The drawings for the screens.
		 */
		const FScreenDrawings& ScreenDrawings() const;

		/**
		 * Every use held on the LED panels, as it was asked for, in their order.
		 */
		TArray<FPerihelionScreenUse> ScreenUses() const;

		/**
		 * The uses of the LED panels held at a beat of the show, as the stage reports them.
		 */
		TArray<FPerihelionScreenUseState> ScreenUsesAt(double Beat) const;

		/**
		 * Lets go of the uses nothing shows any more at a beat of the show, as the desk does while the show moves, so
		 * that a crossing the show has played does not play again when the show begins again.
		 */
		void SettleScreens(double Beat);

		/**
		 * Follows the devices' clock to another moment, so that the held flashes
		 * and runners go on as they were: by how far it was set on, seconds.
		 */
		void OnClockSet(double By);

		/**
		 * Clears every value held on a channel.
		 */
		void Release(EPerihelionChannel Channel);

		/**
		 * Whether any value is held on a channel.
		 */
		bool Holds(EPerihelionChannel Channel) const;

		/**
		 * A state of playback's, its tempo times a rate, with the held fields over it. A clock held past the end of the
		 * score that plays stands at its last act, bar, phrase, beat and second. A state that is not
		 * programmable (`FShowState::bIsProgrammable`) stays as it is, at its own tempo at every rate.
		 */
		FShowState StateOver(FShowState State, double Rate) const;

		/**
		 * Writes a show state that `StateOver` gave into a frame, and where that has the trusses hang, the held ones
		 * over playback's. All else in the frame stays, so that whoever asks for many moments needs one frame for them.
		 */
		void Hang(const FShowState& State, FShowFrame& Frame) const;

		/**
		 * The rig's frame for a show state that `StateOver` gave, with the held trusses and lasers over
		 * playback's and the heads and the screens as playback has them: a head that follows a place aims
		 * there from where its truss hangs, `Hung`, which is where the truss is asked to if that is null,
		 * a head whose gobo wheel waits (`FHeldHead`) shows playback behind the gobo it waits with, and a
		 * held projector's beams follow its held look. Held strobes flash and held pixel lines run on the
		 * devices' clock; playback's play out a flash and run on while the show stands, for as long as it
		 * has stood, seconds. The light of the screens is not in it yet: `LayHeadsAndScreens` measures it.
		 */
		FShowFrame FrameUnderHeads(const FShowState& State, FDeviceSeconds DeviceSeconds, double StoodSeconds, const FHoistMechanics::FHeights* Hung = nullptr) const;

		/**
		 * Lays the held heads and pictures over a frame that `FrameUnderHeads` gave, without measuring their light.
		 */
		void LayHeads(FShowFrame& Frame) const;

		/**
		 * Lays the held heads and pictures over a frame that `FrameUnderHeads` gave, and
		 * measures the light the screens give then. That light is the caller's to keep:
		 * several threads may lay frames at once, each with a `Measured` of its own.
		 */
		void LayHeadsAndScreens(FShowFrame& Frame, FMeasuredPicture& Measured) const;

		/**
		 * Whether a held head's light moves with the show's beat, as a phaser on its dimmer has it.
		 */
		bool DoesLightRun() const;

		/**
		 * Has the held heads' light in a frame run on to a beat, over the frame that `FrameUnderHeads` gave.
		 */
		void RunLight(const FShowFrame& Under, double Beat, FShowFrame& Frame) const;

		/**
		 * Whether a held picture changes from a beat of the show on with no further command.
		 */
		bool DoPicturesRun(double Beat) const;

		/**
		 * The light of the LED panels at a beat, as a frame has it; any thread may ask.
		 */
		using FPictureAt = TFunction<FPanelsLight(double Beat)>;

		/**
		 * The light of the held pictures as they run on from the beat of a show state, over the show's own as it is
		 * there. It holds for as long as the programmer and the state stay as they are.
		 */
		FPictureAt PicturesFrom(const FShowState& State) const;

	private:
		/**
		 * The held pictures at a beat, in the colours of a show state.
		 */
		TArray<FScreenUse> ScreensAt(const FShowState& State, double Beat) const;

		/**
		 * Lets go of the removed drawings that no preset and no held use names any more.
		 */
		void LetGoOfDrawings();

		/**
		 * The colour presets, which belong to no channel and outlive a release.
		 */
		FColorPresets Presets;

		/**
		 * The screen presets, which outlive a release too.
		 */
		FScreenPresets StoredScreens;

		/**
		 * The drawings the screens show, which outlive a release as well.
		 */
		FScreenDrawings Drawings;

		/**
		 * The pictures held on the LED panels.
		 */
		FHeldScreens Screens;

		/**
		 * The show's state held.
		 */
		FPerihelionShowParameters Show;

		/**
		 * Each head's channels held, in `RigLayout::Fixtures()` order.
		 */
		TStaticArray<FHeldHead, FixtureCount> Fixtures;

		/**
		 * Each rail's fields held.
		 */
		TStaticArray<FPerihelionTrussParameters, RailCount> Rails;

		/**
		 * Each flown batten's fields held.
		 */
		TStaticArray<FPerihelionTrussParameters, FlownBattenCount> Flown;

		/**
		 * Each laser projector's look held.
		 */
		TStaticArray<FHeldLaser, LaserProjectorCount> Lasers;

		/**
		 * Each strobe's fields held.
		 */
		TStaticArray<FPerihelionStrobeParameters, StrobeCount> Strobes;

		/**
		 * When each strobe's held flashes started on the devices' clock; read where its mode is held.
		 */
		TStaticArray<FDeviceSeconds, StrobeCount> StrobesStartedAt;

		/**
		 * The fields held of each of the pixel lines' tubes, in the frame's order.
		 */
		TStaticArray<FPerihelionPixelLineParameters, PixelTubeCount> PixelTubes;

		/**
		 * When what travels on each held tube started on the devices' clock; read where its source is held.
		 */
		TStaticArray<FDeviceSeconds, PixelTubeCount> PixelTubesStartedAt;
	};
}
