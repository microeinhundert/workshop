#pragma once

#include "CoreMinimal.h"

#include "LaserBeams.h"
#include "RigLights.h"

/**
 * How the motes near a camera are laid out: the shader's own file, so C++ and HLSL read the same numbers.
 */
namespace Perihelion::StageMoteLayout
{
#include "StageMoteLayout.ush"
}

/**
 * The dust in the hall's air as it shows near a camera: flakes and lint a tenth of a millimetre across and larger, seen
 * where a beam crosses them and nowhere else (`Shaders/StageMotes.ush`). They hang in the haze's own air, as many of
 * them as it is dense, in a block of it that repeats through the hall and that the camera looks into. Positions are
 * metres in the stage plan's frame.
 */
namespace Perihelion::Motes
{
	/**
	 * The motes' mesh: a quad for each at its place in a block a metre wide about the origin. The Generator writes it
	 * with its material.
	 */
	inline constexpr const TCHAR* Mesh = TEXT("SM_AirMotes");

	/**
	 * The motes' material, which places, lights and draws them.
	 */
	inline constexpr const TCHAR* Material = TEXT("M_AirMotes");

	/**
	 * The material's texture that holds the lights the motes hang in, a row each (`FMoteLights`).
	 */
	inline constexpr const TCHAR* LightsParameter = TEXT("Lights");

	/**
	 * How many rows of it hold a light.
	 */
	inline constexpr const TCHAR* LightCountParameter = TEXT("LightCount");

	/**
	 * The middle of the block of air the camera looks into.
	 */
	inline constexpr const TCHAR* MiddleParameter = TEXT("Middle");

	/**
	 * How fast the camera moves, metres a second.
	 */
	inline constexpr const TCHAR* CameraSpeedParameter = TEXT("CameraSpeed");

	/**
	 * The lens: its aperture's radius and the distance it is focused at, metres, and how long its shutter is open,
	 * seconds.
	 */
	inline constexpr const TCHAR* LensParameter = TEXT("Lens");

	/**
	 * How many motes a cubic metre of air holds that are at least a diameter wide, metres, where the haze is as dense
	 * as the motes' mesh has room for.
	 */
	PERIHELION_API double NumberPerCubicMetre(double Diameter);

	/**
	 * The middle of the block of air a camera at a place looks into, by the unit direction it looks in.
	 */
	PERIHELION_API FVector MiddleBefore(const FVector& Camera, const FVector& Looking);

	/**
	 * Whether a moving head's beam crosses the block about a middle.
	 */
	PERIHELION_API bool Crosses(const RigLights::FHeadBeam& Beam, const FVector& Middle);

	/**
	 * Whether a stretch of a laser's light crosses it.
	 */
	PERIHELION_API bool Crosses(const LaserBeams::FBeamLine& Line, const FVector& Middle);

	/**
	 * The lights that cross a block of air, gathered from the parts that shine them, as the motes' material reads them:
	 * each the numbers its beam's own instance holds, so a mote is lit by the beam that is seen.
	 */
	class PERIHELION_API FMoteLights
	{
	public:
		/**
		 * The lights of the block about a middle, none yet.
		 */
		explicit FMoteLights(const FVector& Middle);

		/**
		 * The middle of the block.
		 */
		const FVector& Middle() const;

		/**
		 * Takes a moving head's beam that shines where it crosses the block, by the numbers its instance holds
		 * (`RigLights::BeamDataFloats`).
		 */
		void Take(const RigLights::FHeadBeam& Beam, TConstArrayView<float> Data);

		/**
		 * Takes a stretch of a laser's light where it crosses the block, by the numbers its instance holds
		 * (`LaserBeams::InstanceDataFloats`).
		 */
		void Take(const LaserBeams::FBeamLine& Line, TConstArrayView<float> Data);

		/**
		 * How many lights the motes are held against: every one taken, or the strongest there is room for.
		 */
		int32 Num() const;

		/**
		 * The rows of the material's texture, `StageMoteLayout::MoteLightTexels` texels each and as many rows as there
		 * is room for, the strongest light first and the rows past the last light black.
		 */
		TArray<FVector4f> Texels() const;

	private:
		/**
		 * How many numbers a row holds.
		 */
		static constexpr int32 RowFloats = StageMoteLayout::MoteLightTexels * 4;

		/**
		 * A light and how strong it is.
		 */
		struct FTaken
		{
			/**
			 * The light at the block, over an area: what the strongest are found by.
			 */
			double Strength = 0.0;

			/**
			 * Its row.
			 */
			TStaticArray<float, RowFloats> Row = TStaticArray<float, RowFloats>(InPlace, 0.0f);
		};

		/**
		 * Takes a light with its row, unless it is dark.
		 */
		void Take(double Strength, TConstArrayView<float> Data, bool bIsLaser);

		/**
		 * The middle of the block.
		 */
		FVector Centre;

		/**
		 * The lights taken.
		 */
		TArray<FTaken> Taken;
	};
}
