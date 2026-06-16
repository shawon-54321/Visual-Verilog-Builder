import { describe, expect, it } from 'vitest';
import {
  generateFsmSystemVerilog,
  validateFsmDefinition,
  type FsmDefinition,
} from '../fsmGenerator';

const definition: FsmDefinition = {
  moduleName: 'traffic_fsm',
  clockName: 'clk',
  resetName: 'reset_n',
  resetType: 'active-low',
  resetStyle: 'asynchronous',
  resetStateId: 'idle',
  caseStyle: 'casez',
  inputs: [{ id: 'start', name: 'start', width: 1 }],
  outputs: [{ id: 'busy', name: 'busy', width: 1 }],
  states: [
    {
      id: 'idle',
      name: 'IDLE',
      encoding: '',
      transitionCondition: 'start',
      trueStateId: 'run',
      falseStateId: 'idle',
      outputExpressions: { busy: "1'b0" },
    },
    {
      id: 'run',
      name: 'RUN',
      encoding: '',
      transitionCondition: 'start',
      trueStateId: 'run',
      falseStateId: 'idle',
      outputExpressions: { busy: "1'b1" },
    },
  ],
};

describe('FSM RTL generator', () => {
  it('generates separate NSL, OL, and PSR sections', () => {
    const result = generateFsmSystemVerilog(definition);

    expect(result.errors).toEqual([]);
    expect(result.code).toContain('localparam int unsigned STATE_WIDTH = 1;');
    expect(result.code).toContain('casez (pstate)');
    expect(result.code).toContain('nstate = start ? RUN : IDLE;');
    expect(result.code).toContain('assign busy =');
    expect(result.code).toContain('(pstate == RUN) ? 1\'b1 :');
    const nslSection = result.code.slice(
      result.code.indexOf('// NSL - Next-State Logic'),
      result.code.indexOf('// OL - Output Logic'),
    );
    const outputSection = result.code.slice(
      result.code.indexOf('// OL - Output Logic'),
      result.code.indexOf('// PSR - Present-State Register'),
    );
    expect(nslSection).not.toContain('assign busy');
    expect(outputSection).not.toContain('always_comb');
    expect(outputSection).not.toContain('case');
    expect(result.code).toContain('always_ff @(posedge clk or negedge reset_n) begin');
    expect(result.code).toContain('if (!reset_n) begin');
    expect(result.code).toContain('pstate <= IDLE;');
  });

  it('rejects duplicate states, incomplete logic, and unknown identifiers', () => {
    const invalid: FsmDefinition = {
      ...definition,
      states: [
        { ...definition.states[0], transitionCondition: 'missing' },
        { ...definition.states[1], name: 'IDLE', outputExpressions: { busy: '' } },
      ],
    };
    const errors = validateFsmDefinition(invalid);

    expect(errors.some((error) => error.includes('State names must be unique'))).toBe(true);
    expect(errors.some((error) => error.includes('unknown identifier(s): missing'))).toBe(true);
    expect(errors.some((error) => error.includes('Output busy in state IDLE is required'))).toBe(true);
  });

  it('supports synchronous active-high reset and manual state encodings', () => {
    const result = generateFsmSystemVerilog({
      ...definition,
      resetName: 'reset',
      resetType: 'active-high',
      resetStyle: 'synchronous',
      caseStyle: 'case',
      states: definition.states.map((state, index) => ({ ...state, encoding: String(index + 2) })),
    });

    expect(result.errors).toEqual([]);
    expect(result.code).toContain('localparam int unsigned STATE_WIDTH = 2;');
    expect(result.code).toContain("IDLE = STATE_WIDTH'd2,");
    expect(result.code).toContain('always_ff @(posedge clk) begin');
    expect(result.code).toContain('if (reset) begin');
  });
});
