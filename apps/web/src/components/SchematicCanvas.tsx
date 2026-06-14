import { useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type OnSelectionChangeParams,
} from '@xyflow/react';
import { logicColor } from '../core/simulator';
import { useCircuitStore } from '../store/useCircuitStore';
import type { ComponentKind } from '../types/circuit';
import { CircuitNode } from './CircuitNode';

const nodeTypes = { circuit: CircuitNode };

export function SchematicCanvas() {
  const nodes = useCircuitStore((state) => state.nodes);
  const edges = useCircuitStore((state) => state.edges);
  const simulation = useCircuitStore((state) => state.simulation);
  const onNodesChange = useCircuitStore((state) => state.onNodesChange);
  const onEdgesChange = useCircuitStore((state) => state.onEdgesChange);
  const onConnect = useCircuitStore((state) => state.onConnect);
  const checkpoint = useCircuitStore((state) => state.checkpoint);
  const setSelection = useCircuitStore((state) => state.setSelection);
  const addNode = useCircuitStore((state) => state.addNode);
  const { screenToFlowPosition } = useReactFlow();

  const styledEdges = useMemo(() => edges.map((edge) => ({
    ...edge,
    animated: simulation.edgeValues[edge.id] === 1,
    style: { stroke: logicColor(simulation.edgeValues[edge.id]), strokeWidth: 2.5 },
  })), [edges, simulation.edgeValues]);

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    const kind = event.dataTransfer.getData('application/visual-verilog-component') as ComponentKind;
    if (!kind) return;
    addNode(kind, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
  };

  const onSelectionChange = ({ nodes: selectedNodes, edges: selectedEdges }: OnSelectionChangeParams) => {
    setSelection(selectedNodes.map((node) => node.id), selectedEdges.map((edge) => edge.id));
  };

  return (
    <main className="canvas-shell" onDrop={onDrop} onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }}>
      <ReactFlow
        nodes={nodes}
        edges={styledEdges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStart={checkpoint}
        onSelectionChange={onSelectionChange}
        onPaneClick={() => setSelection([], [])}
        fitView
        snapToGrid
        snapGrid={[20, 20]}
        selectionOnDrag
        panOnScroll
        zoomOnScroll={false}
        zoomActivationKeyCode="Control"
        multiSelectionKeyCode="Shift"
        deleteKeyCode={null}
        defaultEdgeOptions={{ type: 'smoothstep' }}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
        <Controls />
        <MiniMap pannable zoomable />
      </ReactFlow>
    </main>
  );
}
