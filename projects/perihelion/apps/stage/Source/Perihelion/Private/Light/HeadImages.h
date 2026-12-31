#pragma once

#include "CoreMinimal.h"
#include "UObject/Object.h"

#include "CanvasMips.h"

#include "HeadImages.generated.h"

class UActorComponent;
class UMaterialInstanceDynamic;
class UTextureRenderTarget2D;

namespace Perihelion
{
	class FImageTiles;
}

/**
 * The images the rig's heads throw, drawn: the atlas, a tile for each image (`FImageTiles`), drawn only
 * in a frame in which the tile took another, and for every tile the light function that projects it.
 * The engine's light function atlas holds a slot for every tile (`FixtureOptics::LightFunctionSlots`,
 * in `Config/DefaultEngine.ini`), and an error in the log names a frame in which it would not.
 */
UCLASS()
class UPerihelionHeadImages : public UObject
{
	GENERATED_BODY()

public:
	/**
	 * Whether an owner's world draws images: a game's that renders.
	 */
	static bool CanDraw(const UActorComponent& Owner);

	/**
	 * The images of an owner whose world draws them, none drawn yet; null,
	 * with a warning, where the Generator has not written their materials.
	 */
	static UPerihelionHeadImages* MakeFor(UActorComponent& Owner);

	/**
	 * Draws the images and sets the blurs that changed since the tiles last settled.
	 */
	void Draw(const Perihelion::FImageTiles& Tiles);

	/**
	 * Builds the atlas's mips once more in a frame after its draw, which a frozen moment draws once: for every tick.
	 */
	void BuildMips();

	/**
	 * The atlas the tiles are in.
	 */
	UTextureRenderTarget2D& Atlas() const
	{
		return *Images;
	}

	/**
	 * The light function that projects a tile.
	 */
	UMaterialInstanceDynamic& Projection(const int32 Tile) const
	{
		return *LightFunctions[Tile];
	}

private:
	/**
	 * Logs an error, once, in a frame whose projected tiles outnumber the engine's light function atlas's slots: the
	 * engine then lights the lights past its last slot unshaped, and says so nowhere in the log.
	 */
	void GuardLightFunctionSlots(const Perihelion::FImageTiles& Tiles);

	/**
	 * Draws the tiles whose images changed into the atlas, and its mips.
	 */
	void DrawTiles(const Perihelion::FImageTiles& Tiles);

	/**
	 * The images' atlas.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UTextureRenderTarget2D> Images;

	/**
	 * The instance of the image material that draws each tile of the atlas.
	 */
	UPROPERTY(Transient)
	TArray<TObjectPtr<UMaterialInstanceDynamic>> ImageMaterials;

	/**
	 * The instance of the light function that projects each tile of the atlas.
	 */
	UPROPERTY(Transient)
	TArray<TObjectPtr<UMaterialInstanceDynamic>> LightFunctions;

	/**
	 * When the atlas's mips are built again after a draw: in a frame after it, from
	 * the tick (`CanvasMips`), since built in the frame of the draw they read black.
	 */
	Perihelion::CanvasMips::FSchedule ImageMips;

	/**
	 * Whether it has logged that the engine's light function atlas has too few slots, which it does once.
	 */
	bool bSaidSlotsShort = false;
};
