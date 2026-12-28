#pragma once

#include "Containers/StaticArray.h"

#include "PerihelionScreenLayer.h"
#include "PerihelionScreenOverride.h"
#include "ScreenContent.h"
#include "Stage/DeskMoment.h"
#include "Stage/HeldCount.h"
#include "Stage/HeldDrawingElement.h"
#include "Stage/HeldNumber.h"
#include "Stage/HeldScreenEffect.h"
#include "Stage/ScreenDrawings.h"

namespace Perihelion
{
	/**
	 * One layer the programmer has on the screens, over its generator's own defaults: each number a value, a phaser or
	 * a swing.
	 */
	class FHeldScreenLayer
	{
	public:
		/**
		 * Reads a layer with what a use's overrides of its name change in it.
		 */
		FHeldScreenLayer(const FPerihelionScreenLayer& Layer, TConstArrayView<FPerihelionScreenOverride> Overrides);

		/**
		 * Carries on, at a beat of the show, from where the cycles of the one of its name and generator are in a stack
		 * it takes the place of; where there is none its cycles run on the show's clock.
		 */
		void CarryOnFrom(TConstArrayView<FHeldScreenLayer> Before, double Beat);

		/**
		 * Gives its colours that follow a removed preset the colour it had last, as their own.
		 */
		void Harden(const FPerihelionColorPreset& Removed);

		/**
		 * Whether it changes with the show's beat.
		 */
		bool IsRunning() const;

		/**
		 * The layer at a moment, where the screens' own colours are its palette unless it has one, and its drawing is
		 * the one stored under the name it gives.
		 */
		FScreenLayer At(const FDeskMoment& Moment, const TArray<FLinearColor>& ScreenColors, const FScreenDrawings& Drawings) const;

	private:
		/**
		 * A layer of a generator as it is before anything is laid over it.
		 */
		explicit FHeldScreenLayer(EScreenGenerator Generator);

		/**
		 * How many channels of numbers it has.
		 */
		static constexpr int32 NumberCount = 22;

		/**
		 * How many channels of whole numbers.
		 */
		static constexpr int32 CountCount = 5;

		/**
		 * Lays parameters over what is held; one left out keeps it.
		 */
		void Hold(const FPerihelionScreenLayerParameters& Asked);

		/**
		 * Lays the parameters of its drawing over what is held.
		 */
		void HoldDrawing(const FPerihelionScreenLayerParameters& Asked);

		/**
		 * Takes a mask where that names a drawing, and has it run in this layer's cycle.
		 */
		void TakeMask(FHeldScreenLayer&& Masking);

		/**
		 * Carries on, at a beat of the show, from where the effects of another are.
		 */
		void CarryEffectsFrom(const FHeldScreenLayer& Other, double Beat);

		/**
		 * Whether its own cycle shows: that of a drawing only runs a light along the lines.
		 */
		bool DoesCycleShow() const;

		/**
		 * What it changes on single elements of its drawing at a moment, where so much of the drawing's lines is drawn.
		 */
		TArray<FScreenDrawingElement> ElementsAt(const FDeskMoment& Moment, double Drawn) const;

		/**
		 * Its drawing at a moment: where it is and how it shows.
		 */
		FScreenDrawingMoment DrawingAt(const FDeskMoment& Moment) const;

		/**
		 * Its drawing at each picture before that an echo lays over it at a moment, as its effects are there. Empty
		 * where nothing of the drawing moves.
		 */
		TArray<FScreenDrawingMoment> DrawingBefore(const FDeskMoment& Moment, TConstArrayView<FScreenEffect> EffectsNow) const;

		/**
		 * The layer with what runs through no phaser.
		 */
		FScreenLayer Plain;

		/**
		 * The colours; none for the screens' own.
		 */
		TArray<FPerihelionColor> Palette;

		/**
		 * The channels of numbers, in the order of the table in the source file.
		 */
		TStaticArray<FHeldNumber, NumberCount> Numbers;

		/**
		 * The channels of whole numbers, in the order of theirs.
		 */
		TStaticArray<FHeldCount, CountCount> Counts;

		/**
		 * The effects, in the order they work.
		 */
		TArray<FHeldScreenEffect> Effects;

		/**
		 * The name of its drawing, empty for a layer of another generator.
		 */
		FString Drawing;

		/**
		 * What it changes on single elements of that.
		 */
		TArray<FHeldDrawingElement> Elements;

		/**
		 * The drawing that masks it, held as a layer that shows one is, or none.
		 */
		TArray<FHeldScreenLayer> Mask;

		/**
		 * How far its cycle runs ahead of the show's clock, cycles, beside its phase.
		 */
		double Ahead = 0.0;
	};
}
