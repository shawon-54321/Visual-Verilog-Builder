import type { CircuitEdge, CircuitNode, ComponentKind } from '../types/circuit';

const COLUMN_GAP = 240;
const ROW_GAP = 120;
const START_X = 80;
const START_Y = 60;

const INPUT_KINDS = new Set<ComponentKind>(['toggle', 'button', 'clock', 'constant0', 'constant1']);
const OUTPUT_KINDS = new Set<ComponentKind>(['led', 'probe']);

function stronglyConnectedComponents(nodeIds: string[], outgoing: Map<string, string[]>): string[][] {
  let nextIndex = 0;
  const indices = new Map<string, number>();
  const lowLinks = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const components: string[][] = [];

  const visit = (nodeId: string) => {
    indices.set(nodeId, nextIndex);
    lowLinks.set(nodeId, nextIndex);
    nextIndex += 1;
    stack.push(nodeId);
    onStack.add(nodeId);

    for (const targetId of outgoing.get(nodeId) ?? []) {
      if (!indices.has(targetId)) {
        visit(targetId);
        lowLinks.set(nodeId, Math.min(lowLinks.get(nodeId)!, lowLinks.get(targetId)!));
      } else if (onStack.has(targetId)) {
        lowLinks.set(nodeId, Math.min(lowLinks.get(nodeId)!, indices.get(targetId)!));
      }
    }

    if (lowLinks.get(nodeId) !== indices.get(nodeId)) return;
    const component: string[] = [];
    let memberId: string;
    do {
      memberId = stack.pop()!;
      onStack.delete(memberId);
      component.push(memberId);
    } while (memberId !== nodeId);
    components.push(component);
  };

  for (const nodeId of nodeIds) {
    if (!indices.has(nodeId)) visit(nodeId);
  }
  return components;
}

function assignColumns(nodes: CircuitNode[], edges: CircuitEdge[], outgoing: Map<string, string[]>): Map<string, number> {
  const nodeOrder = new Map(nodes.map((node, index) => [node.id, index]));
  const components = stronglyConnectedComponents(nodes.map((node) => node.id), outgoing);
  const componentByNode = new Map<string, number>();
  components.forEach((component, index) => component.forEach((nodeId) => componentByNode.set(nodeId, index)));

  const componentOutgoing = components.map(() => new Set<number>());
  const indegrees = components.map(() => 0);
  for (const edge of edges) {
    const sourceComponent = componentByNode.get(edge.source);
    const targetComponent = componentByNode.get(edge.target);
    if (sourceComponent === undefined || targetComponent === undefined || sourceComponent === targetComponent) continue;
    if (!componentOutgoing[sourceComponent].has(targetComponent)) {
      componentOutgoing[sourceComponent].add(targetComponent);
      indegrees[targetComponent] += 1;
    }
  }

  const componentOrder = (componentIndex: number) => Math.min(
    ...components[componentIndex].map((nodeId) => nodeOrder.get(nodeId) ?? Number.MAX_SAFE_INTEGER),
  );
  const queue = indegrees
    .map((indegree, index) => ({ indegree, index }))
    .filter(({ indegree }) => indegree === 0)
    .map(({ index }) => index)
    .sort((a, b) => componentOrder(a) - componentOrder(b));
  const componentColumns = components.map(() => 0);

  while (queue.length) {
    const componentIndex = queue.shift()!;
    for (const targetIndex of componentOutgoing[componentIndex]) {
      componentColumns[targetIndex] = Math.max(componentColumns[targetIndex], componentColumns[componentIndex] + 1);
      indegrees[targetIndex] -= 1;
      if (indegrees[targetIndex] === 0) {
        queue.push(targetIndex);
        queue.sort((a, b) => componentOrder(a) - componentOrder(b));
      }
    }
  }

  const columns = new Map<string, number>();
  nodes.forEach((node) => columns.set(node.id, componentColumns[componentByNode.get(node.id)!]));

  const hasInputs = nodes.some((node) => INPUT_KINDS.has(node.data.kind));
  if (hasInputs) {
    nodes.forEach((node) => {
      if (!INPUT_KINDS.has(node.data.kind) && !OUTPUT_KINDS.has(node.data.kind)) {
        columns.set(node.id, Math.max(columns.get(node.id) ?? 0, 1));
      }
    });
  }

  const internalMax = Math.max(
    0,
    ...nodes.filter((node) => !OUTPUT_KINDS.has(node.data.kind)).map((node) => columns.get(node.id) ?? 0),
  );
  const outputColumn = Math.max(
    hasInputs ? 1 : 0,
    internalMax + (nodes.some((node) => !OUTPUT_KINDS.has(node.data.kind)) ? 1 : 0),
    ...nodes.filter((node) => OUTPUT_KINDS.has(node.data.kind)).map((node) => columns.get(node.id) ?? 0),
  );
  nodes.forEach((node) => {
    if (OUTPUT_KINDS.has(node.data.kind)) columns.set(node.id, outputColumn);
  });

  return columns;
}

function orderColumns(
  nodes: CircuitNode[],
  incoming: Map<string, string[]>,
  outgoing: Map<string, string[]>,
  columns: Map<string, number>,
): Map<number, CircuitNode[]> {
  const nodeOrder = new Map(nodes.map((node, index) => [node.id, index]));
  const grouped = new Map<number, CircuitNode[]>();
  for (const node of nodes) {
    const column = columns.get(node.id) ?? 0;
    grouped.set(column, [...(grouped.get(column) ?? []), node]);
  }

  for (const columnNodes of grouped.values()) {
    columnNodes.sort((a, b) => a.position.y - b.position.y || (nodeOrder.get(a.id)! - nodeOrder.get(b.id)!));
  }

  const columnNumbers = [...grouped.keys()].sort((a, b) => a - b);
  const sweep = (direction: 'forward' | 'backward') => {
    const orderedColumns = direction === 'forward' ? columnNumbers : [...columnNumbers].reverse();
    const positions = new Map<string, number>();
    grouped.forEach((columnNodes) => columnNodes.forEach((node, index) => positions.set(node.id, index)));

    for (const column of orderedColumns) {
      const neighbors = direction === 'forward' ? incoming : outgoing;
      grouped.get(column)!.sort((a, b) => {
        const barycenter = (node: CircuitNode) => {
          const connectedPositions = (neighbors.get(node.id) ?? [])
            .map((nodeId) => positions.get(nodeId))
            .filter((position): position is number => position !== undefined);
          if (!connectedPositions.length) return positions.get(node.id) ?? 0;
          return connectedPositions.reduce((sum, position) => sum + position, 0) / connectedPositions.length;
        };
        return barycenter(a) - barycenter(b) || (nodeOrder.get(a.id)! - nodeOrder.get(b.id)!);
      });
      grouped.get(column)!.forEach((node, index) => positions.set(node.id, index));
    }
  };

  for (let iteration = 0; iteration < 3; iteration += 1) {
    sweep('forward');
    sweep('backward');
  }
  return grouped;
}

export function autoLayoutCircuit(nodes: CircuitNode[], edges: CircuitEdge[]): CircuitNode[] {
  if (nodes.length < 2) return nodes;

  const nodeIds = new Set(nodes.map((node) => node.id));
  const incoming = new Map(nodes.map((node) => [node.id, [] as string[]]));
  const outgoing = new Map(nodes.map((node) => [node.id, [] as string[]]));
  const validEdges = edges.filter((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target));
  for (const edge of validEdges) {
    outgoing.get(edge.source)!.push(edge.target);
    incoming.get(edge.target)!.push(edge.source);
  }

  const columns = assignColumns(nodes, validEdges, outgoing);
  const grouped = orderColumns(nodes, incoming, outgoing, columns);
  const largestColumn = Math.max(...[...grouped.values()].map((columnNodes) => columnNodes.length));
  const positions = new Map<string, { x: number; y: number }>();

  for (const [column, columnNodes] of grouped) {
    const columnOffset = ((largestColumn - columnNodes.length) * ROW_GAP) / 2;
    columnNodes.forEach((node, row) => {
      positions.set(node.id, {
        x: START_X + column * COLUMN_GAP,
        y: START_Y + columnOffset + row * ROW_GAP,
      });
    });
  }

  return nodes.map((node) => ({ ...node, position: positions.get(node.id) ?? node.position }));
}
