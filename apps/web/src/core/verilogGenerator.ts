import type { CircuitEdge, CircuitNode, ComponentKind } from '../types/circuit';

export interface VerilogGenerationResult {
  code: string;
  warnings: string[];
}

export function sanitizeIdentifier(value: string, fallback = 'signal'): string {
  const sanitized = value.trim().replace(/[^a-zA-Z0-9_$]/g, '_');
  const normalized = /^[a-zA-Z_$]/.test(sanitized) ? sanitized : `_${sanitized}`;
  return normalized || fallback;
}

function uniqueName(base: string, used: Set<string>): string {
  let candidate = sanitizeIdentifier(base);
  let suffix = 2;
  while (used.has(candidate)) candidate = `${sanitizeIdentifier(base)}_${suffix++}`;
  used.add(candidate);
  return candidate;
}

function operator(kind: CircuitNode['data']['kind']): string | undefined {
  const operators: Partial<Record<ComponentKind, string>> = {
    and: '&',
    or: '|',
    xor: '^',
    nand: '&',
    nor: '|',
    xnor: '^',
  };
  return operators[kind];
}

function section(lines: string[], title: string) {
  if (lines.at(-1) !== '') lines.push('');
  lines.push('  //============================================================');
  lines.push(`  // ${title}`);
  lines.push('  //============================================================');
}

export function generateVerilog(nodes: CircuitNode[], edges: CircuitEdge[], requestedModuleName = 'visual_circuit'): VerilogGenerationResult {
  const warnings: string[] = [];
  const usedNames = new Set<string>();
  const nodeNames = Object.fromEntries(nodes.map((node) => [node.id, uniqueName(node.data.label, usedNames)]));
  const moduleName = sanitizeIdentifier(requestedModuleName, 'visual_circuit');

  const inputs = nodes.filter((node) => ['toggle', 'button', 'clock'].includes(node.data.kind));
  const outputs = nodes.filter((node) => ['led', 'probe'].includes(node.data.kind));
  const combinational = nodes.filter((node) => ['and', 'or', 'not', 'nand', 'nor', 'xor', 'xnor', 'buffer', 'mux2'].includes(node.data.kind));
  const flipFlops = nodes.filter((node) => node.data.kind === 'dff');
  const combinationalSignals = Object.fromEntries(combinational.map((node) => [node.id, uniqueName(`${nodeNames[node.id]}_y`, usedNames)]));
  const flipFlopSignals = Object.fromEntries(flipFlops.map((node) => [node.id, {
    d: uniqueName(`${nodeNames[node.id]}_d`, usedNames),
    clk: uniqueName(`${nodeNames[node.id]}_clk`, usedNames),
    reset: uniqueName(`${nodeNames[node.id]}_reset`, usedNames),
    enable: uniqueName(`${nodeNames[node.id]}_enable`, usedNames),
    q: uniqueName(`${nodeNames[node.id]}_q`, usedNames),
  }]));

  const sourceExpression = (sourceNodeId: string, sourceHandle = 'out'): string => {
    const sourceNode = nodes.find((node) => node.id === sourceNodeId);
    if (!sourceNode) return "1'bx";
    if (sourceNode.data.kind === 'constant0') return "1'b0";
    if (sourceNode.data.kind === 'constant1') return "1'b1";
    if (['toggle', 'button', 'clock'].includes(sourceNode.data.kind)) return nodeNames[sourceNode.id];
    if (sourceNode.data.kind === 'dff' || sourceHandle === 'q') return flipFlopSignals[sourceNode.id]?.q ?? "1'bx";
    return combinationalSignals[sourceNode.id] ?? "1'bx";
  };

  const inputExpression = (targetNodeId: string, targetHandle: string): string => {
    const matching = edges.filter((edge) => edge.target === targetNodeId && (edge.targetHandle ?? 'in') === targetHandle);
    if (matching.length !== 1) {
      warnings.push(`${nodeNames[targetNodeId] ?? targetNodeId}.${targetHandle} is ${matching.length === 0 ? 'unconnected' : 'multiply driven'}; generated fallback 1'b0.`);
      return "1'b0";
    }
    return sourceExpression(matching[0].source, matching[0].sourceHandle ?? 'out');
  };

  const ports = [...inputs, ...outputs];
  const lines: string[] = [];
  lines.push('//============================================================');
  lines.push(`// Module      : ${moduleName}`);
  lines.push(`// Description : Generated synthesizable RTL for ${moduleName}`);
  lines.push('// Author      : Visual Verilog Builder');
  lines.push(`// Date        : ${new Date().toISOString().slice(0, 10)}`);
  lines.push('// Version     : 1.0');
  lines.push('//============================================================');
  lines.push('// Note: Simulation-only delay and clock-period properties are omitted.');
  lines.push('');

  if (ports.length) {
    lines.push(`module ${moduleName} (`);
    const portDeclarations = [
      ...inputs.map((node) => `  input  logic ${nodeNames[node.id]}`),
      ...outputs.map((node) => `  output logic ${nodeNames[node.id]}`),
    ];
    portDeclarations.forEach((declaration, index) => {
      lines.push(`${declaration}${index < portDeclarations.length - 1 ? ',' : ''}`);
      if (inputs.length && outputs.length && index === inputs.length - 1) lines.push('');
    });
    lines.push(');');
  } else {
    lines.push(`module ${moduleName};`);
  }

  if (combinational.length || flipFlops.length) {
    section(lines, 'Internal Signal Declaration');
    for (const node of combinational) lines.push(`  logic ${combinationalSignals[node.id]};`);
    if (combinational.length && flipFlops.length) lines.push('');
    for (const node of flipFlops) {
      const signals = flipFlopSignals[node.id];
      lines.push(`  logic ${signals.d};`);
      lines.push(`  logic ${signals.clk};`);
      lines.push(`  logic ${signals.reset};`);
      lines.push(`  logic ${signals.enable};`);
      lines.push(`  logic ${signals.q};`);
    }
  }

  if (combinational.length || flipFlops.length) section(lines, 'Continuous Assignment Logic');
  for (const node of combinational) {
    const name = combinationalSignals[node.id];
    const kind = node.data.kind;
    if (kind === 'not') lines.push(`  assign ${name} = ~${inputExpression(node.id, 'a')};`);
    else if (kind === 'buffer') lines.push(`  assign ${name} = ${inputExpression(node.id, 'a')};`);
    else if (kind === 'mux2') lines.push(`  assign ${name} = ${inputExpression(node.id, 'sel')} ? ${inputExpression(node.id, 'b')} : ${inputExpression(node.id, 'a')};`);
    else {
      const inputCount = Math.max(2, Number(node.data.params.inputs ?? 2));
      const handles = inputCount <= 2 ? ['a', 'b'] : Array.from({ length: inputCount }, (_, index) => `in${index}`);
      const expression = handles.map((handle) => inputExpression(node.id, handle)).join(` ${operator(kind)} `);
      const inverted = ['nand', 'nor', 'xnor'].includes(kind);
      lines.push(`  assign ${name} = ${inverted ? `~(${expression})` : expression};`);
    }
  }
  for (const node of flipFlops) {
    const signals = flipFlopSignals[node.id];
    lines.push(`  assign ${signals.d} = ${inputExpression(node.id, 'd')};`);
    lines.push(`  assign ${signals.clk} = ${inputExpression(node.id, 'clk')};`);
    lines.push(`  assign ${signals.reset} = ${inputExpression(node.id, 'reset')};`);
    lines.push(`  assign ${signals.enable} = ${inputExpression(node.id, 'enable')};`);
  }

  if (flipFlops.length) section(lines, 'Sequential Logic');
  for (const node of flipFlops) {
    const signals = flipFlopSignals[node.id];
    lines.push(`  always_ff @(posedge ${signals.clk} or posedge ${signals.reset}) begin`);
    lines.push(`    if (${signals.reset}) begin`);
    lines.push(`      ${signals.q} <= 1'b0;`);
    lines.push(`    end else if (${signals.enable}) begin`);
    lines.push(`      ${signals.q} <= ${signals.d};`);
    lines.push('    end');
    lines.push('  end');
  }

  if (outputs.length) section(lines, 'Output Assignment');
  for (const node of outputs) lines.push(`  assign ${nodeNames[node.id]} = ${inputExpression(node.id, 'in')};`);

  lines.push('');
  lines.push('endmodule');
  lines.push('');

  const unsupported = nodes.filter((node) => ![
    'toggle', 'button', 'clock', 'constant0', 'constant1', 'led', 'probe',
    'and', 'or', 'not', 'nand', 'nor', 'xor', 'xnor', 'buffer', 'mux2', 'dff',
  ].includes(node.data.kind));
  for (const node of unsupported) warnings.push(`${node.data.label}: ${node.data.kind} is not emitted by the MVP generator.`);

  return { code: lines.join('\n'), warnings };
}
