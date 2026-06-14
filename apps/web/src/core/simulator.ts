import { getPorts } from '../data/componentRegistry';
import type { CircuitEdge, CircuitNode, LogicValue, SimulationResult } from '../types/circuit';

const bitNot = (value: LogicValue): LogicValue => (value === 'X' ? 'X' : value === 1 ? 0 : 1);

function reduceLogic(values: LogicValue[], mode: 'and' | 'or' | 'xor'): LogicValue {
  if (values.some((value) => value === 'X')) return 'X';
  const bits = values as Array<0 | 1>;
  if (mode === 'and') return bits.every(Boolean) ? 1 : 0;
  if (mode === 'or') return bits.some(Boolean) ? 1 : 0;
  return bits.reduce<number>((accumulator, value) => accumulator ^ value, 0) as 0 | 1;
}

function sameOutputs(a: Record<string, LogicValue>, b: Record<string, LogicValue>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) => a[key] === b[key]);
}

export function inputFor(
  nodeId: string,
  targetHandle: string,
  edges: CircuitEdge[],
  nodeOutputs: Record<string, Record<string, LogicValue>>,
): LogicValue {
  const incoming = edges.filter((edge) => edge.target === nodeId && (edge.targetHandle ?? 'in') === targetHandle);
  if (incoming.length !== 1) return 'X';
  const edge = incoming[0];
  return nodeOutputs[edge.source]?.[edge.sourceHandle ?? 'out'] ?? 'X';
}

function evalNode(
  node: CircuitNode,
  edges: CircuitEdge[],
  nodeOutputs: Record<string, Record<string, LogicValue>>,
  sequentialState: Record<string, LogicValue>,
): Record<string, LogicValue> {
  const kind = node.data.kind;
  const params = node.data.params;
  const input = (handle: string): LogicValue => inputFor(node.id, handle, edges, nodeOutputs);
  const gateInputs = getPorts(kind, Number(params.inputs ?? 2))
    .filter((port) => port.direction === 'input')
    .map((port) => input(port.id));

  switch (kind) {
    case 'toggle':
    case 'button':
    case 'clock':
      return { out: (params.value ?? 0) as LogicValue };
    case 'constant0':
      return { out: 0 };
    case 'constant1':
      return { out: 1 };
    case 'and':
      return { out: reduceLogic(gateInputs, 'and') };
    case 'or':
      return { out: reduceLogic(gateInputs, 'or') };
    case 'xor':
      return { out: reduceLogic(gateInputs, 'xor') };
    case 'nand':
      return { out: bitNot(reduceLogic(gateInputs, 'and')) };
    case 'nor':
      return { out: bitNot(reduceLogic(gateInputs, 'or')) };
    case 'xnor':
      return { out: bitNot(reduceLogic(gateInputs, 'xor')) };
    case 'not':
      return { out: bitNot(input('a')) };
    case 'buffer':
      return { out: input('a') };
    case 'mux2': {
      const select = input('sel');
      return { out: select === 'X' ? 'X' : select === 0 ? input('a') : input('b') };
    }
    case 'dff':
      return { q: sequentialState[node.id] ?? 0 };
    default:
      return {};
  }
}

export function evaluateCircuit(
  nodes: CircuitNode[],
  edges: CircuitEdge[],
  sequentialState: Record<string, LogicValue> = {},
): SimulationResult {
  let nodeOutputs: Record<string, Record<string, LogicValue>> = Object.fromEntries(nodes.map((node) => [node.id, {}]));

  const maxPasses = Math.max(8, nodes.length * 3);
  for (let pass = 0; pass < maxPasses; pass += 1) {
    let changed = false;
    const nextOutputs = { ...nodeOutputs };
    for (const node of nodes) {
      const output = evalNode(node, edges, nodeOutputs, sequentialState);
      if (!sameOutputs(nodeOutputs[node.id] ?? {}, output)) changed = true;
      nextOutputs[node.id] = output;
    }
    nodeOutputs = nextOutputs;
    if (!changed) break;
  }

  const nodeInputs: SimulationResult['nodeInputs'] = {};
  for (const node of nodes) {
    nodeInputs[node.id] = {};
    for (const port of getPorts(node.data.kind, Number(node.data.params.inputs ?? 2)).filter((item) => item.direction === 'input')) {
      nodeInputs[node.id][port.id] = inputFor(node.id, port.id, edges, nodeOutputs);
    }
  }

  const edgeValues: SimulationResult['edgeValues'] = {};
  for (const edge of edges) {
    edgeValues[edge.id] = nodeOutputs[edge.source]?.[edge.sourceHandle ?? 'out'] ?? 'X';
  }

  return { nodeOutputs, nodeInputs, edgeValues };
}

export function nextSequentialState(
  nodes: CircuitNode[],
  simulation: SimulationResult,
  current: Record<string, LogicValue>,
  previousClocks: Record<string, LogicValue>,
): { sequentialState: Record<string, LogicValue>; previousClocks: Record<string, LogicValue> } {
  const sequentialState = { ...current };
  const nextClockMemory = { ...previousClocks };

  for (const node of nodes) {
    if (node.data.kind !== 'dff') continue;
    const inputs = simulation.nodeInputs[node.id] ?? {};
    const clock = inputs.clk ?? 'X';
    const risingEdge = previousClocks[node.id] !== 1 && clock === 1;
    nextClockMemory[node.id] = clock;
    if (!risingEdge) continue;

    if (inputs.reset === 1) sequentialState[node.id] = 0;
    else if (inputs.enable === 0) sequentialState[node.id] = current[node.id] ?? 0;
    else sequentialState[node.id] = inputs.d ?? 'X';
  }

  return { sequentialState, previousClocks: nextClockMemory };
}

export function signalSnapshot(nodes: CircuitNode[], simulation: SimulationResult): Record<string, LogicValue> {
  const snapshot: Record<string, LogicValue> = {};
  for (const node of nodes) {
    const outputs = simulation.nodeOutputs[node.id] ?? {};
    for (const [port, value] of Object.entries(outputs)) snapshot[`${node.data.label}.${port}`] = value;
    if (node.data.kind === 'led' || node.data.kind === 'probe') snapshot[node.data.label] = simulation.nodeInputs[node.id]?.in ?? 'X';
  }
  return snapshot;
}

export function logicColor(value: LogicValue | undefined): string {
  if (value === 0) return '#2563eb';
  if (value === 1) return '#16a34a';
  return '#dc2626';
}
