#pragma once

#include "Components/PrimitiveComponent.h"
#include "CoreMinimal.h"

#include "ConfettiComponent.generated.h"

class UMaterialInterface;

namespace Perihelion
{
	struct FConfettiDraw;
}

/**
 * The confetti as the renderer sees it: one primitive as large as the hall's air whose triangles are the pieces the
 * confetti's pass found in the picture. It is lit, shadowed, fogged and blurred as everything solid is and stays out of
 * the ray-traced scene, so no light ends on a piece of paper; the shadows of the pieces near the lens are cast beside
 * it (`UPerihelionConfettiShadowComponent`).
 */
UCLASS()
class UPerihelionConfettiComponent : public UPrimitiveComponent
{
	GENERATED_BODY()

public:
	/**
	 * Makes it light's alone: no collision, no shadow, in neither the distance fields, Lumen's scene nor the ray-traced
	 * one.
	 */
	UPerihelionConfettiComponent();

	/**
	 * Takes what it draws and with which material.
	 */
	void Show(const TSharedRef<Perihelion::FConfettiDraw, ESPMode::ThreadSafe>& NewDraw, UMaterialInterface& NewMaterial);

	/**
	 * Its proxy on the rendering thread; none until it is shown something.
	 */
	FPrimitiveSceneProxy* CreateSceneProxy() override;

	/**
	 * The hall's air over the ground the pieces come down on.
	 */
	FBoxSphereBounds CalcBounds(const FTransform& LocalToWorld) const override;

	/**
	 * Names its material.
	 */
	void GetUsedMaterials(TArray<UMaterialInterface*>& Materials, bool bShouldGetDebugMaterials) const override;

private:
	/**
	 * The pieces' material.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UMaterialInterface> Material;

	/**
	 * What the pass leaves for the draw.
	 */
	TSharedPtr<Perihelion::FConfettiDraw, ESPMode::ThreadSafe> Draw;
};
