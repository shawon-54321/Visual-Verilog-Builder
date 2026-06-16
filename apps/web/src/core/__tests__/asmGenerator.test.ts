import { describe, expect, it } from 'vitest';
import { generateAsmSystemVerilog, validateAsmChart, type AsmChartDefinition } from '../asmGenerator';

const chart: AsmChartDefinition = {
  module: {
    moduleName: 'tx_asm',
    clockName: 'clk',
    resetName: 'reset_n',
    resetType: 'active-low',
    resetStyle: 'asynchronous',
    resetStateId: 'idle',
  },
  inputs: [{ id: 'valid', name: 'valid', width: 1 }],
  outputs: [{ id: 'tx_en', name: 'tx_en', width: 1 }],
  states: [
    { id: 'idle', name: 'IDLE', outputs: { tx_en: "1'b0" } },
    { id: 'data', name: 'DATA', outputs: { tx_en: 'valid' } },
  ],
  transitions: [{ id: 't0', condition: 'valid' }],
  connections: [
    { id: 'e0', source: 'idle', sourceHandle: 'out', target: 't0' },
    { id: 'e1', source: 't0', sourceHandle: 'true', target: 'data' },
    { id: 'e2', source: 't0', sourceHandle: 'false', target: 'idle' },
    { id: 'e3', source: 'data', sourceHandle: 'out', target: 'idle' },
  ],
};

describe('ASM chart RTL generator', () => {
  it('generates RTL from state and transition graph data', () => {
    const result = generateAsmSystemVerilog(chart);

    expect(result.errors).toEqual([]);
    expect(result.code).toContain('typedef enum logic [0:0] {');
    expect(result.code).toContain('IDLE: begin');
    expect(result.code).toContain('next_state = (valid) ? DATA : IDLE;');
    expect(result.code).toContain('DATA: begin');
    expect(result.code).toContain('next_state = IDLE;');
    expect(result.code).toContain('assign tx_en =');
    expect(result.code).toContain("(state == DATA) ? valid :");
    expect(result.code).toContain('always @(*) begin');
    expect(result.code).toContain('always @(posedge clk or negedge reset_n) begin');
  });

  it('validates transition targets and expressions', () => {
    const errors = validateAsmChart({
      ...chart,
      transitions: [{ id: 't0', condition: 'missing_signal' }],
      connections: chart.connections.filter((edge) => edge.id !== 'e2'),
    });

    expect(errors.some((error) => error.includes('unknown identifier'))).toBe(true);
    expect(errors.some((error) => error.includes('false target'))).toBe(true);
  });
});
