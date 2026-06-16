export type FsmResetType = 'active-high' | 'active-low';
export type FsmResetStyle = 'synchronous' | 'asynchronous';
export type FsmCaseStyle = 'case' | 'casez';

export interface FsmSignal {
  id: string;
  name: string;
  width: number;
}

export interface FsmState {
  id: string;
  name: string;
  encoding: string;
  transitionCondition: string;
  trueStateId: string;
  falseStateId: string;
  outputExpressions: Record<string, string>;
}

export interface FsmDefinition {
  moduleName: string;
  clockName: string;
  resetName: string;
  resetType: FsmResetType;
  resetStyle: FsmResetStyle;
  resetStateId: string;
  caseStyle: FsmCaseStyle;
  inputs: FsmSignal[];
  outputs: FsmSignal[];
  states: FsmState[];
}

export interface FsmGenerationResult {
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
const GENERATED_NAMES = new Set(['STATE_WIDTH', 'pstate', 'nstate']);

function isValidIdentifier(value: string) {
  return SYSTEMVERILOG_IDENTIFIER.test(value) && !RESERVED_WORDS.has(value);
}

function validateExpression(
  expression: string,
  allowedIdentifiers: Set<string>,
  label: string,
): string[] {
  const value = expression.trim();
  if (!value) return [`${label} is required.`];
  if (/[\r\n;]/.test(value)) return [`${label} must be a single expression without semicolons.`];
  if (/\b(?:always|assign|begin|case|end|module)\b/.test(value)) return [`${label} contains an RTL statement instead of an expression.`];

  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  const stack: string[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if ('([{'.includes(character)) stack.push(character);
    if (')]}'.includes(character) && stack.pop() !== pairs[character]) {
      return [`${label} has unbalanced delimiters.`];
    }
    if (character === '=') {
      const previous = value[index - 1] ?? '';
      const next = value[index + 1] ?? '';
      if (!'=!<>'.includes(previous) && next !== '=') return [`${label} must not contain an assignment.`];
    }
  }
  if (stack.length) return [`${label} has unbalanced delimiters.`];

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

function stateWidth(definition: FsmDefinition): number {
  const manualEncodings = definition.states
    .map((state) => Number(state.encoding))
    .filter((encoding) => Number.isInteger(encoding) && encoding >= 0);
  const largestValue = manualEncodings.length
    ? Math.max(...manualEncodings)
    : Math.max(0, definition.states.length - 1);
  return Math.max(1, Math.ceil(Math.log2(largestValue + 1)));
}

export function validateFsmDefinition(definition: FsmDefinition): string[] {
  const errors: string[] = [];
  const checkIdentifier = (value: string, label: string) => {
    if (!isValidIdentifier(value)) errors.push(`${label} must be a valid, non-reserved SystemVerilog identifier.`);
  };

  checkIdentifier(definition.moduleName, 'Module name');
  checkIdentifier(definition.clockName, 'Clock signal name');
  checkIdentifier(definition.resetName, 'Reset signal name');
  if (definition.clockName === definition.resetName) errors.push('Clock and reset signal names must be different.');

  const allSignals = [...definition.inputs, ...definition.outputs];
  for (const signal of definition.inputs) checkIdentifier(signal.name, `Input signal "${signal.name || '(blank)'}"`);
  for (const signal of definition.outputs) checkIdentifier(signal.name, `Output signal "${signal.name || '(blank)'}"`);
  for (const signal of allSignals) {
    if (!Number.isInteger(signal.width) || signal.width < 1 || signal.width > 4096) {
      errors.push(`Signal "${signal.name || '(blank)'}" width must be an integer from 1 to 4096.`);
    }
  }

  const portNames = [definition.clockName, definition.resetName, ...allSignals.map((signal) => signal.name)];
  const duplicatePorts = [...new Set(portNames.filter((name, index) => name && portNames.indexOf(name) !== index))];
  if (duplicatePorts.length) errors.push(`Port names must be unique: ${duplicatePorts.join(', ')}.`);
  const generatedPortCollisions = portNames.filter((name) => GENERATED_NAMES.has(name));
  if (generatedPortCollisions.length) errors.push(`These names are reserved by the generator: ${[...new Set(generatedPortCollisions)].join(', ')}.`);

  if (!definition.states.length) errors.push('At least one state is required.');
  for (const state of definition.states) checkIdentifier(state.name, `State name "${state.name || '(blank)'}"`);
  const stateNames = definition.states.map((state) => state.name);
  const duplicateStates = [...new Set(stateNames.filter((name, index) => name && stateNames.indexOf(name) !== index))];
  if (duplicateStates.length) errors.push(`State names must be unique: ${duplicateStates.join(', ')}.`);
  const statePortCollisions = stateNames.filter((name) => portNames.includes(name) || GENERATED_NAMES.has(name));
  if (statePortCollisions.length) errors.push(`State names conflict with ports or generated signals: ${[...new Set(statePortCollisions)].join(', ')}.`);

  const resetState = definition.states.find((state) => state.id === definition.resetStateId);
  if (!resetState) errors.push('Reset state must be one of the defined states.');

  const encodings = definition.states.map((state) => state.encoding.trim());
  const hasManualEncoding = encodings.some(Boolean);
  if (hasManualEncoding && encodings.some((encoding) => !encoding)) {
    errors.push('Provide a decimal encoding for every state, or leave every encoding blank for automatic encoding.');
  }
  if (hasManualEncoding) {
    const parsed = encodings.map(Number);
    if (parsed.some((encoding) => !Number.isInteger(encoding) || encoding < 0)) {
      errors.push('Manual state encodings must be non-negative decimal integers.');
    }
    const duplicates = parsed.filter((encoding, index) => parsed.indexOf(encoding) !== index);
    if (duplicates.length) errors.push(`Manual state encodings must be unique: ${[...new Set(duplicates)].join(', ')}.`);
  }

  const inputIdentifiers = new Set([
    definition.clockName,
    definition.resetName,
    ...definition.inputs.map((signal) => signal.name),
  ].filter(Boolean));
  const stateById = new Map(definition.states.map((state) => [state.id, state]));
  for (const state of definition.states) {
    errors.push(...validateExpression(state.transitionCondition, inputIdentifiers, `Transition condition for ${state.name || '(blank state)'}`));
    if (!stateById.has(state.trueStateId)) {
      errors.push(`True transition state for ${state.name || '(blank state)'} must be selected from the state list.`);
    }
    if (!stateById.has(state.falseStateId)) {
      errors.push(`False transition state for ${state.name || '(blank state)'} must be selected from the state list.`);
    }
  }

  for (const output of definition.outputs) {
    for (const state of definition.states) {
      errors.push(...validateExpression(
        state.outputExpressions[output.id] ?? '',
        inputIdentifiers,
        `Output ${output.name || '(blank output)'} in state ${state.name || '(blank state)'}`,
      ));
    }
  }

  return [...new Set(errors)];
}

export function generateFsmSystemVerilog(definition: FsmDefinition): FsmGenerationResult {
  const errors = validateFsmDefinition(definition);
  if (errors.length) return { code: '', errors };

  const width = stateWidth(definition);
  const resetState = definition.states.find((state) => state.id === definition.resetStateId)!;
  const manualEncoding = definition.states.every((state) => state.encoding.trim());
  const lines: string[] = [
    '//============================================================',
    `// Module      : ${definition.moduleName}`,
    `// Description : Generated finite state machine RTL for ${definition.moduleName}`,
    '// Author      : Visual Verilog Builder',
    `// Date        : ${new Date().toISOString().slice(0, 10)}`,
    '// Version     : 1.0',
    '//============================================================',
    '',
    `module ${definition.moduleName} (`,
  ];

  const ports = [
    portDeclaration('input', { id: 'clock', name: definition.clockName, width: 1 }),
    portDeclaration('input', { id: 'reset', name: definition.resetName, width: 1 }),
    ...definition.inputs.map((signal) => portDeclaration('input', signal)),
    ...definition.outputs.map((signal) => portDeclaration('output', signal)),
  ];
  ports.forEach((port, index) => {
    lines.push(`${port}${index < ports.length - 1 ? ',' : ''}`);
    const clockResetEnd = index === 1 && definition.inputs.length + definition.outputs.length > 0;
    const inputEnd = definition.inputs.length > 0
      && definition.outputs.length > 0
      && index === definition.inputs.length + 1;
    if (clockResetEnd || inputEnd) lines.push('');
  });
  lines.push(');', '');
  lines.push('  //============================================================');
  lines.push('  // State Declaration');
  lines.push('  //============================================================');
  lines.push(`  localparam int unsigned STATE_WIDTH = ${width};`);
  lines.push('  localparam logic [STATE_WIDTH - 1:0]');
  definition.states.forEach((state, index) => {
    const encoding = manualEncoding ? Number(state.encoding) : index;
    const separator = index < definition.states.length - 1 ? ',' : ';';
    lines.push(`    ${state.name.padEnd(Math.max(...definition.states.map((item) => item.name.length)))} = STATE_WIDTH'd${encoding}${separator}`);
  });
  lines.push('');
  lines.push('  logic [STATE_WIDTH - 1:0] pstate;');
  lines.push('  logic [STATE_WIDTH - 1:0] nstate;');
  lines.push('');
  lines.push('  //============================================================');
  lines.push('  // NSL - Next-State Logic');
  lines.push('  //============================================================');
  lines.push('  always_comb begin');
  lines.push('    nstate = pstate;');
  lines.push('');
  lines.push(`    ${definition.caseStyle} (pstate)`);
  for (const state of definition.states) {
    const trueState = definition.states.find((item) => item.id === state.trueStateId)!;
    const falseState = definition.states.find((item) => item.id === state.falseStateId)!;
    lines.push(`      ${state.name}: begin`);
    lines.push(`        nstate = ${state.transitionCondition.trim()} ? ${trueState.name} : ${falseState.name};`);
    lines.push('      end');
  }
  lines.push('');
  lines.push('      default: begin');
  lines.push(`        nstate = ${resetState.name};`);
  lines.push('      end');
  lines.push('    endcase');
  lines.push('  end');

  if (definition.outputs.length) {
    lines.push('');
    lines.push('  //============================================================');
    lines.push('  // OL - Output Logic');
    lines.push('  //============================================================');
    for (const output of definition.outputs) {
      lines.push(`  assign ${output.name} =`);
      for (const state of definition.states) {
        lines.push(`    (pstate == ${state.name}) ? ${state.outputExpressions[output.id].trim()} :`);
      }
      lines.push("    '0;");
      lines.push('');
    }
    if (lines.at(-1) === '') lines.pop();
  }

  lines.push('');
  lines.push('  //============================================================');
  lines.push('  // PSR - Present-State Register');
  lines.push('  //============================================================');
  const resetCondition = definition.resetType === 'active-low' ? `!${definition.resetName}` : definition.resetName;
  const asynchronousEdge = definition.resetType === 'active-low' ? 'negedge' : 'posedge';
  const sensitivity = definition.resetStyle === 'asynchronous'
    ? `posedge ${definition.clockName} or ${asynchronousEdge} ${definition.resetName}`
    : `posedge ${definition.clockName}`;
  lines.push(`  always_ff @(${sensitivity}) begin`);
  lines.push(`    if (${resetCondition}) begin`);
  lines.push(`      pstate <= ${resetState.name};`);
  lines.push('    end else begin');
  lines.push('      pstate <= nstate;');
  lines.push('    end');
  lines.push('  end');
  lines.push('');
  lines.push('endmodule', '');

  return { code: lines.join('\n'), errors: [] };
}
