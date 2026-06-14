import { useCircuitStore } from '../store/useCircuitStore';

export function StatusBar() {
  const nodes = useCircuitStore((state) => state.nodes);
  const edges = useCircuitStore((state) => state.edges);
  const diagnostics = useCircuitStore((state) => state.diagnostics);
  const simTime = useCircuitStore((state) => state.simTime);
  const errors = diagnostics.filter((item) => item.severity === 'error').length;
  const warnings = diagnostics.filter((item) => item.severity === 'warning').length;

  return (
    <footer className="status-bar">
      <span>{nodes.length} components</span>
      <span>{edges.length} nets</span>
      <span>simulation t={simTime}</span>
      <span className={errors ? 'status-error-text' : ''}>{errors} errors</span>
      <span className={warnings ? 'status-warning-text' : ''}>{warnings} warnings</span>
      <span className="ml-auto">Schema v1 · browser autosave</span>
    </footer>
  );
}
