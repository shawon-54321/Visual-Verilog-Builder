import type { ComponentDefinition, ComponentKind, PortDefinition } from '../types/circuit';

const inPort = (id: string, label = id.toUpperCase(), extra: Partial<PortDefinition> = {}): PortDefinition => ({
  id,
  label,
  direction: 'input',
  required: true,
  ...extra,
});
const outPort = (id: string, label = id.toUpperCase()): PortDefinition => ({ id, label, direction: 'output' });

const planned = (
  kind: ComponentKind,
  title: string,
  category: ComponentDefinition['category'],
  description: string,
): ComponentDefinition => ({ kind, title, category, description, ports: [], implemented: false, synthReady: false });

export const COMPONENTS: ComponentDefinition[] = [
  { kind: 'toggle', title: 'Toggle Switch', category: 'inputs', description: 'Interactive 1-bit input.', ports: [outPort('out', 'Q')], implemented: true, synthReady: true },
  { kind: 'button', title: 'Push Button', category: 'inputs', description: 'Momentary 1-bit input.', ports: [outPort('out', 'Q')], implemented: true, synthReady: true },
  { kind: 'clock', title: 'Clock Generator', category: 'inputs', description: 'Simulation clock; exported as a module clock input.', ports: [outPort('out', 'CLK')], implemented: true, synthReady: true },
  { kind: 'constant0', title: 'Logic 0', category: 'inputs', description: 'Constant low.', ports: [outPort('out', '0')], implemented: true, synthReady: true },
  { kind: 'constant1', title: 'Logic 1', category: 'inputs', description: 'Constant high.', ports: [outPort('out', '1')], implemented: true, synthReady: true },
  { kind: 'led', title: 'LED', category: 'outputs', description: 'Interactive logic indicator.', ports: [inPort('in', 'A')], implemented: true, synthReady: true },
  { kind: 'probe', title: 'Logic Probe', category: 'outputs', description: 'Named output signal probe.', ports: [inPort('in', 'A')], implemented: true, synthReady: true },
  { kind: 'and', title: 'AND', category: 'gates', description: 'Configurable multi-input AND gate.', ports: [inPort('a', 'A'), inPort('b', 'B'), outPort('out', 'Y')], configurableInputs: true, implemented: true, synthReady: true },
  { kind: 'or', title: 'OR', category: 'gates', description: 'Configurable multi-input OR gate.', ports: [inPort('a', 'A'), inPort('b', 'B'), outPort('out', 'Y')], configurableInputs: true, implemented: true, synthReady: true },
  { kind: 'not', title: 'NOT', category: 'gates', description: 'Inverter.', ports: [inPort('a', 'A'), outPort('out', 'Y')], implemented: true, synthReady: true },
  { kind: 'nand', title: 'NAND', category: 'gates', description: 'Configurable multi-input NAND gate.', ports: [inPort('a', 'A'), inPort('b', 'B'), outPort('out', 'Y')], configurableInputs: true, implemented: true, synthReady: true },
  { kind: 'nor', title: 'NOR', category: 'gates', description: 'Configurable multi-input NOR gate.', ports: [inPort('a', 'A'), inPort('b', 'B'), outPort('out', 'Y')], configurableInputs: true, implemented: true, synthReady: true },
  { kind: 'xor', title: 'XOR', category: 'gates', description: 'Configurable multi-input XOR gate.', ports: [inPort('a', 'A'), inPort('b', 'B'), outPort('out', 'Y')], configurableInputs: true, implemented: true, synthReady: true },
  { kind: 'xnor', title: 'XNOR', category: 'gates', description: 'Configurable multi-input XNOR gate.', ports: [inPort('a', 'A'), inPort('b', 'B'), outPort('out', 'Y')], configurableInputs: true, implemented: true, synthReady: true },
  { kind: 'buffer', title: 'BUFFER', category: 'gates', description: 'Non-inverting buffer.', ports: [inPort('a', 'A'), outPort('out', 'Y')], implemented: true, synthReady: true },
  { kind: 'mux2', title: '2:1 Multiplexer', category: 'combinational', description: 'One-bit 2:1 MUX.', ports: [inPort('a', 'A'), inPort('b', 'B'), inPort('sel', 'S'), outPort('out', 'Y')], implemented: true, synthReady: true },
  { kind: 'dff', title: 'D Flip-Flop', category: 'sequential', description: 'Positive-edge D flip-flop with reset and enable.', ports: [inPort('d', 'D'), inPort('clk', 'CLK', { clock: true }), inPort('reset', 'RST'), inPort('enable', 'EN'), outPort('q', 'Q')], implemented: true, synthReady: true },
  planned('adder', 'Adder', 'combinational', 'Parameterized arithmetic adder.'),
  planned('subtractor', 'Subtractor', 'combinational', 'Parameterized arithmetic subtractor.'),
  planned('comparator', 'Comparator', 'combinational', 'Width-aware comparator.'),
  planned('decoder', 'Decoder', 'combinational', 'Parameterized decoder.'),
  planned('encoder', 'Encoder', 'combinational', 'Parameterized encoder.'),
  planned('priority-encoder', 'Priority Encoder', 'combinational', 'Parameterized priority encoder.'),
  planned('demux', 'Demultiplexer', 'combinational', 'Parameterized demultiplexer.'),
  planned('alu', 'ALU', 'combinational', 'Configurable ALU.'),
  planned('jkff', 'JK Flip-Flop', 'sequential', 'JK flip-flop.'),
  planned('tff', 'T Flip-Flop', 'sequential', 'T flip-flop.'),
  planned('srff', 'SR Flip-Flop', 'sequential', 'SR flip-flop.'),
  planned('register', 'Register', 'sequential', 'Parameterized register.'),
  planned('shift-register', 'Shift Register', 'sequential', 'Parameterized shift register.'),
  planned('counter', 'Counter', 'sequential', 'Parameterized counter.'),
  planned('rom', 'ROM', 'memory', 'Parameterized ROM.'),
  planned('ram', 'RAM', 'memory', 'Parameterized RAM.'),
  planned('fifo', 'FIFO', 'memory', 'Parameterized FIFO.'),
  planned('register-file', 'Register File', 'memory', 'Parameterized register file.'),
  planned('pll', 'PLL', 'fpga', 'Symbolic FPGA PLL primitive.'),
  planned('block-ram', 'Block RAM', 'fpga', 'FPGA block RAM inference wrapper.'),
  planned('dsp', 'DSP Block', 'fpga', 'FPGA DSP inference wrapper.'),
  planned('clock-divider', 'Clock Divider', 'fpga', 'Clock divider.'),
];

export const COMPONENT_BY_KIND = Object.fromEntries(COMPONENTS.map((component) => [component.kind, component])) as Record<ComponentKind, ComponentDefinition>;

export const categoryTitles: Record<ComponentDefinition['category'], string> = {
  inputs: 'Inputs',
  outputs: 'Outputs',
  gates: 'Basic Gates',
  combinational: 'Combinational',
  sequential: 'Sequential',
  memory: 'Memory',
  fpga: 'FPGA-oriented',
};

export function getPorts(kind: ComponentKind, inputs = 2): PortDefinition[] {
  const definition = COMPONENT_BY_KIND[kind];
  if (!definition.configurableInputs || inputs <= 2) return definition.ports;
  const dynamicInputs = Array.from({ length: inputs }, (_, index) => inPort(`in${index}`, `I${index}`));
  return [...dynamicInputs, outPort('out', 'Y')];
}

export function isSequential(kind: ComponentKind): boolean {
  return kind === 'dff' || kind === 'jkff' || kind === 'tff' || kind === 'srff' || kind === 'register' || kind === 'shift-register' || kind === 'counter';
}
