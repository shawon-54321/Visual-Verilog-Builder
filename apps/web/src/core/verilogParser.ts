import type { CircuitEdge, CircuitNode, ComponentKind, ParsedCircuit } from '../types/circuit';

interface Endpoint { nodeId: string; handle: string }

function cleanIdentifier(value: string): string {
  return value.trim().replace(/\b(?:wire|reg|logic)\b/g, '').trim();
}

function makeNode(id: string, kind: ComponentKind, label: string, x: number, y: number): CircuitNode {
  return {
    id,
    type: 'circuit',
    position: { x, y },
    data: { kind, label, rotation: 0, params: { value: 0, inputs: 2, delay: 0, periodMs: 500 } },
  };
}

function stripOuterParentheses(expression: string): string {
  let value = expression.trim();
  while (value.startsWith('(') && value.endsWith(')')) {
    let depth = 0;
    let balanced = true;
    for (let index = 0; index < value.length; index += 1) {
      if (value[index] === '(') depth += 1;
      if (value[index] === ')') depth -= 1;
      if (depth === 0 && index < value.length - 1) balanced = false;
    }
    if (!balanced) break;
    value = value.slice(1, -1).trim();
  }
  return value;
}

function splitTopLevel(expression: string, operators: string[]): { left: string; operator: string; right: string } | undefined {
  let depth = 0;
  for (let index = expression.length - 1; index >= 0; index -= 1) {
    const character = expression[index];
    if (character === ')') depth += 1;
    else if (character === '(') depth -= 1;
    else if (depth === 0 && operators.includes(character)) {
      return { left: expression.slice(0, index), operator: character, right: expression.slice(index + 1) };
    }
  }
  return undefined;
}

export function parseStructuralAssignVerilog(source: string): ParsedCircuit {
  const moduleName = source.match(/module\s+([a-zA-Z_$][\w$]*)/)?.[1] ?? 'imported_circuit';
  const inputs = [...source.matchAll(/\binput\s+(?:wire\s+)?([^;]+);/g)]
    .flatMap((match) => match[1].split(','))
    .map(cleanIdentifier)
    .filter(Boolean);
  const outputs = [...source.matchAll(/\boutput\s+(?:wire\s+)?([^;]+);/g)]
    .flatMap((match) => match[1].split(','))
    .map(cleanIdentifier)
    .filter(Boolean);
  const assignments = [...source.matchAll(/\bassign\s+([a-zA-Z_$][\w$]*)\s*=\s*([^;]+);/g)]
    .map((match) => ({ target: match[1], expression: match[2].trim() }));

  const nodes: CircuitNode[] = [];
  const edges: CircuitEdge[] = [];
  const endpoints = new Map<string, Endpoint>();
  let nodeCounter = 0;
  let edgeCounter = 0;
  let row = 0;

  const addNode = (kind: ComponentKind, label: string, column: number, customRow = row++): CircuitNode => {
    const node = makeNode(`import-node-${nodeCounter++}`, kind, label, 80 + column * 210, 70 + customRow * 95);
    nodes.push(node);
    return node;
  };
  const connect = (sourceEndpoint: Endpoint, targetNodeId: string, targetHandle: string) => {
    edges.push({ id: `import-edge-${edgeCounter++}`, source: sourceEndpoint.nodeId, sourceHandle: sourceEndpoint.handle, target: targetNodeId, targetHandle, type: 'smoothstep' });
  };

  inputs.forEach((name, index) => {
    const node = addNode('toggle', name, 0, index);
    endpoints.set(name, { nodeId: node.id, handle: 'out' });
  });

  const expressionEndpoint = (rawExpression: string, column = 1): Endpoint => {
    const expression = stripOuterParentheses(rawExpression);
    if (endpoints.has(expression)) return endpoints.get(expression)!;
    if (expression === "1'b0" || expression === '0') {
      const node = addNode('constant0', 'logic_0', column);
      return { nodeId: node.id, handle: 'out' };
    }
    if (expression === "1'b1" || expression === '1') {
      const node = addNode('constant1', 'logic_1', column);
      return { nodeId: node.id, handle: 'out' };
    }
    if (expression.startsWith('~')) {
      const node = addNode('not', `not_${nodeCounter}`, column);
      connect(expressionEndpoint(expression.slice(1), column), node.id, 'a');
      return { nodeId: node.id, handle: 'out' };
    }
    const split = splitTopLevel(expression, ['|', '^', '&']);
    if (split) {
      const kind = ({ '&': 'and', '|': 'or', '^': 'xor' } as const)[split.operator as '&' | '|' | '^'];
      const node = addNode(kind, `${kind}_${nodeCounter}`, column);
      connect(expressionEndpoint(split.left, column), node.id, 'a');
      connect(expressionEndpoint(split.right, column), node.id, 'b');
      return { nodeId: node.id, handle: 'out' };
    }
    throw new Error(`Unsupported expression in MVP Verilog importer: ${expression}`);
  };

  for (const assignment of assignments) {
    const endpoint = expressionEndpoint(assignment.expression);
    endpoints.set(assignment.target, endpoint);
  }

  outputs.forEach((name, index) => {
    const node = addNode('probe', name, 3, index);
    const endpoint = endpoints.get(name);
    if (endpoint) connect(endpoint, node.id, 'in');
  });

  return { moduleName, nodes, edges };
}
