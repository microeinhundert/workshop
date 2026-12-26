#pragma once

#include "PerihelionColorPhaser.h"
#include "PerihelionColorPreset.h"

namespace Perihelion
{
	/**
	 * What becomes of the colours' phasers as a preset is removed. The heads of an entry share one phaser, and so do
	 * the copies of what the programmer holds that look ahead on other threads. So a phaser is never written once it is
	 * held: whoever follows the preset gets a copy with its last colour, the same copy for all who shared the phaser.
	 */
	class FHardenedPhasers
	{
	public:
		/**
		 * The phasers without a preset.
		 */
		explicit FHardenedPhasers(const FPerihelionColorPreset& InRemoved);

		/**
		 * The preset, with the colour it had last.
		 */
		const FPerihelionColorPreset& Removed() const;

		/**
		 * What a phaser is without it: the phaser itself where no step of it follows the preset.
		 */
		TSharedPtr<const FPerihelionColorPhaser> Of(const TSharedPtr<const FPerihelionColorPhaser>& Phaser);

	private:
		/**
		 * The preset.
		 */
		FPerihelionColorPreset Preset;

		/**
		 * What the phasers asked for so far became.
		 */
		TMap<TSharedPtr<const FPerihelionColorPhaser>, TSharedPtr<const FPerihelionColorPhaser>> Asked;
	};
}
