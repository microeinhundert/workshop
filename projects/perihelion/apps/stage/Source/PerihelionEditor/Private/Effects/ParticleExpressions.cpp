#include "Effects/ParticleExpressions.h"

#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionDepthFade.h"
#include "Materials/MaterialExpressionParticleColor.h"
#include "Materials/MaterialExpressionParticleRandom.h"
#include "Materials/MaterialExpressionParticleSize.h"
#include "Materials/MaterialExpressionParticleSpeed.h"

namespace Perihelion::ParticleExpressions
{
	namespace
	{
		/**
		 * Creates an expression of a class inside the graph's material.
		 */
		template <typename TExpression> TExpression& Create(FMaterialGraph& Graph)
		{
			return *CastChecked<TExpression>(UMaterialEditingLibrary::CreateMaterialExpression(&Graph.GetMaterial(), TExpression::StaticClass()));
		}

		/**
		 * The value of an expression that reads the particle and takes no input, its first output.
		 */
		template <typename TExpression> FGraphValue Read(FMaterialGraph& Graph)
		{
			return {&Graph, &Create<TExpression>(Graph)};
		}

		/**
		 * Wires a value into an expression's input.
		 */
		void Feed(FExpressionInput& Input, const FGraphValue& Value)
		{
			Input.Connect(Value.Output, Value.Expression);
		}
	}

	FGraphValue Color(FMaterialGraph& Graph)
	{
		return Read<UMaterialExpressionParticleColor>(Graph);
	}

	FGraphValue Size(FMaterialGraph& Graph)
	{
		return Read<UMaterialExpressionParticleSize>(Graph);
	}

	FGraphValue Speed(FMaterialGraph& Graph)
	{
		return Read<UMaterialExpressionParticleSpeed>(Graph);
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
}
