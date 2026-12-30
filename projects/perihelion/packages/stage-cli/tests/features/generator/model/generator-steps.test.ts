import { assert, describe, it } from '@effect/vitest';

import { registeredSteps } from '#src/features/generator/model/generator-steps.ts';

describe('The steps registered with the Generator', () => {
  it.each([
    { form: 'at the start of a line', source: 'PERIHELION_GENERATOR_STEP(Hall, Perihelion::StepOrder::Meshes)\n{' },
    { form: 'with the steps it needs', source: 'PERIHELION_GENERATOR_STEP(Hall, Perihelion::StepOrder::Meshes, Materials, Textures)\n{' },
    { form: 'indented by a tab', source: 'namespace\n{\n\tPERIHELION_GENERATOR_STEP(Hall, Perihelion::StepOrder::Meshes)\n\t{' },
    { form: 'indented by spaces', source: '    PERIHELION_GENERATOR_STEP(Hall, Perihelion::StepOrder::Meshes)\n{' },
    { form: 'over several lines', source: 'PERIHELION_GENERATOR_STEP(\n\tHall,\n\tPerihelion::StepOrder::Meshes)\n{' },
    { form: 'with a comment behind it', source: 'PERIHELION_GENERATOR_STEP(Hall, Perihelion::StepOrder::Meshes) // The floor.\n{' },
    { form: 'with its brace on the line', source: 'PERIHELION_GENERATOR_STEP(Hall, Perihelion::StepOrder::Meshes) {' },
    { form: 'in a file with carriage returns', source: '#include "Kernel/GeneratorStep.h"\r\n\r\nPERIHELION_GENERATOR_STEP(Hall, Perihelion::StepOrder::Meshes)\r\n{' },
  ])('hold a step registered $form', ({ source }) => {
    assert.deepStrictEqual(registeredSteps([source]), ['Hall']);
  });

  it.each([
    { source: ' *     PERIHELION_GENERATOR_STEP(Hall, Perihelion::StepOrder::Meshes)', where: 'a doc comment' },
    { source: '\t// PERIHELION_GENERATOR_STEP(Hall, Perihelion::StepOrder::Meshes)', where: 'a comment on one line' },
    { source: '#define PERIHELION_GENERATOR_STEP(StepName, StepOrder, ...) \\', where: 'the definition of the macro' },
    { source: 'TEXT("among its needs (PERIHELION_GENERATOR_STEP).")', where: 'a text' },
  ])('hold none for the macro named in $where', ({ source }) => {
    assert.deepStrictEqual(registeredSteps([source]), []);
  });

  it('are in the order of their names over all the sources', () => {
    const map = 'PERIHELION_GENERATOR_STEP(StageMap, Perihelion::StepOrder::Map)\n';
    const targets = 'PERIHELION_GENERATOR_STEP(SmokeTargets, Perihelion::StepOrder::Targets)\n\nPERIHELION_GENERATOR_STEP(Hall, Perihelion::StepOrder::Meshes)\n';

    assert.deepStrictEqual(registeredSteps([map, targets]), ['Hall', 'SmokeTargets', 'StageMap']);
  });
});
