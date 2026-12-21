#include "Effects/ParticleExpressions.h"

#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionDepthFade.h"
#include "Materials/MaterialExpressionNoise.h"
#include "Materials/MaterialExpressionParticleColor.h"
#include "Materials/MaterialExpressionParticlePositionWS.h"
#include "Materials/MaterialExpressionParticleRadius.h"
#include "Materials/MaterialExpressionParticleRandom.h"
#include "Materials/MaterialExpressionParticleSize.h"

namespace Perihelion::ParticleExpressions
{
	namespace
	{
		template <typename TExpression> TExpression& Create(FMaterialGraph& Graph)
		{
			return *CastChecked<TExpression>(UMaterialEditingLibrary::CreateMaterialExpression(&Graph.GetMaterial(), TExpression::StaticClass()));
		}

		template <typename TExpression> FGraphValue Read(FMaterialGraph& Graph)
		{
			return {&Graph, &Create<TExpression>(Graph)};
		}

		void Feed(FExpressionInput& Input, const FGraphValue& Value)
		{
			Input.Connect(Value.Output, Value.Expression);
		}
	}

	FGraphValue Color(FMaterialGraph& Graph)
	{
		return Read<UMaterialExpressionParticleColor>(Graph);
	}

	FGraphValue Position(FMaterialGraph& Graph)
	{
		return Read<UMaterialExpressionParticlePositionWS>(Graph);
	}

	FGraphValue Radius(FMaterialGraph& Graph)
	{
		return Read<UMaterialExpressionParticleRadius>(Graph);
	}

	FGraphValue Size(FMaterialGraph& Graph)
	{
		return Read<UMaterialExpressionParticleSize>(Graph);
	}

	FGraphValue Random(FMaterialGraph& Graph)
	{
		return Read<UMaterialExpressionParticleRandom>(Graph);
	}

	FGraphValue DepthFade(FMaterialGraph& Graph, const FGraphValue& Opacity, const float DistanceCentimetres)
	{
		UMaterialExpressionDepthFade& Expression = Create<UMaterialExpressionDepthFade>(Graph);
		Feed(Expression.InOpacity, Opacity);
		Expression.FadeDistanceDefault = DistanceCentimetres;

		return {&Graph, &Expression};
	}

	FGraphValue Noise(FMaterialGraph& Graph, const FGraphValue& Point, const float Scale, const int32 Octaves)
	{
		UMaterialExpressionNoise& Expression = Create<UMaterialExpressionNoise>(Graph);
		Feed(Expression.Position, Point);
		Expression.Scale = Scale;
		Expression.Levels = Octaves;
		Expression.OutputMin = 0.0f;
		Expression.OutputMax = 1.0f;

		return {&Graph, &Expression};
	}
}
