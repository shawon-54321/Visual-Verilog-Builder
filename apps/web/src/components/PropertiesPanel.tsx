import { COMPONENT_BY_KIND } from '../data/componentRegistry';
import { useCircuitStore } from '../store/useCircuitStore';

export function PropertiesPanel() {
  const nodes = useCircuitStore((state) => state.nodes);
  const selectedNodeIds = useCircuitStore((state) => state.selectedNodeIds);
  const diagnostics = useCircuitStore((state) => state.diagnostics);
  const setNodeLabel = useCircuitStore((state) => state.setNodeLabel);
  const setNodeParam = useCircuitStore((state) => state.setNodeParam);
  const selected = nodes.find((node) => node.id === selectedNodeIds[0]);

  if (!selected) {
    return (
      <aside className="panel properties-panel">
        <div className="panel-heading"><div><h2>Properties</h2><p>Select one component</p></div></div>
        <div className="empty-state">Click a component to edit its label and simulation parameters.</div>
      </aside>
    );
  }

  const definition = COMPONENT_BY_KIND[selected.data.kind];
  const relatedDiagnostics = diagnostics.filter((diagnostic) => diagnostic.nodeIds.includes(selected.id));

  return (
    <aside className="panel properties-panel">
      <div className="panel-heading">
        <div><h2>Properties</h2><p>{definition.title}</p></div>
        <span className={`status-pill ${definition.synthReady ? 'status-ready' : 'status-planned'}`}>{definition.synthReady ? 'synth ready' : 'planned'}</span>
      </div>
      <div className="properties-scroll">
        <label className="property-row">
          <span>Label</span>
          <input className="field" value={selected.data.label} onChange={(event) => setNodeLabel(selected.id, event.target.value)} />
        </label>
        <div className="property-row">
          <span>Component</span>
          <div className="read-only-value">{selected.data.kind}</div>
        </div>
        <div className="property-row">
          <span>Rotation</span>
          <div className="read-only-value">{selected.data.rotation}°</div>
        </div>

        {definition.configurableInputs && (
          <label className="property-row">
            <span>Inputs</span>
            <select className="field" value={Number(selected.data.params.inputs ?? 2)} onChange={(event) => setNodeParam(selected.id, 'inputs', Number(event.target.value))}>
              {[2, 3, 4, 5, 6, 7, 8].map((count) => <option key={count} value={count}>{count}</option>)}
            </select>
          </label>
        )}

        {['toggle', 'button', 'clock'].includes(selected.data.kind) && (
          <div className="property-row">
            <span>Current value</span>
            <div className="read-only-value">{String(selected.data.params.value ?? 0)}</div>
          </div>
        )}

        {selected.data.kind === 'clock' && (
          <label className="property-row">
            <span>Clock period (ms)</span>
            <input className="field" type="number" min={20} step={10} value={Number(selected.data.params.periodMs ?? 500)} onChange={(event) => setNodeParam(selected.id, 'periodMs', Number(event.target.value))} />
          </label>
        )}

        {['and', 'or', 'not', 'nand', 'nor', 'xor', 'xnor', 'buffer', 'mux2'].includes(selected.data.kind) && (
          <label className="property-row">
            <span>Gate delay (simulation only)</span>
            <input className="field" type="number" min={0} value={Number(selected.data.params.delay ?? 0)} onChange={(event) => setNodeParam(selected.id, 'delay', Number(event.target.value))} />
          </label>
        )}

        <div className="property-row">
          <span>Description</span>
          <p className="property-description">{definition.description}</p>
        </div>

        <div className="diagnostic-block">
          <h3>Component checks</h3>
          {!relatedDiagnostics.length && <p className="diagnostic-ok">No issues detected.</p>}
          {relatedDiagnostics.map((diagnostic) => (
            <p key={diagnostic.id} className={`diagnostic-line diagnostic-${diagnostic.severity}`}>{diagnostic.message}</p>
          ))}
        </div>
      </div>
    </aside>
  );
}
