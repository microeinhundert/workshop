#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * A reading of the rig's devices' own clock, seconds (`FShowFrame::DeviceSeconds`). The show has seconds
	 * of its own, which stand while the desk holds as the devices run on, so neither stands in for the other:
	 * a reading comes from a plain number only where that is said, and gives one back only by its name.
	 */
	struct FDeviceSeconds
	{
		/**
		 * The seconds.
		 */
		double Value = 0.0;

		/**
		 * The clock's start.
		 */
		constexpr FDeviceSeconds() = default;

		/**
		 * The reading of so many seconds.
		 */
		constexpr explicit FDeviceSeconds(const double Seconds) : Value(Seconds)
		{
		}

		/**
		 * The reading a span later, seconds.
		 */
		constexpr FDeviceSeconds operator+(const double Span) const
		{
			return FDeviceSeconds(Value + Span);
		}

		/**
		 * The reading a span earlier, seconds.
		 */
		constexpr FDeviceSeconds operator-(const double Span) const
		{
			return FDeviceSeconds(Value - Span);
		}

		/**
		 * The span from another reading to this one, seconds.
		 */
		constexpr double operator-(const FDeviceSeconds Other) const
		{
			return Value - Other.Value;
		}

		/**
		 * Runs on by a span, seconds.
		 */
		constexpr FDeviceSeconds& operator+=(const double Span)
		{
			Value += Span;

			return *this;
		}

		/**
		 * Whether two are the same reading.
		 */
		constexpr bool operator==(const FDeviceSeconds& Other) const = default;
	};
}
