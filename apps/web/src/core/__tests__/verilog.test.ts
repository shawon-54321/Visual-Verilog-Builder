import { describe, expect, it } from 'vitest';
import { generateVerilog } from '../verilogGenerator';
import { parseStructuralAssignVerilog } from '../verilogParser';
import type { CircuitEdge, CircuitNode } from '../../types/circuit';

const node = (id: string, kind: CircuitNode['data']['kind'], label: string): CircuitNode => ({ id, type: 'circuit', position: { x: 0, y: 0 }, data: { kind, label, rotation: 0, params: { inputs: 2 } } });
const edge = (id: string, source: string, sourceHandle: string, target: string, targetHandle: string): CircuitEdge => ({ id, source, sourceHandle, target, targetHandle });

describe('RTL transformations', () => {
  it('generates guideline-compliant SystemVerilog structure', () => {
    const nodes = [node('a', 'toggle', 'A'), node('b', 'toggle', 'B'), node('g', 'and', 'AND1'), node('y', 'probe', 'Y')];
    const edges = [edge('e1', 'a', 'out', 'g', 'a'), edge('e2', 'b', 'out', 'g', 'b'), edge('e3', 'g', 'out', 'y', 'in')];
    const result = generateVerilog(nodes, edges, 'and_demo');
    expect(result.code).toMatch(/\/\/ Module\s+: and_demo/);
    expect(result.code).toContain('// Author      : Visual Verilog Builder');
    expect(result.code).toContain('module and_demo (');
    expect(result.code).toContain('  input  logic A,');
    expect(result.code).toContain('  input  logic B,');
    expect(result.code).toContain('  output logic Y');
    expect(result.code).toContain('// Internal Signal Declaration');
    expect(result.code).toContain('  logic AND1_y;');
    expect(result.code).toContain('// Continuous Assignment Logic');
    expect(result.code).toContain('  assign AND1_y = A & B;');
    expect(result.code).toContain('// Output Assignment');
    expect(result.code).toContain('  assign Y = AND1_y;');
    expect(result.code).not.toMatch(/\b(?:wire|reg)\b/);
  });

  it('uses always_ff and non-blocking assignments for sequential RTL', () => {
    const nodes = [
      node('d', 'toggle', 'data_in'),
      node('clk', 'clock', 'clk'),
      node('reset', 'toggle', 'reset'),
      node('enable', 'toggle', 'enable'),
      node('ff', 'dff', 'data_ff'),
      node('q', 'probe', 'data_out'),
    ];
    const edges = [
      edge('d-ff', 'd', 'out', 'ff', 'd'),
      edge('clk-ff', 'clk', 'out', 'ff', 'clk'),
      edge('reset-ff', 'reset', 'out', 'ff', 'reset'),
      edge('enable-ff', 'enable', 'out', 'ff', 'enable'),
      edge('ff-q', 'ff', 'q', 'q', 'in'),
    ];
    const result = generateVerilog(nodes, edges, 'register_demo');

    expect(result.code).toContain('// Sequential Logic');
    expect(result.code).toContain('assign data_ff_d = data_in;');
    expect(result.code).toContain('assign data_ff_clk = clk;');
    expect(result.code).toContain('assign data_ff_reset = reset;');
    expect(result.code).toContain('assign data_ff_enable = enable;');
    expect(result.code).toContain('always_ff @(posedge data_ff_clk or posedge data_ff_reset) begin');
    expect(result.code).toContain("data_ff_q <= 1'b0;");
    expect(result.code).toContain('data_ff_q <= data_ff_d;');
    expect(result.code).not.toContain('always @(');
  });

  it('imports simple structural assign Verilog', () => {
    const parsed = parseStructuralAssignVerilog(`module demo; input wire A, B; output wire Y; assign Y = A & B; endmodule`);
    expect(parsed.moduleName).toBe('demo');
    expect(parsed.nodes.some((item) => item.data.kind === 'and')).toBe(true);
    expect(parsed.nodes.some((item) => item.data.label === 'Y')).toBe(true);
  });
});
