import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { COMPONENT_BY_KIND, getPorts } from '../data/componentRegistry';
import { logicColor } from '../core/simulator';
import { useCircuitStore } from '../store/useCircuitStore';
import type { CircuitNode as CircuitNodeModel, ComponentKind } from '../types/circuit';

const CLICK_MOVEMENT_TOLERANCE = 5;

function kindSymbol(kind: CircuitNodeModel['data']['kind']): string {
  const symbols: Partial<Record<ComponentKind, string>> = {
    toggle: 'SW', button: 'BTN', clock: 'CLK', constant0: '0', constant1: '1', led: 'LED', probe: 'PROBE',
    and: '&', or: '≥1', not: '1', nand: '&', nor: '≥1', xor: '=1', xnor: '=1', buffer: '1', mux2: 'MUX', dff: 'DFF',
  };
  return symbols[kind] ?? kind.toUpperCase();
}

export function CircuitNode({ id, data, selected }: NodeProps<CircuitNodeModel>) {
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const simulation = useCircuitStore((state) => state.simulation);
  const toggleInput = useCircuitStore((state) => state.toggleInput);
  const definition = COMPONENT_BY_KIND[data.kind];
  const ports = getPorts(data.kind, Number(data.params.inputs ?? 2));
  const inputs = ports.filter((port) => port.direction === 'input');
  const outputs = ports.filter((port) => port.direction === 'output');
  const inputValue = simulation.nodeInputs[id]?.in;
  const primaryOutput = Object.values(simulation.nodeOutputs[id] ?? {})[0];
  const activeValue = data.kind === 'led' || data.kind === 'probe' ? inputValue : primaryOutput;
  const interactive = ['toggle', 'button'].includes(data.kind);

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!interactive || event.button !== 0) return;
    pointerStart.current = { x: event.clientX, y: event.clientY };

    if (data.kind === 'button') {
      toggleInput(id, 1);

      const releaseButton = () => {
        toggleInput(id, 0);
        window.removeEventListener('pointerup', releaseButton);
        window.removeEventListener('pointercancel', releaseButton);
      };
      window.addEventListener('pointerup', releaseButton);
      window.addEventListener('pointercancel', releaseButton);
    }
  };

  return (
    <div className={`circuit-node ${selected ? 'selected' : ''}`} title={definition.description}>
      {inputs.map((port, index) => (
        <div key={port.id}>
          <Handle id={port.id} type="target" position={Position.Left} style={{ top: `${((index + 1) / (inputs.length + 1)) * 100}%` }} />
          <span className="port-label port-label-left" style={{ top: `${((index + 1) / (inputs.length + 1)) * 100}%` }}>{port.label}</span>
        </div>
      ))}

      <button
        type="button"
        className={`node-body ${interactive ? 'cursor-pointer' : ''}`}
        style={{ transform: `rotate(${data.rotation}deg)` }}
        onPointerDown={onPointerDown}
        onClick={(event) => {
          if (data.kind === 'toggle') {
            const start = pointerStart.current;
            const moved = start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_MOVEMENT_TOLERANCE;
            if (!moved) toggleInput(id);
          }
          pointerStart.current = null;
        }}
      >
        <span className="node-title">{data.label}</span>
        <span className="node-symbol">{kindSymbol(data.kind)}</span>
        <span className="node-value" style={{ color: logicColor(activeValue) }}>{activeValue ?? '·'}</span>
      </button>

      {outputs.map((port, index) => (
        <div key={port.id}>
          <Handle id={port.id} type="source" position={Position.Right} style={{ top: `${((index + 1) / (outputs.length + 1)) * 100}%` }} />
          <span className="port-label port-label-right" style={{ top: `${((index + 1) / (outputs.length + 1)) * 100}%` }}>{port.label}</span>
        </div>
      ))}
    </div>
  );
}
