import { describe, expect, it } from 'vitest';
import { validateCircuit } from '../validator';
import type { CircuitEdge, CircuitNode } from '../../types/circuit';

const node = (id: string, kind: CircuitNode['data']['kind']): CircuitNode => ({ id, type: 'circuit', position: { x: 0, y: 0 }, data: { kind, label: id, rotation: 0, params: { inputs: 2 } } });
const edge = (id: string, source: string, target: string, targetHandle = 'a'): CircuitEdge => ({ id, source, sourceHandle: 'out', target, targetHandle });

describe('validator', () => {
  it('reports floating required inputs', () => {
    const diagnostics = validateCircuit([node('and1', 'and')], []);
    expect(diagnostics.filter((item) => item.code === 'FLOATING_INPUT')).toHaveLength(2);
  });

  it('reports a combinational loop', () => {
    const nodes = [node('g1', 'not'), node('g2', 'not')];
    const edges = [edge('e1', 'g1', 'g2'), edge('e2', 'g2', 'g1')];
    const diagnostics = validateCircuit(nodes, edges);
    expect(diagnostics.some((item) => item.code === 'COMBINATIONAL_LOOP')).toBe(true);
  });
});
