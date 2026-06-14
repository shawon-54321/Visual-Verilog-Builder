import { describe, expect, it } from 'vitest';
import { autoLayoutCircuit } from '../autoLayout';
import type { CircuitEdge, CircuitNode } from '../../types/circuit';

const node = (id: string, kind: CircuitNode['data']['kind'], x = 0, y = 0): CircuitNode => ({
  id,
  type: 'circuit',
  position: { x, y },
  data: { kind, label: id, rotation: 0, params: { inputs: 2 } },
});

const edge = (id: string, source: string, target: string): CircuitEdge => ({
  id,
  source,
  sourceHandle: 'out',
  target,
  targetHandle: 'in',
});

describe('automatic circuit layout', () => {
  it('organizes a circuit from inputs through logic to outputs', () => {
    const arranged = autoLayoutCircuit(
      [node('y', 'led'), node('gate', 'and'), node('a', 'toggle'), node('b', 'toggle')],
      [edge('a-gate', 'a', 'gate'), edge('b-gate', 'b', 'gate'), edge('gate-y', 'gate', 'y')],
    );
    const positions = Object.fromEntries(arranged.map((item) => [item.id, item.position]));

    expect(positions.a.x).toBe(positions.b.x);
    expect(positions.gate.x).toBeGreaterThan(positions.a.x);
    expect(positions.y.x).toBeGreaterThan(positions.gate.x);
    expect(positions.a.y).not.toBe(positions.b.y);
  });

  it('handles feedback loops without overlapping their nodes', () => {
    const arranged = autoLayoutCircuit(
      [node('a', 'not'), node('b', 'not'), node('y', 'probe')],
      [edge('a-b', 'a', 'b'), edge('b-a', 'b', 'a'), edge('b-y', 'b', 'y')],
    );
    const positions = Object.fromEntries(arranged.map((item) => [item.id, item.position]));

    expect(positions.a).not.toEqual(positions.b);
    expect(positions.y.x).toBeGreaterThan(positions.a.x);
  });
});
