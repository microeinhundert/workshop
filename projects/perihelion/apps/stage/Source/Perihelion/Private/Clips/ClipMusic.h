#pragma once

#include "Containers/Array.h"
#include "Templates/SharedPointer.h"

#include "Clips/LaneTimes.h"
#include "Clips/PaletteChange.h"
#include "ShowFrame.h"
#include "Stage/ColorPresets.h"
#include "Stage/PhaserClock.h"

namespace Perihelion
{
	class FMeasuredMusic;

	/**
	 * What the values of a Clip are read at.
	 */
	struct FClipReading
	{
		/**
		 * What its phasers stand by.
		 */
		FPhaserClock Clock;

		/**
		 * The seconds on its clock, by which what has a speed
		 * in seconds runs, such as a runner (**clip-clock**).
		 */
		double SinceStart = 0.0;

		/**
		 * How long a beat lasts at that one, seconds.
		 */
		double BeatSeconds = 0.0;

		/**
		 * The share of its light it shows.
		 */
		double Gain = 1.0;

		/**
		 * The palette, which whoever gave the reading keeps.
		 */
		const FShowPalette* Palette = nullptr;
	};

	/**
	 * What the Clips of a Score play by, whatever it is they show: what was measured of the music they
	 * lie over, the colours they name and the palettes of the Acts. It knows beats and no Show. The words
	 * in bold name the rules of `projects/perihelion/packages/score/SPECIFICATION.md`.
	 */
	class FClipMusic
	{
	public:
		/**
		 * A music with the colours a Score brings and its palettes,
		 * the first from beat 0 and each after the one before it.
		 */
		FClipMusic(TSharedRef<const FMeasuredMusic> InMusic, FColorPresets InColors, TArray<FPaletteChange> InPalettes);

		/**
		 * What a Clip is read at on a beat, which may lie past its end.
		 */
		FClipReading ReadingOf(const FStandingClip& Clip, double Beat) const;

		/**
		 * The palette at a beat.
		 */
		const FShowPalette& PaletteAt(double Beat) const;

		/**
		 * The colours that the Clips name.
		 */
		const FColorPresets& Colors() const;

	private:
		/**
		 * The share of its light a Clip shows at a beat (**strike**, **energy**).
		 */
		double GainOf(const FClipTiming& Clip, double Beat) const;

		/**
		 * What the phasers of a Clip stand by at a beat (**clip-clock**, **step**).
		 */
		FPhaserClock ClockOf(const FClipTiming& Clip, double Beat) const;

		/**
		 * What was measured of the music.
		 */
		TSharedRef<const FMeasuredMusic> Music;

		/**
		 * The colours.
		 */
		FColorPresets NamedColors;

		/**
		 * The palettes.
		 */
		TArray<FPaletteChange> Palettes;
	};
}
