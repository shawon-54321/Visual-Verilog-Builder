import { addEdge, applyEdgeChanges, applyNodeChanges, type Connection, type EdgeChange, type NodeChange, type XYPosition } from '@xyflow/react';
import { create } from 'zustand';
import { COMPONENT_BY_KIND } from '../data/componentRegistry';
import { autoLayoutCircuit } from '../core/autoLayout';
import { evaluateCircuit, nextSequentialState, signalSnapshot } from '../core/simulator';
import { validateCircuit } from '../core/validator';
import type {
  CircuitEdge,
  CircuitNode,
  CircuitProject,
  ComponentKind,
  ConsoleEntry,
  Diagnostic,
  LogicValue,
  SimulationResult,
  WaveSample,
} from '../types/circuit';

type SimulationMode = 'slow' | 'normal' | 'fast' | 'step';
type BottomTab = 'console' | 'waveform' | 'verilog';
interface Snapshot { nodes: CircuitNode[]; edges: CircuitEdge[] }

interface CircuitStore {
  projectId: string;
  projectName: string;
  moduleName: string;
  createdAt: string;
  nodes: CircuitNode[];
  edges: CircuitEdge[];
  selectedNodeIds: string[];
  selectedEdgeIds: string[];
  history: Snapshot[];
  future: Snapshot[];
  clipboard: CircuitNode[];
  simulation: SimulationResult;
  diagnostics: Diagnostic[];
  sequentialState: Record<string, LogicValue>;
  previousClocks: Record<string, LogicValue>;
  waveSamples: WaveSample[];
  simTime: number;
  running: boolean;
  simulationMode: SimulationMode;
  logs: ConsoleEntry[];
  bottomTab: BottomTab;
  generatedVerilog: string;
  onNodesChange: (changes: NodeChange<CircuitNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<CircuitEdge>[]) => void;
  onConnect: (connection: Connection) => void;
  checkpoint: () => void;
  setSelection: (nodeIds: string[], edgeIds: string[]) => void;
  addNode: (kind: ComponentKind, position?: XYPosition) => void;
  rearrangeNodes: () => void;
  deleteSelected: () => void;
  rotateSelected: () => void;
  copySelected: () => void;
  pasteClipboard: () => void;
  undo: () => void;
  redo: () => void;
  toggleInput: (nodeId: string, forceValue?: LogicValue) => void;
  setNodeLabel: (nodeId: string, label: string) => void;
  setNodeParam: (nodeId: string, key: string, value: string | number | boolean | LogicValue) => void;
  setProjectName: (name: string) => void;
  setModuleName: (name: string) => void;
  setSimulationMode: (mode: SimulationMode) => void;
  setRunning: (running: boolean) => void;
  stepSimulation: () => void;
  clearWaveforms: () => void;
  setBottomTab: (tab: BottomTab) => void;
  setGeneratedVerilog: (code: string) => void;
  loadDemo: () => void;
  newProject: () => void;
  loadProject: (project: CircuitProject) => void;
  toProject: () => CircuitProject;
  importCircuit: (nodes: CircuitNode[], edges: CircuitEdge[], moduleName?: string) => void;
}

const now = () => new Date().toISOString();
const projectId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `project-${Date.now()}`);
const clone = <T,>(value: T): T => structuredClone(value);
const log = (message: string, level: ConsoleEntry['level'] = 'info'): ConsoleEntry => ({ id: `${Date.now()}-${Math.random()}`, timestamp: new Date().toLocaleTimeString(), level, message });

function defaultParams(kind: ComponentKind) {
  return {
    value: 0 as LogicValue,
    inputs: ['not', 'buffer'].includes(kind) ? 1 : 2,
    delay: 0,
    periodMs: 500,
    width: 1,
    depth: 16,
  };
}

function makeNode(kind: ComponentKind, index: number, position: XYPosition): CircuitNode {
  return {
    id: `${kind}-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'circuit',
    position,
    data: {
      kind,
      label: `${COMPONENT_BY_KIND[kind].title.replace(/[^a-zA-Z0-9]+/g, '_')}_${index}`,
      rotation: 0,
      params: defaultParams(kind),
    },
  };
}

function seedCircuit(): { nodes: CircuitNode[]; edges: CircuitEdge[] } {
  const nodes: CircuitNode[] = [
    { id: 'input-a', type: 'circuit', position: { x: 80, y: 90 }, data: { kind: 'toggle', label: 'A', rotation: 0, params: defaultParams('toggle') } },
    { id: 'input-b', type: 'circuit', position: { x: 80, y: 230 }, data: { kind: 'toggle', label: 'B', rotation: 0, params: defaultParams('toggle') } },
    { id: 'gate-and', type: 'circuit', position: { x: 360, y: 155 }, data: { kind: 'and', label: 'AND1', rotation: 0, params: defaultParams('and') } },
    { id: 'output-y', type: 'circuit', position: { x: 650, y: 155 }, data: { kind: 'led', label: 'Y', rotation: 0, params: defaultParams('led') } },
  ];
  const edges: CircuitEdge[] = [
    { id: 'edge-a-and', source: 'input-a', sourceHandle: 'out', target: 'gate-and', targetHandle: 'a', type: 'smoothstep' },
    { id: 'edge-b-and', source: 'input-b', sourceHandle: 'out', target: 'gate-and', targetHandle: 'b', type: 'smoothstep' },
    { id: 'edge-and-y', source: 'gate-and', sourceHandle: 'out', target: 'output-y', targetHandle: 'in', type: 'smoothstep' },
  ];
  return { nodes, edges };
}

function calculated(nodes: CircuitNode[], edges: CircuitEdge[], sequentialState: Record<string, LogicValue> = {}) {
  const simulation = evaluateCircuit(nodes, edges, sequentialState);
  return { simulation, diagnostics: validateCircuit(nodes, edges) };
}

const initialProjectId = projectId();
const initialCreatedAt = now();
const initial = seedCircuit();
const initialCalculated = calculated(initial.nodes, initial.edges);

export const useCircuitStore = create<CircuitStore>()((set, get) => ({
  projectId: initialProjectId,
  projectName: 'AND Gate Demo',
  moduleName: 'and_gate_demo',
  createdAt: initialCreatedAt,
  nodes: initial.nodes,
  edges: initial.edges,
  selectedNodeIds: [],
  selectedEdgeIds: [],
  history: [],
  future: [],
  clipboard: [],
  simulation: initialCalculated.simulation,
  diagnostics: initialCalculated.diagnostics,
  sequentialState: {},
  previousClocks: {},
  waveSamples: [{ time: 0, values: signalSnapshot(initial.nodes, initialCalculated.simulation) }],
  simTime: 0,
  running: false,
  simulationMode: 'normal',
  logs: [log('Loaded AND gate demonstration project.', 'success')],
  bottomTab: 'console',
  generatedVerilog: '',

  checkpoint: () => set((state) => ({ history: [...state.history.slice(-39), { nodes: clone(state.nodes), edges: clone(state.edges) }], future: [] })),

  onNodesChange: (changes) => set((state) => {
    const nodes = applyNodeChanges(changes, state.nodes);
    return { nodes, ...calculated(nodes, state.edges, state.sequentialState) };
  }),

  onEdgesChange: (changes) => set((state) => {
    const edges = applyEdgeChanges(changes, state.edges);
    return { edges, ...calculated(state.nodes, edges, state.sequentialState) };
  }),

  onConnect: (connection) => {
    if (!connection.source || !connection.target) return;
    get().checkpoint();
    set((state) => {
      const edges = addEdge({ ...connection, id: `edge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, type: 'smoothstep' }, state.edges);
      return { edges, logs: [...state.logs, log('Connected a net.')], ...calculated(state.nodes, edges, state.sequentialState) };
    });
  },

  setSelection: (selectedNodeIds, selectedEdgeIds) => set({ selectedNodeIds, selectedEdgeIds }),

  addNode: (kind, position = { x: 250, y: 140 }) => {
    const definition = COMPONENT_BY_KIND[kind];
    if (!definition.implemented) {
      set((state) => ({ logs: [...state.logs, log(`${definition.title} is a roadmap component and is not enabled in this release.`, 'warning')] }));
      return;
    }
    get().checkpoint();
    set((state) => {
      const count = state.nodes.filter((node) => node.data.kind === kind).length + 1;
      const node = makeNode(kind, count, position);
      const nodes = [...state.nodes, node];
      return { nodes, selectedNodeIds: [node.id], logs: [...state.logs, log(`Added ${definition.title}.`, 'success')], ...calculated(nodes, state.edges, state.sequentialState) };
    });
  },

  rearrangeNodes: () => {
    if (get().nodes.length < 2) return;
    get().checkpoint();
    set((state) => ({
      nodes: autoLayoutCircuit(state.nodes, state.edges),
      logs: [...state.logs, log('Rearranged circuit layout.', 'success')],
    }));
  },

  deleteSelected: () => {
    const { selectedNodeIds, selectedEdgeIds } = get();
    if (!selectedNodeIds.length && !selectedEdgeIds.length) return;
    get().checkpoint();
    set((state) => {
      const nodes = state.nodes.filter((node) => !state.selectedNodeIds.includes(node.id));
      const edges = state.edges.filter((edge) => !state.selectedEdgeIds.includes(edge.id) && !state.selectedNodeIds.includes(edge.source) && !state.selectedNodeIds.includes(edge.target));
      return { nodes, edges, selectedNodeIds: [], selectedEdgeIds: [], logs: [...state.logs, log('Deleted selected circuit items.')], ...calculated(nodes, edges, state.sequentialState) };
    });
  },

  rotateSelected: () => {
    if (!get().selectedNodeIds.length) return;
    get().checkpoint();
    set((state) => {
      const nodes = state.nodes.map((node) => state.selectedNodeIds.includes(node.id) ? { ...node, data: { ...node.data, rotation: (node.data.rotation + 90) % 360 } } : node);
      return { nodes, ...calculated(nodes, state.edges, state.sequentialState) };
    });
  },

  copySelected: () => set((state) => ({ clipboard: clone(state.nodes.filter((node) => state.selectedNodeIds.includes(node.id))), logs: [...state.logs, log('Copied selected components.')] })),

  pasteClipboard: () => {
    if (!get().clipboard.length) return;
    get().checkpoint();
    set((state) => {
      const pasted = state.clipboard.map((node, index) => ({ ...clone(node), id: `${node.data.kind}-${Date.now()}-${index}`, position: { x: node.position.x + 40, y: node.position.y + 40 }, selected: true }));
      const nodes = [...state.nodes.map((node) => ({ ...node, selected: false })), ...pasted];
      return { nodes, selectedNodeIds: pasted.map((node) => node.id), logs: [...state.logs, log(`Pasted ${pasted.length} component(s).`, 'success')], ...calculated(nodes, state.edges, state.sequentialState) };
    });
  },

  undo: () => set((state) => {
    const previous = state.history.at(-1);
    if (!previous) return state;
    const history = state.history.slice(0, -1);
    const future = [{ nodes: clone(state.nodes), edges: clone(state.edges) }, ...state.future.slice(0, 39)];
    return { nodes: clone(previous.nodes), edges: clone(previous.edges), history, future, selectedNodeIds: [], selectedEdgeIds: [], logs: [...state.logs, log('Undo.')], ...calculated(previous.nodes, previous.edges, state.sequentialState) };
  }),

  redo: () => set((state) => {
    const next = state.future[0];
    if (!next) return state;
    const history = [...state.history, { nodes: clone(state.nodes), edges: clone(state.edges) }];
    return { nodes: clone(next.nodes), edges: clone(next.edges), history, future: state.future.slice(1), selectedNodeIds: [], selectedEdgeIds: [], logs: [...state.logs, log('Redo.')], ...calculated(next.nodes, next.edges, state.sequentialState) };
  }),

  toggleInput: (nodeId, forceValue) => set((state) => {
    const nodes = state.nodes.map((node) => {
      if (node.id !== nodeId || !['toggle', 'button', 'clock'].includes(node.data.kind)) return node;
      const previous = (node.data.params.value ?? 0) as LogicValue;
      return { ...node, data: { ...node.data, params: { ...node.data.params, value: forceValue ?? (previous === 1 ? 0 : 1) } } };
    });
    const simulation = evaluateCircuit(nodes, state.edges, state.sequentialState);
    return { nodes, simulation, diagnostics: validateCircuit(nodes, state.edges) };
  }),

  setNodeLabel: (nodeId, labelValue) => {
    get().checkpoint();
    set((state) => {
      const nodes = state.nodes.map((node) => node.id === nodeId ? { ...node, data: { ...node.data, label: labelValue || node.data.label } } : node);
      return { nodes, ...calculated(nodes, state.edges, state.sequentialState) };
    });
  },

  setNodeParam: (nodeId, key, value) => {
    get().checkpoint();
    set((state) => {
      const nodes = state.nodes.map((node) => node.id === nodeId ? { ...node, data: { ...node.data, params: { ...node.data.params, [key]: value } } } : node);
      return { nodes, ...calculated(nodes, state.edges, state.sequentialState) };
    });
  },

  setProjectName: (projectName) => set({ projectName }),
  setModuleName: (moduleName) => set({ moduleName }),
  setSimulationMode: (simulationMode) => set({ simulationMode, running: simulationMode === 'step' ? false : get().running }),
  setRunning: (running) => set({ running }),

  stepSimulation: () => set((state) => {
    const nodes = state.nodes.map((node) => node.data.kind === 'clock'
      ? { ...node, data: { ...node.data, params: { ...node.data.params, value: (node.data.params.value === 1 ? 0 : 1) as LogicValue } } }
      : node);
    const preSimulation = evaluateCircuit(nodes, state.edges, state.sequentialState);
    const nextState = nextSequentialState(nodes, preSimulation, state.sequentialState, state.previousClocks);
    const simulation = evaluateCircuit(nodes, state.edges, nextState.sequentialState);
    const simTime = state.simTime + 1;
    const waveSamples = [...state.waveSamples.slice(-119), { time: simTime, values: signalSnapshot(nodes, simulation) }];
    return { nodes, simulation, diagnostics: validateCircuit(nodes, state.edges), sequentialState: nextState.sequentialState, previousClocks: nextState.previousClocks, simTime, waveSamples };
  }),

  clearWaveforms: () => set((state) => ({ waveSamples: [{ time: state.simTime, values: signalSnapshot(state.nodes, state.simulation) }] })),
  setBottomTab: (bottomTab) => set({ bottomTab }),
  setGeneratedVerilog: (generatedVerilog) => set({ generatedVerilog, bottomTab: 'verilog' }),

  loadDemo: () => set((state) => {
    const demo = seedCircuit();
    const result = calculated(demo.nodes, demo.edges);
    return { nodes: demo.nodes, edges: demo.edges, projectName: 'AND Gate Demo', moduleName: 'and_gate_demo', selectedNodeIds: [], selectedEdgeIds: [], history: [], future: [], sequentialState: {}, previousClocks: {}, simTime: 0, waveSamples: [{ time: 0, values: signalSnapshot(demo.nodes, result.simulation) }], logs: [...state.logs, log('Reloaded demonstration circuit.', 'success')], ...result };
  }),

  newProject: () => set((state) => {
    const createdAt = now();
    return { projectId: projectId(), projectName: 'Untitled Project', moduleName: 'visual_circuit', createdAt, nodes: [], edges: [], selectedNodeIds: [], selectedEdgeIds: [], history: [], future: [], sequentialState: {}, previousClocks: {}, simulation: evaluateCircuit([], []), diagnostics: [], waveSamples: [], simTime: 0, running: false, logs: [...state.logs, log('Created a new blank project.', 'success')] };
  }),

  loadProject: (project) => set((state) => {
    const result = calculated(project.nodes, project.edges);
    return { projectId: project.id, projectName: project.name, moduleName: project.moduleName, createdAt: project.createdAt, nodes: project.nodes, edges: project.edges, selectedNodeIds: [], selectedEdgeIds: [], history: [], future: [], sequentialState: {}, previousClocks: {}, simTime: 0, waveSamples: [{ time: 0, values: signalSnapshot(project.nodes, result.simulation) }], logs: [...state.logs, log(`Opened ${project.name}.`, 'success')], ...result };
  }),

  toProject: () => {
    const state = get();
    return { schemaVersion: 1, id: state.projectId, name: state.projectName, moduleName: state.moduleName, createdAt: state.createdAt, updatedAt: now(), nodes: clone(state.nodes), edges: clone(state.edges) };
  },

  importCircuit: (nodes, edges, moduleName) => set((state) => {
    const result = calculated(nodes, edges);
    return { nodes, edges, moduleName: moduleName ?? state.moduleName, selectedNodeIds: [], selectedEdgeIds: [], history: [], future: [], sequentialState: {}, previousClocks: {}, simTime: 0, waveSamples: [{ time: 0, values: signalSnapshot(nodes, result.simulation) }], logs: [...state.logs, log('Imported a circuit.', 'success')], ...result };
  }),
}));
