import { COMPONENT_BY_KIND, getPorts, isSequential } from '../data/componentRegistry';
import type { CircuitEdge, CircuitNode, Diagnostic } from '../types/circuit';

function id(prefix: string, index: number): string {
  return `${prefix}-${index}`;
}

export function validateCircuit(nodes: CircuitNode[], edges: CircuitEdge[]): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  let counter = 0;

  for (const node of nodes) {
    const definition = COMPONENT_BY_KIND[node.data.kind];
    if (!definition.implemented) {
      diagnostics.push({
        id: id('unsupported', counter++),
        severity: 'warning',
        code: 'UNSUPPORTED_COMPONENT',
        message: `${node.data.label}: ${definition.title} is listed in the library but not enabled in this release.`,
        nodeIds: [node.id],
      });
      continue;
    }

    const ports = getPorts(node.data.kind, Number(node.data.params.inputs ?? 2));
    for (const port of ports) {
      if (port.direction === 'input' && port.required) {
        const drivers = edges.filter((edge) => edge.target === node.id && (edge.targetHandle ?? 'in') === port.id);
        if (drivers.length === 0) {
          diagnostics.push({
            id: id('floating', counter++),
            severity: port.clock ? 'error' : 'warning',
            code: port.clock ? 'INVALID_CLOCK' : 'FLOATING_INPUT',
            message: `${node.data.label}.${port.label} is not connected.`,
            nodeIds: [node.id],
          });
        } else if (drivers.length > 1) {
          diagnostics.push({
            id: id('multiple', counter++),
            severity: 'error',
            code: 'MULTIPLE_DRIVERS',
            message: `${node.data.label}.${port.label} has ${drivers.length} drivers.`,
            nodeIds: [node.id, ...drivers.map((edge) => edge.source)],
            edgeIds: drivers.map((edge) => edge.id),
          });
        }
      }
      if (port.direction === 'output') {
        const fanout = edges.filter((edge) => edge.source === node.id && (edge.sourceHandle ?? 'out') === port.id);
        if (fanout.length === 0 && node.data.kind !== 'led' && node.data.kind !== 'probe') {
          diagnostics.push({
            id: id('unconnected', counter++),
            severity: 'warning',
            code: 'UNCONNECTED_OUTPUT',
            message: `${node.data.label}.${port.label} is not used.`,
            nodeIds: [node.id],
          });
        }
      }
    }
  }

  const combinationalNodes = nodes.filter((node) => !isSequential(node.data.kind));
  const combinationalIds = new Set(combinationalNodes.map((node) => node.id));
  const graph = new Map<string, string[]>();
  for (const node of combinationalNodes) graph.set(node.id, []);
  for (const edge of edges) {
    if (combinationalIds.has(edge.source) && combinationalIds.has(edge.target)) graph.get(edge.source)?.push(edge.target);
  }

  const visited = new Set<string>();
  const active = new Set<string>();
  const stack: string[] = [];
  const reported = new Set<string>();

  const dfs = (nodeId: string) => {
    visited.add(nodeId);
    active.add(nodeId);
    stack.push(nodeId);
    for (const child of graph.get(nodeId) ?? []) {
      if (!visited.has(child)) dfs(child);
      else if (active.has(child)) {
        const index = stack.indexOf(child);
        const cycle = stack.slice(index);
        const key = [...cycle].sort().join('|');
        if (!reported.has(key)) {
          reported.add(key);
          diagnostics.push({
            id: id('loop', counter++),
            severity: 'error',
            code: 'COMBINATIONAL_LOOP',
            message: `Combinational loop detected: ${cycle.map((item) => nodes.find((node) => node.id === item)?.data.label ?? item).join(' → ')}.`,
            nodeIds: cycle,
          });
        }
      }
    }
    stack.pop();
    active.delete(nodeId);
  };

  for (const node of combinationalNodes) if (!visited.has(node.id)) dfs(node.id);
  return diagnostics;
}
