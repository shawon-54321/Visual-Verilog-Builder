import type { Edge } from '@xyflow/react';
import type { FsmResetStyle, FsmResetType, FsmSignal } from './fsmGenerator';

export interface AsmState {
  id: string;
  name: string;
  outputs: Record<string, string>;
}

export interface AsmTransition {
  id: string;
  condition: string;
}

export interface AsmModuleInfo {
  moduleName: string;
  clockName: string;
  resetName: string;
  resetType: FsmResetType;
  resetStyle: FsmResetStyle;
  resetStateId: string;
}

export interface AsmChartDefinition {
  module: AsmModuleInfo;
  inputs: FsmSignal[];
  outputs: FsmSignal[];
  states: AsmState[];
  transitions: AsmTransition[];
  connections: Edge[];
}

export interface AsmGenerationResult {
  code: string;
  errors: string[];
}

const SYSTEMVERILOG_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_$]*$/;
const RESERVED_WORDS = new Set([
  'always', 'always_comb', 'always_ff', 'and', 'assign', 'automatic', 'begin', 'bit', 'case',
  'casex', 'casez', 'default', 'else', 'end', 'endcase', 'endmodule', 'enum', 'for', 'generate',
  'if', 'input', 'int', 'integer', 'localparam', 'logic', 'module', 'or', 'output', 'parameter',
  'reg', 'signed', 'typedef', 'wire',
]);
const GENERATED_NAMES = new Set(['state', 'next_state', 'state_t']);

function isValidIdentifier(value: string) {
  return SYSTEMVERILOG_IDENTIFIER.test(value) && !RESERVED_WORDS.has(value);
}

function validateExpression(expression: string, allowedIdentifiers: Set<string>, label: string): string[] {
  const value = expression.trim();
  if (!value) return [`${label} is required.`];
  if (/[\r\n;]/.test(value)) return [`${label} must be a single expression without semicolons.`];
  if (/\b(?:always|assign|begin|case|end|module)\b/.test(value)) return [`${label} contains an RTL statement instead of an expression.`];
  const withoutLiterals = value.replace(/(?:\d+\s*)?'[sS]?[bBoOdDhH]?[0-9a-fA-F_xXzZ?]+/g, ' ');
  const identifiers = withoutLiterals.match(/[A-Za-z_][A-Za-z0-9_$]*/g) ?? [];
  const unknown = [...new Set(identifiers.filter((identifier) => !allowedIdentifiers.has(identifier)))];
  return unknown.length ? [`${label} references unknown identifier(s): ${unknown.join(', ')}.`] : [];
}

function signalRange(width: number): string {
  return width === 1 ? '' : `[${width - 1}:0]`;
}

function portDeclaration(direction: 'input' | 'output', signal: FsmSignal): string {
  return `  ${direction.padEnd(6)} logic ${signalRange(signal.width).padEnd(16)} ${signal.name}`.replace(/ +$/, '');
}

function stateWidth(stateCount: number): number {
  return Math.max(1, Math.ceil(Math.log2(Math.max(1, stateCount))));
}

function sanitizeStateName(name: string) {
  return name.trim();
}

function targetForHandle(edges: Edge[], sourceId: string, sourceHandle: string) {
  return edges.find((edge) => edge.source === sourceId && (edge.sourceHandle ?? 'out') === sourceHandle)?.target;
}

function incomingTo(edges: Edge[], targetId: string) {
  return edges.filter((edge) => edge.target === targetId);
}

export function validateAsmChart(definition: AsmChartDefinition): string[] {
  const errors: string[] = [];
  const module = definition.module;
  const checkIdentifier = (value: string, label: string) => {
    if (!isValidIdentifier(value)) errors.push(`${label} must be a valid, non-reserved SystemVerilog identifier.`);
  };

  checkIdentifier(module.moduleName, 'Module name');
  checkIdentifier(module.clockName, 'Clock signal name');
  checkIdentifier(module.resetName, 'Reset signal name');
  if (module.clockName === module.resetName) errors.push('Clock and reset signal names must be different.');

  const allSignals = [...definition.inputs, ...definition.outputs];
  for (const signal of definition.inputs) checkIdentifier(signal.name, `Input signal "${signal.name || '(blank)'}"`);
  for (const signal of definition.outputs) checkIdentifier(signal.name, `Output signal "${signal.name || '(blank)'}"`);
  for (const signal of allSignals) {
    if (!Number.isInteger(signal.width) || signal.width < 1 || signal.width > 4096) {
      errors.push(`Signal "${signal.name || '(blank)'}" width must be an integer from 1 to 4096.`);
    }
  }

  const portNames = [module.clockName, module.resetName, ...allSignals.map((signal) => signal.name)];
  const duplicatePorts = [...new Set(portNames.filter((name, index) => name && portNames.indexOf(name) !== index))];
  if (duplicatePorts.length) errors.push(`Port names must be unique: ${duplicatePorts.join(', ')}.`);

  if (!definition.states.length) errors.push('At least one state is required.');
  for (const state of definition.states) checkIdentifier(sanitizeStateName(state.name), `State name "${state.name || '(blank)'}"`);
  const stateNames = definition.states.map((state) => sanitizeStateName(state.name));
  const duplicateStates = [...new Set(stateNames.filter((name, index) => name && stateNames.indexOf(name) !== index))];
  if (duplicateStates.length) errors.push(`State names must be unique: ${duplicateStates.join(', ')}.`);
  const stateCollisions = stateNames.filter((name) => portNames.includes(name) || GENERATED_NAMES.has(name));
  if (stateCollisions.length) errors.push(`State names conflict with ports or generated signals: ${[...new Set(stateCollisions)].join(', ')}.`);
  if (!definition.states.some((state) => state.id === module.resetStateId)) errors.push('Reset state must be one of the ASM states.');
  for (const state of definition.states) {
    if (!targetForHandle(definition.connections, state.id, 'out')) {
      errors.push(`State "${state.name || state.id}" must connect to a next state or transition in the ASM chart.`);
    }
  }

  const allowedOutputIdentifiers = new Set([module.clockName, module.resetName, ...definition.inputs.map((signal) => signal.name)].filter(Boolean));
  for (const state of definition.states) {
    for (const output of definition.outputs) {
      errors.push(...validateExpression(state.outputs[output.id] ?? '', allowedOutputIdentifiers, `Output ${output.name || '(blank output)'} in state ${state.name || '(blank state)'}`));
    }
  }

  const allowedTransitionIdentifiers = new Set([module.clockName, module.resetName, ...definition.inputs.map((signal) => signal.name)].filter(Boolean));
  for (const transition of definition.transitions) {
    errors.push(...validateExpression(transition.condition, allowedTransitionIdentifiers, `Transition condition "${transition.condition || '(blank)'}"`));
    if (!targetForHandle(definition.connections, transition.id, 'true')) errors.push(`Transition "${transition.condition || transition.id}" must have a true target.`);
    if (!targetForHandle(definition.connections, transition.id, 'false')) errors.push(`Transition "${transition.condition || transition.id}" must have a false target.`);
  }

  return [...new Set(errors)];
}

export function generateAsmSystemVerilog(definition: AsmChartDefinition): AsmGenerationResult {
  const errors = validateAsmChart(definition);
  if (errors.length) return { code: '', errors };

  const stateById = new Map(definition.states.map((state) => [state.id, state]));
  const transitionById = new Map(definition.transitions.map((transition) => [transition.id, transition]));
  const resetState = stateById.get(definition.module.resetStateId)!;
  const width = stateWidth(definition.states.length);

  const resolveTarget = (targetId: string | undefined, seen = new Set<string>()): string => {
    if (!targetId) return sanitizeStateName(resetState.name);
    const state = stateById.get(targetId);
    if (state) return sanitizeStateName(state.name);
    const transition = transitionById.get(targetId);
    if (!transition || seen.has(targetId)) return sanitizeStateName(resetState.name);
    const nextSeen = new Set(seen).add(targetId);
    const trueExpression = resolveTarget(targetForHandle(definition.connections, targetId, 'true'), nextSeen);
    const falseExpression = resolveTarget(targetForHandle(definition.connections, targetId, 'false'), nextSeen);
    return `(${transition.condition.trim()}) ? ${trueExpression} : ${falseExpression}`;
  };

  const stateNextExpression = (stateId: string) => resolveTarget(definition.connections.find((edge) => edge.source === stateId)?.target);
  const lines: string[] = [
    '//============================================================',
    `// Module      : ${definition.module.moduleName}`,
    `// Description : Generated ASM chart RTL for ${definition.module.moduleName}`,
    '// Author      : Visual Verilog Builder',
    `// Date        : ${new Date().toISOString().slice(0, 10)}`,
    '// Version     : 1.0',
    '//============================================================',
    '',
    `module ${definition.module.moduleName} (`,
  ];

  const ports = [
    portDeclaration('input', { id: 'clock', name: definition.module.clockName, width: 1 }),
    portDeclaration('input', { id: 'reset', name: definition.module.resetName, width: 1 }),
    ...definition.inputs.map((signal) => portDeclaration('input', signal)),
    ...definition.outputs.map((signal) => portDeclaration('output', signal)),
  ];
  ports.forEach((port, index) => {
    lines.push(`${port}${index < ports.length - 1 ? ',' : ''}`);
    const clockResetEnd = index === 1 && definition.inputs.length + definition.outputs.length > 0;
    const inputEnd = definition.inputs.length > 0 && definition.outputs.length > 0 && index === definition.inputs.length + 1;
    if (clockResetEnd || inputEnd) lines.push('');
  });
  lines.push(');', '');
  lines.push('  //============================================================');
  lines.push('  // State Declaration');
  lines.push('  //============================================================');
  lines.push(`  typedef enum logic [${width - 1}:0] {`);
  definition.states.forEach((state, index) => {
    lines.push(`    ${sanitizeStateName(state.name)}${index < definition.states.length - 1 ? ',' : ''}`);
  });
  lines.push('  } state_t;');
  lines.push('');
  lines.push('  state_t state;');
  lines.push('  state_t next_state;');
  lines.push('');
  lines.push('  //============================================================');
  lines.push('  // Next-State Logic');
  lines.push('  //============================================================');
  lines.push('  always @(*) begin');
  lines.push('    next_state = state;');
  lines.push('');
  lines.push('    case (state)');
  for (const state of definition.states) {
    lines.push(`      ${sanitizeStateName(state.name)}: begin`);
    lines.push(`        next_state = ${stateNextExpression(state.id)};`);
    lines.push('      end');
  }
  lines.push('');
  lines.push('      default: begin');
  lines.push(`        next_state = ${sanitizeStateName(resetState.name)};`);
  lines.push('      end');
  lines.push('    endcase');
  lines.push('  end');

  if (definition.outputs.length) {
    lines.push('');
    lines.push('  //============================================================');
    lines.push('  // Output Logic');
    lines.push('  //============================================================');
    for (const output of definition.outputs) {
      lines.push(`  assign ${output.name} =`);
      for (const state of definition.states) {
        lines.push(`    (state == ${sanitizeStateName(state.name)}) ? ${state.outputs[output.id].trim()} :`);
      }
      lines.push("    '0;");
      lines.push('');
    }
    if (lines.at(-1) === '') lines.pop();
  }

  lines.push('');
  lines.push('  //============================================================');
  lines.push('  // State Register');
  lines.push('  //============================================================');
  const resetCondition = definition.module.resetType === 'active-low' ? `!${definition.module.resetName}` : definition.module.resetName;
  const resetEdge = definition.module.resetType === 'active-low' ? 'negedge' : 'posedge';
  const sensitivity = definition.module.resetStyle === 'asynchronous'
    ? `posedge ${definition.module.clockName} or ${resetEdge} ${definition.module.resetName}`
    : `posedge ${definition.module.clockName}`;
  lines.push(`  always @(${sensitivity}) begin`);
  lines.push(`    if (${resetCondition}) begin`);
  lines.push(`      state <= ${sanitizeStateName(resetState.name)};`);
  lines.push('    end else begin');
  lines.push('      state <= next_state;');
  lines.push('    end');
  lines.push('  end');
  lines.push('');
  lines.push('endmodule', '');

  return { code: lines.join('\n'), errors: [] };
}
