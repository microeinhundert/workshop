#pragma once

#include "CoreMinimal.h"

/**
 * The few names of HLSL that a shader's text uses where the C++ compiles it too (`Shaders/StageConfettiFall.ush`,
 * `Shaders/StageLayer.ush`), each as HLSL means it: such a text is included into a namespace that uses this one.
 */
namespace Perihelion::HlslNames
{
	// NOLINTBEGIN(readability-identifier-naming): every name is HLSL's own, which the text calls it by.

	/**
	 * A whole number without a sign.
	 */
	using uint = uint32;

	/**
	 * Two floats.
	 */
	struct float2
	{
		/**
		 * The first.
		 */
		float x = 0.0f;

		/**
		 * The second.
		 */
		float y = 0.0f;

		/**
		 * Two zeros.
		 */
		float2() = default;

		/**
		 * Two numbers.
		 */
		float2(const double First, const double Second) : x(static_cast<float>(First)), y(static_cast<float>(Second))
		{
		}
	};

	/**
	 * Adds two.
	 */
	inline float2 operator+(const float2& First, const float2& Second)
	{
		return {First.x + Second.x, First.y + Second.y};
	}

	/**
	 * Takes one from another.
	 */
	inline float2 operator-(const float2& First, const float2& Second)
	{
		return {First.x - Second.x, First.y - Second.y};
	}

	/**
	 * Scales one.
	 */
	inline float2 operator*(const double Scale, const float2& Vector)
	{
		return {Scale * Vector.x, Scale * Vector.y};
	}

	/**
	 * How far two point the same way, times both lengths.
	 */
	inline double dot(const float2& First, const float2& Second)
	{
		return First.x * Second.x + First.y * Second.y;
	}

	/**
	 * A vector's length.
	 */
	inline double length(const float2& Vector)
	{
		return FMath::Sqrt(dot(Vector, Vector));
	}

	/**
	 * Three floats.
	 */
	struct float3
	{
		/**
		 * The first.
		 */
		float x = 0.0f;

		/**
		 * The second.
		 */
		float y = 0.0f;

		/**
		 * The third.
		 */
		float z = 0.0f;

		/**
		 * Three zeros.
		 */
		float3() = default;

		/**
		 * Three numbers.
		 */
		float3(const double First, const double Second, const double Third) : x(static_cast<float>(First)), y(static_cast<float>(Second)), z(static_cast<float>(Third))
		{
		}
	};

	/**
	 * Four floats.
	 */
	struct float4
	{
		/**
		 * The first.
		 */
		float x = 0.0f;

		/**
		 * The second.
		 */
		float y = 0.0f;

		/**
		 * The third.
		 */
		float z = 0.0f;

		/**
		 * The fourth.
		 */
		float w = 0.0f;
	};

	/**
	 * Adds two.
	 */
	inline float3 operator+(const float3& First, const float3& Second)
	{
		return {First.x + Second.x, First.y + Second.y, First.z + Second.z};
	}

	/**
	 * Takes one from another.
	 */
	inline float3 operator-(const float3& First, const float3& Second)
	{
		return {First.x - Second.x, First.y - Second.y, First.z - Second.z};
	}

	/**
	 * Scales one.
	 */
	inline float3 operator*(const double Scale, const float3& Vector)
	{
		return {Scale * Vector.x, Scale * Vector.y, Scale * Vector.z};
	}

	/**
	 * How far two point the same way, times both lengths.
	 */
	inline double dot(const float3& First, const float3& Second)
	{
		return First.x * Second.x + First.y * Second.y + First.z * Second.z;
	}

	/**
	 * The vector square to two.
	 */
	inline float3 cross(const float3& First, const float3& Second)
	{
		return {First.y * Second.z - First.z * Second.y, First.z * Second.x - First.x * Second.z, First.x * Second.y - First.y * Second.x};
	}

	/**
	 * A vector at unit length.
	 */
	inline float3 normalize(const float3& Vector)
	{
		return 1.0 / FMath::Sqrt(dot(Vector, Vector)) * Vector;
	}

	/**
	 * A vector a share of the way from one to another.
	 */
	inline float3 lerp(const float3& First, const float3& Second, const double Share)
	{
		return (1.0 - Share) * First + Share * Second;
	}

	/**
	 * A number a share of the way from one to another.
	 */
	inline double lerp(const double First, const double Second, const double Share)
	{
		return First + (Second - First) * Share;
	}

	/**
	 * A number held between 0 and 1.
	 */
	inline double saturate(const double Value)
	{
		return FMath::Clamp(Value, 0.0, 1.0);
	}

	/**
	 * 1 from an edge on, 0 before it.
	 */
	inline double step(const double Edge, const double Value)
	{
		return Value >= Edge ? 1.0 : 0.0;
	}

	/**
	 * The lesser of two.
	 */
	inline double min(const double First, const double Second)
	{
		return FMath::Min(First, Second);
	}

	/**
	 * The greater of two.
	 */
	inline double max(const double First, const double Second)
	{
		return FMath::Max(First, Second);
	}

	/**
	 * A number without its sign.
	 */
	inline double abs(const double Value)
	{
		return FMath::Abs(Value);
	}

	/**
	 * The whole number at or below a number.
	 */
	inline double floor(const double Value)
	{
		return FMath::FloorToDouble(Value);
	}

	/**
	 * What a number has over the whole number at or below it.
	 */
	inline double frac(const double Value)
	{
		return Value - FMath::FloorToDouble(Value);
	}

	/**
	 * A number held between two others.
	 */
	inline double clamp(const double Value, const double Least, const double Most)
	{
		return FMath::Min(FMath::Max(Value, Least), Most);
	}

	/**
	 * 0 at one edge and before it, 1 at the other and past it, eased between them.
	 */
	inline double smoothstep(const double From, const double To, const double Value)
	{
		const double Share = saturate((Value - From) / (To - From));

		return Share * Share * (3.0 - 2.0 * Share);
	}

	/**
	 * The angle of a point, radians, from its place up and across.
	 */
	inline double atan2(const double Up, const double Across)
	{
		return FMath::Atan2(Up, Across);
	}

	/**
	 * A power.
	 */
	inline double pow(const double Base, const double Exponent)
	{
		return FMath::Pow(Base, Exponent);
	}

	/**
	 * A square root.
	 */
	inline double sqrt(const double Value)
	{
		return FMath::Sqrt(Value);
	}

	/**
	 * A sine, of radians.
	 */
	inline double sin(const double Angle)
	{
		return FMath::Sin(Angle);
	}

	/**
	 * A cosine, of radians.
	 */
	inline double cos(const double Angle)
	{
		return FMath::Cos(Angle);
	}

	/**
	 * A power of e.
	 */
	inline double exp(const double Value)
	{
		return FMath::Exp(Value);
	}

	/**
	 * A natural logarithm.
	 */
	inline double log(const double Value)
	{
		return FMath::Loge(Value);
	}

	// NOLINTEND(readability-identifier-naming)
}
