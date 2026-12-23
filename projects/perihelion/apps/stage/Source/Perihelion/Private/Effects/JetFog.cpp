#include "JetFog.h"

#include "Materials/MaterialInstanceDynamic.h"

namespace Perihelion::JetFog
{
	namespace
	{
		/**
		 * The names of every head's vectors, in their order.
		 */
		TArray<FName> LightNames()
		{
			TArray<FName> Names;

			for (int32 Index = 0; Index < JetLights::Capacity * VectorsPerLight; ++Index)
			{
				Names.Add(FName(LightName(Index)));
			}

			return Names;
		}
	}

	FString LightName(const int32 Index)
	{
		return FString::Printf(TEXT("Light%d_%d"), Index / VectorsPerLight, Index % VectorsPerLight);
	}

	void Light(UMaterialInstanceDynamic& Fog, const TConstArrayView<JetLights::FJetLight> Lights)
	{
		static const TArray<FName> Names = LightNames();
		check(Lights.Num() <= JetLights::Capacity);
		Fog.SetScalarParameterValue(LightCountParameter, static_cast<float>(Lights.Num()));

		for (int32 Index = 0; Index < Lights.Num(); ++Index)
		{
			const JetLights::FJetLight& Head = Lights[Index];
			const FVector4f Apex(FVector4(Head.Beam.Apex, Head.Beam.TanHalfAngle));
			const FVector4f Axis(FVector4(Head.Beam.Axis, Head.FlatShare));
			const int32 First = Index * VectorsPerLight;
			Fog.SetVectorParameterValue(Names[First], FLinearColor(Apex));
			Fog.SetVectorParameterValue(Names[First + 1], FLinearColor(Axis));
			Fog.SetVectorParameterValue(Names[First + 2], Head.Candelas.CopyWithNewOpacity(static_cast<float>(Head.Image.FocusMetres)));
			Fog.SetVectorParameterValue(Names[First + 3], FLinearColor(FVector4f(FVector4(Head.Image.Right, Head.Image.Tile))));
			Fog.SetVectorParameterValue(Names[First + 4], FLinearColor(static_cast<float>(Head.Image.FrostShare), static_cast<float>(Head.Image.FrostSpread), static_cast<float>(Head.Passes), 0.0f));
		}
	}
}
