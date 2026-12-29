#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

class UMaterialParameterCollection;
class UWorld;

/**
 * The plumes that stand in the air, where a beam's material reads them: the parameter collection `MPC_Plumes`,
 * which the effects part writes with every frame that moves a plume. A beam that crosses a CO2 jet's fog brightens
 * there, since the plume scatters far more of its light than the haze does. A flame unit leaves no plume: the gas
 * flame of the maker's film burns without smoke (projects/perihelion/docs/research/effect-devices.md). This header
 * is the block's one description; `Shaders/StagePlumes.ush` reads it back, and the editor module's
 * `Effects/PlumeExpressions.h` wires it into a material.
 *
 * The collection holds one scalar, `Count`, and `Capacity` × `VectorsPerPlume` vectors named `Plume<plume>_<vector>`,
 * from `Plume0_0`. The plumes that show come first, `Count` of them; the vectors after them are stale and not to be
 * read. A plume's vectors, in the stage plan's metres (x across, y up, z toward the audience):
 *
 * | Vector | x, y, z                 | w                    |
 * | ------ | ----------------------- | -------------------- |
 * | 0      | `StemBase`              | `StemRadius`         |
 * | 1      | `StemSpread`, `StemLength`, `StemExtinction` | `StallLength` |
 * | 2      | `CapCentre`             | `CapRadius`          |
 * | 3      | `CapHalfHeight`, `CapExtinction`, `Albedo`   | `Anisotropy`  |
 */
namespace Perihelion::PlumeBlock
{
	/**
	 * A plume as a beam's material lights it: a stem that stands straight up on its nozzle and a cap
	 * over it. A radius here is where the density across has fallen to e⁻² of the axis's, two standard
	 * deviations of the Gaussian it follows. A shape that is not there has an extinction of 0.
	 */
	struct FPlume
	{
		/**
		 * The stem's foot on its axis, which rises off the nozzle once the valve has closed.
		 */
		FVector StemBase = FVector::ZeroVector;

		/**
		 * The stem's radius at its foot, metres.
		 */
		double StemRadius = 0.0;

		/**
		 * How much the stem's radius grows for each metre up: at h metres
		 * over the foot it is R(h) = `StemRadius` + `StemSpread` · h.
		 */
		double StemSpread = 0.0;

		/**
		 * How tall the stem is, metres.
		 */
		double StemLength = 0.0;

		/**
		 * The stem's extinction on its axis at its foot, per metre. At h metres up and r off
		 * the axis it is `StemExtinction` · (`StemRadius` / R(h))² / (1 - h / `StallLength`)
		 * · exp(-2 r² / R(h)²): the snow that crosses each height a second is the same, so
		 * its density falls as the column widens and rises as the air slows it.
		 */
		double StemExtinction = 0.0;

		/**
		 * The height over the foot at which the air would have stopped the column, metres; the stem ends below it.
		 */
		double StallLength = 0.0;

		/**
		 * The middle of the cap: the head that mushrooms over the stem
		 * while the valve is open, then the cloud that hangs and sinks.
		 */
		FVector CapCentre = FVector::ZeroVector;

		/**
		 * The cap's radius across, metres.
		 */
		double CapRadius = 0.0;

		/**
		 * The cap's half height, metres: the radius up and down.
		 */
		double CapHalfHeight = 0.0;

		/**
		 * The cap's extinction at its middle, per metre. At a point x across, y up and z toward the audience
		 * of it, it is `CapExtinction` · exp(-2 ((x² + z²) / `CapRadius`² + y² / `CapHalfHeight`²)).
		 */
		double CapExtinction = 0.0;

		/**
		 * The share of the light it stops that the plume scatters on, 0 to 1.
		 */
		double Albedo = 0.0;

		/**
		 * How far forward it scatters, Henyey and Greenstein's g.
		 */
		double Anisotropy = 0.0;
	};

	/**
	 * What scatters light in a jet's fog. Dry ice and water absorb nearly nothing of the visible,
	 * so the fog scatters all it stops; grains and droplets a few micrometres across throw light
	 * forward, between ice crystals' g of 0.75 to 0.8 and a cloud's 0.85, taken as an estimate.
	 */
	inline constexpr double FogAlbedo = 1.0;
	inline constexpr double FogAnisotropy = 0.8;

	/**
	 * How many plumes the block can hold: one over each CO2 jet.
	 */
	inline constexpr int32 Capacity = JetCount;

	/**
	 * How many vectors hold a plume.
	 */
	inline constexpr int32 VectorsPerPlume = 4;

	/**
	 * The block as the collection holds it.
	 */
	struct FBlock
	{
		/**
		 * How many plumes show, from the first.
		 */
		int32 Count = 0;

		/**
		 * The plumes' vectors, `VectorsPerPlume` each, zeros past the last plume that shows.
		 */
		TStaticArray<FVector4f, Capacity * VectorsPerPlume> Vectors = TStaticArray<FVector4f, Capacity * VectorsPerPlume>(InPlace, FVector4f::Zero());
	};

	/**
	 * A jet's plume at its shot's moment, from its outlet (metres in the stage plan):
	 * the puffs its system draws (`Co2Plume`), gathered into a stem and a cap that hold
	 * their snow. Nothing before the jet has fired and once its fog has thinned away.
	 */
	PERIHELION_API TOptional<FPlume> JetPlumeAt(const FDeviceShot& Shot, const FVector& Outlet);

	/**
	 * The block of the devices' plumes, the jets' in their order from their outlets (metres in the stage plan).
	 */
	PERIHELION_API FBlock BlockOf(const FEffectDevicesState& Devices, TConstArrayView<FVector> JetOutlets);

	/**
	 * The collection the Generator writes.
	 */
	inline constexpr const TCHAR* Collection = TEXT("MPC_Plumes");

	/**
	 * The collection's scalar that holds how many plumes show.
	 */
	inline constexpr const TCHAR* Count = TEXT("Count");

	/**
	 * The name of a plume's vector in the collection, `Plume<plume>_<vector>`.
	 */
	PERIHELION_API FString VectorName(int32 Plume, int32 Vector);

	/**
	 * The collection, to find once and keep in a property; null, with an
	 * error naming the asset, where the Generator has not written it.
	 */
	PERIHELION_API UMaterialParameterCollection* FindCollection();

	/**
	 * Writes a block into a world's instance of the collection: the
	 * count and the vectors of the plumes that show, by names made once.
	 */
	PERIHELION_API void Write(const UWorld& World, const UMaterialParameterCollection& Plumes, const FBlock& Block);
}
