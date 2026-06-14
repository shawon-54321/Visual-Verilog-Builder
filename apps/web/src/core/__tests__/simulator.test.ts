import { describe, expect, it } from 'vitest';
import { evaluateCircuit, nextSequentialState } from '../simulator';
import type { CircuitEdge, CircuitNode } from '../../types/circuit';

const node = (id: string, kind: CircuitNode['data']['kind'], label = id, value: 0 | 1 = 0): CircuitNode => ({
  id,
  type: 'circuit',
  position: { x: 0, y: 0 },
  data: { kind, label, rotation: 0, params: { value, inputs: 2 } },
});

const edge = (id: string, source: string, sourceHandle: string, target: string, targetHandle: string): CircuitEdge => ({
  id,
  source,
  sourceHandle,
  target,
  targetHandle,
});

describe('logic simulation', () => {
  it('evaluates an AND gate and LED', () => {
    const nodes = [node('a', 'toggle', 'A', 1), node('b', 'toggle', 'B', 1), node('g', 'and', 'AND1'), node('y', 'led', 'Y')];
    const edges = [edge('e1', 'a', 'out', 'g', 'a'), edge('e2', 'b', 'out', 'g', 'b'), edge('e3', 'g', 'out', 'y', 'in')];
    const simulation = evaluateCircuit(nodes, edges);
    expect(simulation.nodeOutputs.g.out).toBe(1);
    expect(simulation.nodeInputs.y.in).toBe(1);
  });

  it('updates a D flip-flop only on a rising clock edge', () => {
    const nodes = [node('d', 'toggle', 'D', 1), node('clk', 'clock', 'CLK', 1), node('rst', 'constant0'), node('en', 'constant1'), node('ff', 'dff', 'FF')];
    const edges = [
      edge('d', 'd', 'out', 'ff', 'd'),
      edge('clk', 'clk', 'out', 'ff', 'clk'),
      edge('rst', 'rst', 'out', 'ff', 'reset'),
      edge('en', 'en', 'out', 'ff', 'enable'),
    ];
    const simulation = evaluateCircuit(nodes, edges, { ff: 0 });
    const next = nextSequentialState(nodes, simulation, { ff: 0 }, { ff: 0 });
    expect(next.sequentialState.ff).toBe(1);
  });
});
