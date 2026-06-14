import type { Edge, Node, XYPosition } from '@xyflow/react';

export type LogicValue = 0 | 1 | 'X';
export type PortDirection = 'input' | 'output';
export type ComponentCategory =
  | 'inputs'
  | 'outputs'
  | 'gates'
  | 'combinational'
  | 'sequential'
  | 'memory'
  | 'fpga';

export type ComponentKind =
  | 'toggle'
  | 'button'
  | 'clock'
  | 'constant0'
  | 'constant1'
  | 'led'
  | 'probe'
  | 'and'
  | 'or'
  | 'not'
  | 'nand'
  | 'nor'
  | 'xor'
  | 'xnor'
  | 'buffer'
  | 'mux2'
  | 'dff'
  | 'jkff'
  | 'tff'
  | 'srff'
  | 'register'
  | 'shift-register'
  | 'counter'
  | 'adder'
  | 'subtractor'
  | 'comparator'
  | 'decoder'
  | 'encoder'
  | 'priority-encoder'
  | 'demux'
  | 'alu'
  | 'rom'
  | 'ram'
  | 'fifo'
  | 'register-file'
  | 'pll'
  | 'block-ram'
  | 'dsp'
  | 'clock-divider';

export interface PortDefinition {
  id: string;
  label: string;
  direction: PortDirection;
  required?: boolean;
  clock?: boolean;
}

export interface ComponentDefinition {
  kind: ComponentKind;
  title: string;
  category: ComponentCategory;
  description: string;
  ports: PortDefinition[];
  configurableInputs?: boolean;
  implemented: boolean;
  synthReady: boolean;
}

export interface ComponentParams {
  value?: LogicValue;
  inputs?: number;
  delay?: number;
  periodMs?: number;
  width?: number;
  depth?: number;
  enable?: boolean;
  reset?: boolean;
  [key: string]: string | number | boolean | undefined;
}

export interface CircuitNodeData extends Record<string, unknown> {
  kind: ComponentKind;
  label: string;
  rotation: number;
  params: ComponentParams;
}

export type CircuitNode = Node<CircuitNodeData, 'circuit'>;
export type CircuitEdge = Edge;

export interface CircuitProject {
  schemaVersion: 1;
  id: string;
  name: string;
  moduleName: string;
  createdAt: string;
  updatedAt: string;
  nodes: CircuitNode[];
  edges: CircuitEdge[];
}

export interface SimulationResult {
  nodeOutputs: Record<string, Record<string, LogicValue>>;
  nodeInputs: Record<string, Record<string, LogicValue>>;
  edgeValues: Record<string, LogicValue>;
}

export interface WaveSample {
  time: number;
  values: Record<string, LogicValue>;
}

export interface Diagnostic {
  id: string;
  severity: 'error' | 'warning' | 'info';
  code:
    | 'FLOATING_INPUT'
    | 'UNCONNECTED_OUTPUT'
    | 'MULTIPLE_DRIVERS'
    | 'COMBINATIONAL_LOOP'
    | 'INVALID_CLOCK'
    | 'UNSUPPORTED_COMPONENT';
  message: string;
  nodeIds: string[];
  edgeIds?: string[];
}

export interface ConsoleEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warning' | 'error' | 'success';
  message: string;
}

export interface ParsedCircuit {
  moduleName: string;
  nodes: CircuitNode[];
  edges: CircuitEdge[];
}

export interface AddNodeOptions {
  kind: ComponentKind;
  position: XYPosition;
  label?: string;
}
