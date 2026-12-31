#pragma once

#include "PerihelionScreenPreset.h"
#include "PerihelionScreenUseState.h"
#include "PerihelionScreens.h"
#include "Score/ScoreSource.h"
#include "ScreenUse.h"
#include "Stage/DeskMoment.h"
#include "Stage/HeldScreenLayer.h"
#include "Stage/ScreenPresets.h"

namespace Perihelion
{
	/**
	 * What the programmer holds on the LED panels: pictures, each over the ones before it, with every panel in as many
	 * as are still on their way over one another there. What they show at a beat of the show follows from that beat and
	 * the commands alone, so a jump to a moment and a run to it give one picture.
	 */
	class FHeldScreens
	{
	public:
		/**
		 * Holds nothing yet, over a score whose music the crossings begin by.
		 */
		explicit FHeldScreens(TSharedRef<const IScoreSource> InScore = Score::BuiltIn());

		/**
		 * Goes on over another score, from a beat of the one that played to a beat of that one: a crossing that has
		 * begun carries on from as far as it has come, and one that waits begins where the new music lets it.
		 */
		void PlayOver(TSharedRef<const IScoreSource> Score, double Before, double Now);

		/**
		 * Takes the beats asked about from now on for those that lead up to one, until told none: a crossing that is
		 * counted from one of them stands before it as it does there, where it would else have come in a show ago.
		 */
		void RunUpTo(TOptional<double> Beat);

		/**
		 * Lets go of all it holds.
		 */
		void LetGo();

		/**
		 * Holds the uses of a command, given at a beat of the show, over what is held.
		 */
		void Hold(const FPerihelionScreens& Command, const FScreenPresets& Presets, double Beat);

		/**
		 * Has the uses that show a preset show it as it is now stored, their
		 * cycles carrying on from where they are at a beat of the show.
		 */
		void Follow(const FPerihelionScreenPreset& Stored, double Beat);

		/**
		 * Gives the uses that show a removed preset the layers it had last, as their own.
		 */
		void Harden(const FPerihelionScreenPreset& Removed);

		/**
		 * Gives the colours that follow a removed colour preset the colour it had last, as their own.
		 */
		void Harden(const FPerihelionColorPreset& Removed);

		/**
		 * Lets go of what nothing shows any more at a beat of the show: the
		 * pictures beneath one that has come in whole, which from now on stays so.
		 */
		void Settle(double Beat);

		/**
		 * Whether any panel is held.
		 */
		bool IsHeld() const;

		/**
		 * Every use held, as it was asked for, in their order; good until what is held changes.
		 */
		TArray<const FPerihelionScreenUse*> Uses() const;

		/**
		 * The panels, by their places in `ScreenPanels::All()`, whose picture changes from a beat of the show on: under
		 * a use that runs with it, is on its way in or waits to come.
		 */
		TSet<int32> PanelsChangingFrom(double Beat) const;

		/**
		 * The uses that show at a beat of the show, or wait to, as the stage reports them, in their order.
		 */
		TArray<FPerihelionScreenUseState> StatesAt(double Beat) const;

		/**
		 * The pictures at a moment, in their order, where the screens' own colours are the palette of a layer that has
		 * none, and a layer that shows a drawing finds it by its name.
		 */
		TArray<FScreenUse> At(const FDeskMoment& Moment, const TArray<FLinearColor>& ScreenColors, const FScreenDrawings& Drawings) const;

	private:
		/**
		 * One use held.
		 */
		struct FPicture
		{
			/**
			 * The use as it was asked for.
			 */
			FPerihelionScreenUse Asked;

			/**
			 * Its layers with its overrides on them, the lowest first.
			 */
			TArray<FHeldScreenLayer> Layers;

			/**
			 * The panels it still has.
			 */
			TArray<FScreenUsePanel> Panels;

			/**
			 * The panels it was laid on, by their places in `ScreenPanels::All()`.
			 */
			TArray<int32> LaidOn;

			/**
			 * The beat of the show its crossing is counted from: the one its command came at,
			 * the one another score came in at since, or a later one in a music too short for it.
			 */
			double CountedFrom = 0.0;

			/**
			 * How many beats after that it begins to come in.
			 */
			double Wait = 0.0;

			/**
			 * How far it had come in by then, 0 to 1.
			 */
			double CrossedBefore = 0.0;

			/**
			 * The beat that the beats asked about lead up to, while the desk runs up to one.
			 */
			TOptional<double> RunUpTo;

			/**
			 * Whether it has come in whole.
			 */
			bool bHasComeIn = false;

			/**
			 * How many beats after the one it is counted from a beat
			 * of the music that plays is, 0 up to the music's end.
			 */
			double SinceAt(const FMusic& Music, double Beat) const;

			/**
			 * How many beats after its wait a beat of the music that plays is; under 0 while it waits.
			 */
			double GoneAt(const FMusic& Music, double Beat) const;

			/**
			 * Counts a crossing that the music is too short for from a later beat, with
			 * what it has come in for by then: it goes on when the music begins again.
			 */
			void CountOn(const FMusic& Music, double Beat);

			/**
			 * How far it has come in at a beat of the music that plays, 0 to 1.
			 */
			double CrossedAt(const FMusic& Music, double Beat) const;

			/**
			 * Whether it has a panel.
			 */
			bool Covers(int32 Panel) const;
		};

		/**
		 * A use and the panels on which it still shows, or waits to.
		 */
		struct FShowing
		{
			/**
			 * The use.
			 */
			const FPicture* Picture = nullptr;

			/**
			 * Those panels.
			 */
			TArray<FScreenUsePanel> Panels;

			/**
			 * How far it has come in, 0 to 1.
			 */
			double Crossed = 0.0;
		};

		/**
		 * The uses that show at a beat of the show, or wait to: a panel is in none beneath one that has come in whole.
		 */
		TArray<FShowing> ShowingAt(double Beat) const;

		/**
		 * Holds one use.
		 */
		void Hold(const FPerihelionScreenUse& Use, const FScreenPresets& Presets, double Beat);

		/**
		 * The layers of a stack with a use's overrides on them.
		 */
		static TArray<FHeldScreenLayer> LayersOf(TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Use);

		/**
		 * The score that plays under them.
		 */
		TSharedRef<const IScoreSource> Source;

		/**
		 * The uses, in the order they were asked for.
		 */
		TArray<FPicture> Pictures;
	};
}
