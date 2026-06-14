import { useMemo, useState } from 'react';
import { COMPONENTS, categoryTitles } from '../data/componentRegistry';
import { useCircuitStore } from '../store/useCircuitStore';
import type { ComponentCategory, ComponentKind } from '../types/circuit';

const categories: ComponentCategory[] = ['inputs', 'outputs', 'gates', 'combinational', 'sequential', 'memory', 'fpga'];

export function Toolbox() {
  const [query, setQuery] = useState('');
  const addNode = useCircuitStore((state) => state.addNode);
  const filtered = useMemo(() => COMPONENTS.filter((component) => `${component.title} ${component.description}`.toLowerCase().includes(query.toLowerCase())), [query]);

  const dragStart = (event: React.DragEvent, kind: ComponentKind) => {
    event.dataTransfer.setData('application/visual-verilog-component', kind);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <aside className="panel toolbox-panel">
      <div className="panel-heading">
        <div>
          <h2>Components</h2>
          <p>Drag onto the schematic</p>
        </div>
      </div>
      <div className="px-3 pb-3">
        <input className="field" placeholder="Search library…" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <div className="toolbox-scroll">
        {categories.map((category) => {
          const items = filtered.filter((component) => component.category === category);
          if (!items.length) return null;
          return (
            <section key={category} className="toolbox-category">
              <h3>{categoryTitles[category]}</h3>
              <div className="toolbox-grid">
                {items.map((component) => (
                  <button
                    type="button"
                    key={component.kind}
                    className={`toolbox-item ${component.implemented ? '' : 'toolbox-item-planned'}`}
                    draggable={component.implemented}
                    onDragStart={(event) => dragStart(event, component.kind)}
                    onClick={() => addNode(component.kind)}
                    title={`${component.description}${component.implemented ? '' : ' Planned: not enabled in this release.'}`}
                  >
                    <span>{component.title}</span>
                    {!component.implemented && <small>planned</small>}
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </aside>
  );
}
