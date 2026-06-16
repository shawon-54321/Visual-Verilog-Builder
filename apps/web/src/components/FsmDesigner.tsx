import { useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  reconnectEdge,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type NodeProps,
} from '@xyflow/react';
import { generateAsmSystemVerilog, type AsmTransition } from '../core/asmGenerator';
import {
  type FsmDefinition,
  type FsmSignal,
  type FsmState,
} from '../core/fsmGenerator';

const emptyDefinition = (): FsmDefinition => ({
  moduleName: '',
  clockName: '',
  resetName: '',
  resetType: 'active-low',
  resetStyle: 'asynchronous',
  resetStateId: '',
  caseStyle: 'case',
  inputs: [],
  outputs: [],
  states: [],
});

const itemId = (prefix: string) => (
  globalThis.crypto?.randomUUID
    ? `${prefix}-${globalThis.crypto.randomUUID()}`
    : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
);

type BottomTab = 'generate' | 'verilog';
type AsmDesignerStyle = CSSProperties & {
  '--asm-bottom-height': string;
};

type AsmNodeData = Record<string, unknown> & {
  label: string;
  outputRows?: Array<{ id: string; name: string; value: string }>;
  onLabelChange?: (value: string) => void;
  onOutputChange?: (outputId: string, value: string) => void;
};
type AsmNode = Node<AsmNodeData, 'asmState' | 'asmTransition'>;

function AsmStateNode({ data }: NodeProps<AsmNode>) {
  return (
    <div className="asm-state-node">
      <Handle id="in" type="target" position={Position.Top} />
      <input
        className="asm-node-title nodrag"
        value={data.label}
        onChange={(event) => data.onLabelChange?.(event.target.value)}
        placeholder="STATE"
      />
      <div className="asm-state-outputs">
        {(data.outputRows ?? []).map((output) => (
          <label key={output.id}>
            <span>{output.name || 'output'}</span>
            <input
              className="nodrag"
              value={output.value}
              onChange={(event) => data.onOutputChange?.(output.id, event.target.value)}
              placeholder="0"
            />
          </label>
        ))}
      </div>
      <Handle id="out" type="source" position={Position.Bottom} />
    </div>
  );
}

function AsmTransitionNode({ data }: NodeProps<AsmNode>) {
  return (
    <div className="asm-transition-node-wrap">
      <Handle id="in" type="target" position={Position.Top} />
      <Handle id="false" type="source" position={Position.Left} />
      <div className="asm-transition-node">
        <input
          className="nodrag"
          value={data.label}
          onChange={(event) => data.onLabelChange?.(event.target.value)}
          placeholder="condition"
        />
      </div>
      <Handle id="true" type="source" position={Position.Right} />
      <span className="asm-handle-label asm-handle-label-true">T</span>
      <span className="asm-handle-label asm-handle-label-false">F</span>
    </div>
  );
}

const asmNodeTypes = { asmState: AsmStateNode, asmTransition: AsmTransitionNode };

function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function FsmDesigner() {
  const sideResizeRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);
  const bottomResizeRef = useRef<{ pointerId: number; startY: number; startHeight: number } | null>(null);
  const [definition, setDefinition] = useState<FsmDefinition>(emptyDefinition);
  const [generatedCode, setGeneratedCode] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [errorPopupOpen, setErrorPopupOpen] = useState(false);
  const [copyLabel, setCopyLabel] = useState('Copy RTL');
  const [bottomTab, setBottomTab] = useState<BottomTab>('generate');
  const [pendingInputName, setPendingInputName] = useState('');
  const [pendingOutputName, setPendingOutputName] = useState('');
  const [pendingStateName, setPendingStateName] = useState('');
  const [pendingTransitionCondition, setPendingTransitionCondition] = useState('');
  const [transitions, setTransitions] = useState<AsmTransition[]>([]);
  const [asmNodes, setAsmNodes] = useState<AsmNode[]>([]);
  const [asmEdges, setAsmEdges] = useState<Edge[]>([]);
  const [selectedEdgeIds, setSelectedEdgeIds] = useState<string[]>([]);
  const [sideMenuWidth, setSideMenuWidth] = useState(330);
  const [bottomDockHeight, setBottomDockHeight] = useState(170);

  const setSelectedEdges = (edgeIds: string[]) => {
    setSelectedEdgeIds((current) => {
      if (current.length === edgeIds.length && current.every((edgeId, index) => edgeId === edgeIds[index])) {
        return current;
      }
      return edgeIds;
    });
  };

  const showErrors = (messages: string[]) => {
    setErrors(messages);
    setErrorPopupOpen(messages.length > 0);
  };

  const clearValidation = () => {
    setGeneratedCode('');
    showErrors([]);
  };

  const clampSideMenuWidth = (width: number) => Math.min(Math.max(width, 240), 520);
  const clampBottomDockHeight = (height: number) => Math.min(Math.max(height, 118), 420);

  const onSideResizePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    sideResizeRef.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: sideMenuWidth };
    event.currentTarget.setPointerCapture(event.pointerId);
    document.body.classList.add('resizing-asm-side');
  };

  const onSideResizePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const resize = sideResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    setSideMenuWidth(clampSideMenuWidth(resize.startWidth + event.clientX - resize.startX));
  };

  const finishSideResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (sideResizeRef.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    sideResizeRef.current = null;
    document.body.classList.remove('resizing-asm-side');
  };

  const onBottomResizePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    bottomResizeRef.current = { pointerId: event.pointerId, startY: event.clientY, startHeight: bottomDockHeight };
    event.currentTarget.setPointerCapture(event.pointerId);
    document.body.classList.add('resizing-asm-bottom');
  };

  const onBottomResizePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const resize = bottomResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    setBottomDockHeight(clampBottomDockHeight(resize.startHeight + resize.startY - event.clientY));
  };

  const finishBottomResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (bottomResizeRef.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    bottomResizeRef.current = null;
    document.body.classList.remove('resizing-asm-bottom');
  };

  const updateDefinition = (update: (current: FsmDefinition) => FsmDefinition) => {
    setDefinition((current) => update(current));
    clearValidation();
  };

  const setModuleField = <Key extends keyof Pick<
    FsmDefinition,
    'moduleName' | 'clockName' | 'resetName' | 'resetType' | 'resetStyle' | 'resetStateId' | 'caseStyle'
  >>(key: Key, value: FsmDefinition[Key]) => {
    updateDefinition((current) => ({ ...current, [key]: value }));
  };

  const clearAll = () => {
    setDefinition(emptyDefinition());
    setGeneratedCode('');
    setCopyLabel('Copy RTL');
    setPendingInputName('');
    setPendingOutputName('');
    setPendingStateName('');
    setPendingTransitionCondition('');
    setTransitions([]);
    setAsmNodes([]);
    setAsmEdges([]);
    setSelectedEdgeIds([]);
    showErrors([]);
    setBottomTab('generate');
  };

  const addSignal = (direction: 'inputs' | 'outputs') => {
    const pendingName = direction === 'inputs' ? pendingInputName.trim() : pendingOutputName.trim();
    const label = direction === 'inputs' ? 'input' : 'output';
    const existingNames = definition[direction].map((signal) => signal.name.trim());

    if (!pendingName) {
      showErrors([`Empty ${label} name.`]);
      return;
    }
    if (existingNames.includes(pendingName)) {
      showErrors([`Duplicate ${label} name "${pendingName}".`]);
      return;
    }

    const signal: FsmSignal = { id: itemId(label), name: pendingName, width: 1 };
    updateDefinition((current) => {
      const states = direction === 'outputs'
        ? current.states.map((state) => ({
          ...state,
          outputExpressions: { ...state.outputExpressions, [signal.id]: '0' },
        }))
        : current.states;
      return { ...current, [direction]: [...current[direction], signal], states };
    });
    if (direction === 'inputs') setPendingInputName('');
    else setPendingOutputName('');
  };

  const updateSignal = (direction: 'inputs' | 'outputs', signalId: string, update: Partial<FsmSignal>) => {
    updateDefinition((current) => ({
      ...current,
      [direction]: current[direction].map((signal) => signal.id === signalId ? { ...signal, ...update } : signal),
    }));
  };

  const removeSignal = (direction: 'inputs' | 'outputs', signalId: string) => {
    updateDefinition((current) => ({
      ...current,
      [direction]: current[direction].filter((signal) => signal.id !== signalId),
      states: direction === 'outputs'
        ? current.states.map((state) => {
          const outputExpressions = { ...state.outputExpressions };
          delete outputExpressions[signalId];
          return { ...state, outputExpressions };
        })
        : current.states,
    }));
  };

  const addState = () => {
    const stateName = pendingStateName.trim();
    if (!stateName) {
      showErrors(['Empty state name.']);
      return;
    }
    if (definition.states.some((state) => state.name.trim() === stateName)) {
      showErrors([`Duplicate state name "${stateName}".`]);
      return;
    }

    const state: FsmState = {
      id: itemId('state'),
      name: stateName,
      encoding: '',
      transitionCondition: '',
      trueStateId: '',
      falseStateId: '',
      outputExpressions: Object.fromEntries(definition.outputs.map((output) => [output.id, '0'])),
    };
    state.trueStateId = state.id;
    state.falseStateId = state.id;
    updateDefinition((current) => ({
      ...current,
      states: [...current.states, state],
      resetStateId: current.resetStateId || state.id,
    }));
    setAsmNodes((nodes) => [...nodes, {
      id: state.id,
      type: 'asmState',
      position: { x: 140, y: 90 + nodes.length * 150 },
      data: { label: state.name },
    }]);
    setPendingStateName('');
  };

  const updateState = (stateId: string, update: Partial<FsmState>) => {
    updateDefinition((current) => ({
      ...current,
      states: current.states.map((state) => state.id === stateId ? { ...state, ...update } : state),
    }));
  };

  const removeState = (stateId: string) => {
    updateDefinition((current) => {
      const states = current.states.filter((state) => state.id !== stateId);
      const fallbackStateId = states[0]?.id ?? '';
      return {
        ...current,
        states: states.map((state) => ({
          ...state,
          trueStateId: state.trueStateId === stateId ? fallbackStateId : state.trueStateId,
          falseStateId: state.falseStateId === stateId ? fallbackStateId : state.falseStateId,
        })),
        resetStateId: current.resetStateId === stateId ? fallbackStateId : current.resetStateId,
      };
    });
    setAsmNodes((nodes) => nodes.filter((node) => node.id !== stateId));
    setAsmEdges((edges) => edges.filter((edge) => edge.source !== stateId && edge.target !== stateId));
    setSelectedEdgeIds((edgeIds) => edgeIds.filter((edgeId) => asmEdges.some((edge) => edge.id === edgeId && edge.source !== stateId && edge.target !== stateId)));
  };

  const updateOutputExpression = (stateId: string, outputId: string, expression: string) => {
    updateDefinition((current) => ({
      ...current,
      states: current.states.map((state) => state.id === stateId
        ? { ...state, outputExpressions: { ...state.outputExpressions, [outputId]: expression } }
        : state),
    }));
  };

  const addTransition = () => {
    const condition = pendingTransitionCondition.trim();
    if (!condition) {
      showErrors(['Empty transition condition.']);
      return;
    }
    if (transitions.some((transition) => transition.condition.trim() === condition)) {
      showErrors([`Duplicate transition condition "${condition}".`]);
      return;
    }

    const transition: AsmTransition = { id: itemId('transition'), condition };
    setTransitions((items) => [...items, transition]);
    setAsmNodes((nodes) => [...nodes, {
      id: transition.id,
      type: 'asmTransition',
      position: { x: 430, y: 130 + nodes.length * 140 },
      data: { label: transition.condition },
    }]);
    setPendingTransitionCondition('');
    clearValidation();
  };

  const updateTransition = (transitionId: string, condition: string) => {
    setTransitions((items) => items.map((transition) => transition.id === transitionId ? { ...transition, condition } : transition));
    clearValidation();
  };

  const removeTransition = (transitionId: string) => {
    setTransitions((items) => items.filter((transition) => transition.id !== transitionId));
    setAsmNodes((nodes) => nodes.filter((node) => node.id !== transitionId));
    setAsmEdges((edges) => edges.filter((edge) => edge.source !== transitionId && edge.target !== transitionId));
    setSelectedEdgeIds((edgeIds) => edgeIds.filter((edgeId) => asmEdges.some((edge) => edge.id === edgeId && edge.source !== transitionId && edge.target !== transitionId)));
    clearValidation();
  };

  const nodeKind = (nodeId: string) => asmNodes.find((node) => node.id === nodeId)?.type;

  const onAsmNodesChange = (changes: NodeChange<AsmNode>[]) => setAsmNodes((nodes) => applyNodeChanges(changes, nodes));
  const onAsmEdgesChange = (changes: EdgeChange<Edge>[]) => {
    setAsmEdges((edges) => applyEdgeChanges(changes, edges));
    clearValidation();
  };

  const deleteSelectedConnections = () => {
    if (!selectedEdgeIds.length) return;
    setAsmEdges((edges) => edges.filter((edge) => !selectedEdgeIds.includes(edge.id)));
    setSelectedEdgeIds([]);
    clearValidation();
  };

  const validateConnection = (connection: Connection) => {
    if (!connection.source || !connection.target) {
      return 'Invalid connection.';
    }
    if (connection.source === connection.target) {
      return 'Invalid connection: a node cannot connect to itself.';
    }

    const sourceKind = nodeKind(connection.source);
    const targetKind = nodeKind(connection.target);
    const sourceHandle = connection.sourceHandle ?? 'out';
    if (!sourceKind || !targetKind) {
      return 'Invalid connection: source or target node is missing.';
    }
    if (sourceKind === 'asmState' && sourceHandle !== 'out') {
      return 'Invalid connection: states must connect from the bottom output handle.';
    }
    if (sourceKind === 'asmTransition' && sourceHandle !== 'true' && sourceHandle !== 'false') {
      return 'Invalid connection: transitions must connect from T or F handles.';
    }
    return '';
  };

  const onAsmConnect = (connection: Connection) => {
    const error = validateConnection(connection);
    if (error) {
      showErrors([error]);
      return;
    }
    const sourceHandle = connection.sourceHandle ?? 'out';
    const label = sourceHandle === 'true' ? 'T' : sourceHandle === 'false' ? 'F' : undefined;
    setAsmEdges((edges) => addEdge({
      ...connection,
      id: `asm-edge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'smoothstep',
      label,
    }, edges.filter((edge) => !(edge.source === connection.source && (edge.sourceHandle ?? 'out') === sourceHandle))));
    clearValidation();
  };

  const onAsmReconnect = (oldEdge: Edge, connection: Connection) => {
    const error = validateConnection(connection);
    if (error) {
      showErrors([error]);
      return;
    }
    const sourceHandle = connection.sourceHandle ?? oldEdge.sourceHandle ?? 'out';
    const label = sourceHandle === 'true' ? 'T' : sourceHandle === 'false' ? 'F' : undefined;
    setAsmEdges((edges) => reconnectEdge(oldEdge, { ...connection, sourceHandle }, edges).map((edge) => (
      edge.id === oldEdge.id ? { ...edge, label } : edge
    )));
    clearValidation();
  };

  const rearrangeAsmChart = () => {
    const nodeById = new Map(asmNodes.map((node) => [node.id, node]));
    const orderedIds: string[] = [];
    const visit = (nodeId: string | undefined) => {
      if (!nodeId || !nodeById.has(nodeId) || orderedIds.includes(nodeId)) return;
      orderedIds.push(nodeId);
      const outgoing = asmEdges
        .filter((edge) => edge.source === nodeId)
        .sort((left, right) => {
          const weight = (handle?: string | null) => handle === 'false' ? 0 : handle === 'out' ? 1 : 2;
          return weight(left.sourceHandle) - weight(right.sourceHandle);
        });
      outgoing.forEach((edge) => visit(edge.target));
    };

    visit(definition.resetStateId || definition.states[0]?.id || asmNodes[0]?.id);
    asmNodes.forEach((node) => visit(node.id));

    setAsmNodes((nodes) => nodes.map((node) => {
      const index = Math.max(0, orderedIds.indexOf(node.id));
      return {
        ...node,
        position: {
          x: node.type === 'asmTransition' ? 360 : 330,
          y: 80 + index * 145,
        },
      };
    }));
    clearValidation();
  };

  const generate = () => {
    const result = generateAsmSystemVerilog({
      module: {
        moduleName: definition.moduleName,
        clockName: definition.clockName,
        resetName: definition.resetName,
        resetType: definition.resetType,
        resetStyle: definition.resetStyle,
        resetStateId: definition.resetStateId,
      },
      inputs: definition.inputs,
      outputs: definition.outputs,
      states: definition.states.map((state) => ({ id: state.id, name: state.name, outputs: state.outputExpressions })),
      transitions,
      connections: asmEdges,
    });
    setGeneratedCode(result.code);
    showErrors(result.errors.length ? ['Cannot generate Verilog because ASM is incomplete.', ...result.errors] : []);
    if (!result.errors.length) setBottomTab('verilog');
  };

  const copyCode = async () => {
    if (!generatedCode) return;
    await navigator.clipboard.writeText(generatedCode);
    setCopyLabel('Copied');
    window.setTimeout(() => setCopyLabel('Copy RTL'), 1200);
  };

  const downloadCode = () => {
    if (!generatedCode) return;
    downloadText(`${definition.moduleName || 'asm_chart'}.sv`, generatedCode);
  };

  const flowNodes: AsmNode[] = useMemo(() => asmNodes.map((node) => {
    if (node.type === 'asmState') {
      const state = definition.states.find((item) => item.id === node.id);
      return {
        ...node,
        data: {
          ...node.data,
          label: state?.name ?? '',
          outputRows: definition.outputs.map((output) => ({
            id: output.id,
            name: output.name,
            value: state?.outputExpressions[output.id] ?? '0',
          })),
          onLabelChange: (value: string) => updateState(node.id, { name: value }),
          onOutputChange: (outputId: string, value: string) => updateOutputExpression(node.id, outputId, value),
        },
      };
    }

    const transition = transitions.find((item) => item.id === node.id);
    return {
      ...node,
      data: {
        ...node.data,
        label: transition?.condition ?? '',
        onLabelChange: (value: string) => updateTransition(node.id, value),
      },
    };
  }), [asmNodes, definition.outputs, definition.states, transitions]);
  const designerStyle: AsmDesignerStyle = { '--asm-bottom-height': `${bottomDockHeight}px` };

  return (
    <main className="fsm-designer asm-designer" style={designerStyle}>
      <div className="fsm-designer-header asm-designer-header">
        <div>
          <h2>FSM / ASM Visual RTL Generator</h2>
          <p>Create the ASM chart visually, then generate clean SystemVerilog from the graph.</p>
        </div>
        <div className="fsm-actions">
          <button type="button" onClick={clearAll}>Clear</button>
          <button type="button" onClick={rearrangeAsmChart}>Rearrange</button>
          <button type="button" className="secondary-button" onClick={generate}>Generate Verilog</button>
          <button type="button" onClick={copyCode} disabled={!generatedCode}>Copy RTL</button>
          <button type="button" onClick={downloadCode} disabled={!generatedCode}>Download .sv</button>
        </div>
      </div>

      <div className="asm-workspace" style={{ gridTemplateColumns: `${sideMenuWidth}px 6px minmax(0, 1fr)` }}>
        <aside className="asm-side-menu" aria-label="ASM edit menu">
          <section className="asm-menu-section">
            <h3>Input</h3>
            <div className="asm-add-row compact">
              <input className="field" value={pendingInputName} onChange={(event) => setPendingInputName(event.target.value)} placeholder="input_signal" />
              <button type="button" onClick={() => addSignal('inputs')}>Add</button>
            </div>
            <div className="asm-compact-list">
              {definition.inputs.map((signal) => (
                <div key={signal.id}>
                  <input className="field" value={signal.name} onChange={(event) => updateSignal('inputs', signal.id, { name: event.target.value })} />
                  <input className="field width-field" type="number" min={1} max={4096} value={signal.width} onChange={(event) => updateSignal('inputs', signal.id, { width: Number(event.target.value) })} />
                  <button type="button" className="danger-button" onClick={() => removeSignal('inputs', signal.id)}>Remove</button>
                </div>
              ))}
              {!definition.inputs.length && <p>No inputs yet.</p>}
            </div>
          </section>

          <section className="asm-menu-section">
            <h3>Output</h3>
            <div className="asm-add-row compact">
              <input className="field" value={pendingOutputName} onChange={(event) => setPendingOutputName(event.target.value)} placeholder="output_signal" />
              <button type="button" onClick={() => addSignal('outputs')}>Add</button>
            </div>
            <div className="asm-compact-list">
              {definition.outputs.map((signal) => (
                <div key={signal.id}>
                  <input className="field" value={signal.name} onChange={(event) => updateSignal('outputs', signal.id, { name: event.target.value })} />
                  <input className="field width-field" type="number" min={1} max={4096} value={signal.width} onChange={(event) => updateSignal('outputs', signal.id, { width: Number(event.target.value) })} />
                  <button type="button" className="danger-button" onClick={() => removeSignal('outputs', signal.id)}>Remove</button>
                </div>
              ))}
              {!definition.outputs.length && <p>No outputs yet.</p>}
            </div>
          </section>

          <section className="asm-menu-section">
            <h3>State</h3>
            <div className="asm-add-row compact">
              <input className="field" value={pendingStateName} onChange={(event) => setPendingStateName(event.target.value)} placeholder="IDLE" />
              <button type="button" onClick={addState}>Add</button>
            </div>
            <div className="asm-compact-list">
              {definition.states.map((state) => (
                <div key={state.id}>
                  <input className="field" value={state.name} onChange={(event) => updateState(state.id, { name: event.target.value })} />
                  <button type="button" className="danger-button" onClick={() => removeState(state.id)}>Remove</button>
                </div>
              ))}
              {!definition.states.length && <p>No states yet.</p>}
            </div>
          </section>

          <section className="asm-menu-section">
            <h3>Transition</h3>
            <div className="asm-add-row compact">
              <input className="field fsm-code-input" value={pendingTransitionCondition} onChange={(event) => setPendingTransitionCondition(event.target.value)} placeholder="condition" />
              <button type="button" onClick={addTransition}>Add</button>
            </div>
            <div className="asm-compact-list">
              {transitions.map((transition) => (
                <div key={transition.id}>
                  <input className="field fsm-code-input" value={transition.condition} onChange={(event) => updateTransition(transition.id, event.target.value)} />
                  <button type="button" className="danger-button" onClick={() => removeTransition(transition.id)}>Remove</button>
                </div>
              ))}
              {!transitions.length && <p>No transitions yet.</p>}
            </div>
          </section>
        </aside>

        <div
          className="asm-side-resizer"
          role="separator"
          aria-label="Resize ASM left menu"
          aria-orientation="vertical"
          onPointerDown={onSideResizePointerDown}
          onPointerMove={onSideResizePointerMove}
          onPointerUp={finishSideResize}
          onPointerCancel={finishSideResize}
          onLostPointerCapture={() => {
            sideResizeRef.current = null;
            document.body.classList.remove('resizing-asm-side');
          }}
        />

        <section className="asm-chart-area">
          <div className="asm-signal-strip" aria-label="Current ASM signals">
            <span>Inputs</span>
            {definition.inputs.length ? definition.inputs.map((signal) => <code key={signal.id}>{signal.name}</code>) : <em>none</em>}
            <span>Outputs</span>
            {definition.outputs.length ? definition.outputs.map((signal) => <code key={signal.id}>{signal.name}</code>) : <em>none</em>}
            <button type="button" className="asm-delete-connection-button" onClick={deleteSelectedConnections} disabled={!selectedEdgeIds.length}>
              Delete selected connection
            </button>
          </div>

          <div className="asm-chart-shell asm-chart-main" aria-label="ASM chart workspace">
            <ReactFlow
              nodes={flowNodes}
              edges={asmEdges}
              nodeTypes={asmNodeTypes}
              onNodesChange={onAsmNodesChange}
              onEdgesChange={onAsmEdgesChange}
              onConnect={onAsmConnect}
              onReconnect={onAsmReconnect}
              onSelectionChange={({ edges }) => setSelectedEdges(edges.map((edge) => edge.id))}
              edgesReconnectable
              fitView
              snapToGrid
              snapGrid={[20, 20]}
              defaultEdgeOptions={{ type: 'smoothstep' }}
              zoomActivationKeyCode="Control"
              zoomOnScroll={false}
              panOnScroll
              deleteKeyCode={['Backspace', 'Delete']}
              proOptions={{ hideAttribution: true }}
            >
              <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
              <Controls />
            </ReactFlow>
          </div>
        </section>

        {errorPopupOpen && errors.length > 0 && (
          <section className="asm-error-popup" role="alertdialog" aria-label="ASM errors">
            <div>
              <strong>Fix these issues</strong>
              <button type="button" aria-label="Close error popup" onClick={() => setErrorPopupOpen(false)}>x</button>
            </div>
            <ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul>
          </section>
        )}
      </div>

      <section className="asm-bottom-dock">
        <div
          className="asm-bottom-resizer"
          role="separator"
          aria-label="Resize Generate Verilog section"
          aria-orientation="horizontal"
          onPointerDown={onBottomResizePointerDown}
          onPointerMove={onBottomResizePointerMove}
          onPointerUp={finishBottomResize}
          onPointerCancel={finishBottomResize}
          onLostPointerCapture={() => {
            bottomResizeRef.current = null;
            document.body.classList.remove('resizing-asm-bottom');
          }}
        />
        <nav className="asm-bottom-tabs" aria-label="ASM bottom tabs">
          <button type="button" className={bottomTab === 'generate' ? 'active' : ''} onClick={() => setBottomTab('generate')}>Generate Verilog</button>
          <button type="button" className={bottomTab === 'verilog' ? 'active' : ''} onClick={() => setBottomTab('verilog')}>Generated Verilog</button>
        </nav>

        {bottomTab === 'generate' && (
          <div className="asm-bottom-content">
            <div className="fsm-field-grid compact">
              <label><span>Module</span><input className="field" value={definition.moduleName} onChange={(event) => setModuleField('moduleName', event.target.value)} placeholder="controller_fsm" /></label>
              <label><span>Clock</span><input className="field" value={definition.clockName} onChange={(event) => setModuleField('clockName', event.target.value)} placeholder="clk" /></label>
              <label><span>Reset</span><input className="field" value={definition.resetName} onChange={(event) => setModuleField('resetName', event.target.value)} placeholder="reset_n" /></label>
              <label>
                <span>Reset type</span>
                <select className="field" value={definition.resetType} onChange={(event) => setModuleField('resetType', event.target.value as FsmDefinition['resetType'])}>
                  <option value="active-low">Active low</option>
                  <option value="active-high">Active high</option>
                </select>
              </label>
              <label>
                <span>Reset style</span>
                <select className="field" value={definition.resetStyle} onChange={(event) => setModuleField('resetStyle', event.target.value as FsmDefinition['resetStyle'])}>
                  <option value="asynchronous">Async</option>
                  <option value="synchronous">Sync</option>
                </select>
              </label>
              <label>
                <span>Start state</span>
                <select className="field" value={definition.resetStateId} onChange={(event) => setModuleField('resetStateId', event.target.value)}>
                  <option value="">Select</option>
                  {definition.states.map((state) => <option value={state.id} key={state.id}>{state.name}</option>)}
                </select>
              </label>
            </div>
            <button type="button" className="secondary-button asm-generate-button" onClick={generate}>Generate Verilog</button>
          </div>
        )}

        {bottomTab === 'verilog' && (
          <div className="asm-bottom-content verilog-tab">
            <div className="asm-generated-actions">
              <button type="button" onClick={copyCode} disabled={!generatedCode}>{copyLabel}</button>
              <button type="button" onClick={downloadCode} disabled={!generatedCode}>Download .sv</button>
            </div>
            <textarea
              className="asm-generated-editor"
              value={generatedCode}
              onChange={(event) => setGeneratedCode(event.target.value)}
              placeholder="Generated Verilog will appear here after validation succeeds."
            />
          </div>
        )}
      </section>
    </main>
  );
}
