#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * What one part of the show leaves in the hall's air for the next: the fog of the CO2 jets, the smoke and the
	 * confetti, which sink and drift on through the change and until their devices fire again. A jump clears
	 * it: the hall is then as that moment has it, however it was reached.
	 */
	class FLeftInAir
	{
	public:
		/**
		 * Takes what is in the air as a part ends, with a reading of the devices' clock
		 * of the part to come (`FShowFrame::DeviceSeconds`). Every valve closes there.
		 */
		void Take(const FEffectDevicesState& Devices, FDeviceSeconds DeviceSeconds);

		/**
		 * Follows the devices' clock to another moment: by how far it was set on, seconds.
		 */
		void OnClockSet(double By);

		/**
		 * Clears the air.
		 */
		void Clear();

		/**
		 * The devices at a reading of their clock, with what was left
		 * in the air where they have not fired since.
		 */
		FEffectDevicesState Shown(FEffectDevicesState Devices, FDeviceSeconds DeviceSeconds) const;

	private:
		/**
		 * The devices as the part left them; none where it left nothing.
		 */
		TOptional<FEffectDevicesState> Left;

		/**
		 * The devices' clock then.
		 */
		FDeviceSeconds LeftAt;
	};
}
