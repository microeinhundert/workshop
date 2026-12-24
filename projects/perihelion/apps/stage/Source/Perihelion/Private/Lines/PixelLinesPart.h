#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "PixelLinesPart.generated.h"

class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class UPointLightComponent;
class UTexture2D;

/**
 * The pixel lines under the hall's roof (`Perihelion::PixelLines`): the tubes' bodies and faces, each an instanced
 * mesh, and the light they throw. A face reads its line's pixels from a texture the part writes, and lights nothing;
 * one long light for a stretch of tubes, as bright and of the colour they have on the mean, lights the crowd, the steel
 * round the line and the haze. Each casts ray-traced shadows and stays out of Lumen's scene, which would drag a
 * runner's light behind it. A dark light is hidden and costs nothing.
 */
UCLASS()
class UPerihelionPixelLinesPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Writes the pixels that changed and lights the stretches by them.
	 */
	void ShowFrame(const Perihelion::FShowFrame& Frame) override;

protected:
	/**
	 * Hangs the tubes and sets up their lights, dark.
	 */
	void Build() override;

private:
	/**
	 * Writes the lines' pixels into the texture the faces read, where they differ from what it holds.
	 */
	void WritePixels(const Perihelion::FShowFrame& Frame);

	/**
	 * The tubes' profiles, with their brackets, their batten and the lead on it.
	 */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Bodies;

	/**
	 * Their diffusers.
	 */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Faces;

	/**
	 * The lights, one for each stretch.
	 */
	UPROPERTY()
	TArray<TObjectPtr<UPointLightComponent>> Lights;

	/**
	 * The pixels as the faces read them.
	 */
	UPROPERTY()
	TObjectPtr<UTexture2D> Pixels;

	/**
	 * The faces' material, which holds the texture; null until the first pixel is lit.
	 */
	UPROPERTY()
	TObjectPtr<UMaterialInstanceDynamic> FaceMaterial;

	/**
	 * What the texture holds.
	 */
	TArray<FFloat16Color> Written;
};
