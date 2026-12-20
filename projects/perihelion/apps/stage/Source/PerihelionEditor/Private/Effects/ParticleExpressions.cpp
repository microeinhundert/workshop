#include "Effects/ParticleExpressions.h"

#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionDepthFade.h"
#include "Materials/MaterialExpressionDotProduct.h"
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

		void Feed(FExpressionInput& Input, const FMaterialValue Value)
		{
			Value.Expression->ConnectExpression(&Input, Value.Output);
		}
	}

	FMaterialValue Color(FMaterialGraph& Graph)
	{
		return {&Create<UMaterialExpressionParticleColor>(Graph)};
	}

	FMaterialValue Position(FMaterialGraph& Graph)
	{
		return {&Create<UMaterialExpressionParticlePositionWS>(Graph)};
	}

	FMaterialValue Radius(FMaterialGraph& Graph)
	{
		return {&Create<UMaterialExpressionParticleRadius>(Graph)};
	}

	FMaterialValue Size(FMaterialGraph& Graph)
	{
		return {&Create<UMaterialExpressionParticleSize>(Graph)};
	}

	FMaterialValue Random(FMaterialGraph& Graph)
	{
		return {&Create<UMaterialExpressionParticleRandom>(Graph)};
	}

	FMaterialValue DepthFade(FMaterialGraph& Graph, const FMaterialValue Opacity, const float DistanceCentimetres)
	{
		UMaterialExpressionDepthFade& Expression = Create<UMaterialExpressionDepthFade>(Graph);
		Feed(Expression.InOpacity, Opacity);
		Expression.FadeDistanceDefault = DistanceCentimetres;

		return {&Expression};
	}

	FMaterialValue Noise(FMaterialGraph& Graph, const FMaterialValue Point, const float Scale, const int32 Octaves)
	{
		UMaterialExpressionNoise& Expression = Create<UMaterialExpressionNoise>(Graph);
		Feed(Expression.Position, Point);
		Expression.Scale = Scale;
		Expression.Levels = Octaves;
		Expression.OutputMin = 0.0f;
		Expression.OutputMax = 1.0f;

		return {&Expression};
	}

	FMaterialValue Dot(FMaterialGraph& Graph, const FMaterialValue A, const FMaterialValue B)
	{
		UMaterialExpressionDotProduct& Expression = Create<UMaterialExpressionDotProduct>(Graph);
		Feed(Expression.A, A);
		Feed(Expression.B, B);

		return {&Expression};
	}
}
