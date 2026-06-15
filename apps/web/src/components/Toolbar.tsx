import { useRef } from 'react';
import { useReactFlow } from '@xyflow/react';
import { generateVerilog, sanitizeIdentifier } from '../core/verilogGenerator';
import { parseStructuralAssignVerilog } from '../core/verilogParser';
import { listProjects, putProject } from '../core/projectDb';
import { useCircuitStore } from '../store/useCircuitStore';
import type { CircuitProject } from '../types/circuit';

export type WorkspaceSection = 'schematic' | 'fsm';

interface ToolbarProps {
  activeSection: WorkspaceSection;
  onSectionChange: (section: WorkspaceSection) => void;
}

function downloadText(filename: string, text: string, type = 'text/plain') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function constraintsTemplate(moduleName: string): string {
  return `# Constraint template generated for ${sanitizeIdentifier(moduleName)}\n# Replace PACKAGE_PIN placeholders using your FPGA board documentation.\n\n# set_property PACKAGE_PIN <pin> [get_ports <signal>]\n# set_property IOSTANDARD LVCMOS33 [get_ports <signal>]\n`;
}

export function Toolbar({ activeSection, onSectionChange }: ToolbarProps) {
  const state = useCircuitStore();
  const { fitView } = useReactFlow();
  const jsonInput = useRef<HTMLInputElement>(null);

  const save = async () => {
    await putProject(state.toProject());
    window.alert(`Saved “${state.projectName}” in this browser.`);
  };

  const open = async () => {
    const projects = await listProjects();
    if (!projects.length) {
      window.alert('No browser projects have been saved yet.');
      return;
    }
    const choice = window.prompt(`Choose a project number:\n${projects.map((project, index) => `${index + 1}. ${project.name} — ${new Date(project.updatedAt).toLocaleString()}`).join('\n')}`);
    const selected = projects[Number(choice) - 1];
    if (selected) state.loadProject(selected);
  };

  const exportProject = () => downloadText(`${sanitizeIdentifier(state.projectName)}.vvlb.json`, JSON.stringify(state.toProject(), null, 2), 'application/json');

  const importJson = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const project = JSON.parse(await file.text()) as CircuitProject;
      if (project.schemaVersion !== 1 || !Array.isArray(project.nodes) || !Array.isArray(project.edges)) throw new Error('Unsupported project file.');
      state.loadProject(project);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not import project JSON.');
    } finally {
      event.target.value = '';
    }
  };

  const emitVerilog = () => {
    const result = generateVerilog(state.nodes, state.edges, state.moduleName);
    state.setGeneratedVerilog(result.code);
    if (result.warnings.length) window.alert(`RTL generated with warnings:\n\n${result.warnings.join('\n')}`);
  };

  const exportVerilog = () => {
    const result = generateVerilog(state.nodes, state.edges, state.moduleName);
    state.setGeneratedVerilog(result.code);
    downloadText(`${sanitizeIdentifier(state.moduleName)}.sv`, result.code);
  };

  const exportConstraints = () => downloadText(`${sanitizeIdentifier(state.moduleName)}.xdc`, constraintsTemplate(state.moduleName));

  const importVerilog = () => {
    const source = window.prompt('Paste a simple structural Verilog module using input/output declarations and assign statements:');
    if (!source) return;
    try {
      const imported = parseStructuralAssignVerilog(source);
      state.importCircuit(imported.nodes, imported.edges, imported.moduleName);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not parse this Verilog subset.');
    }
  };

  const rearrange = () => {
    if (state.nodes.length < 2) return;
    state.rearrangeNodes();
    window.requestAnimationFrame(() => {
      void fitView({ padding: 0.18, duration: 450, maxZoom: 1.25 });
    });
  };

  return (
    <header className="toolbar">
      <div className="brand-block">
        <div className="brand-mark">VV</div>
        <div><h1>Visual Verilog Builder</h1><p>Digital schematic → synthesizable HDL</p></div>
      </div>

      <div className="toolbar-section-switch" aria-label="Workspace section">
        <button type="button" className={activeSection === 'schematic' ? 'active' : ''} onClick={() => onSectionChange('schematic')}>Schematic</button>
        <button type="button" className={activeSection === 'fsm' ? 'active' : ''} onClick={() => onSectionChange('fsm')}>FSM / ASM</button>
      </div>

      {activeSection === 'schematic' && <>
      <div className="toolbar-divider" />
      <div className="toolbar-group">
        <button type="button" onClick={state.newProject}>New</button>
        <button type="button" onClick={open}>Open</button>
        <button type="button" onClick={save}>Save</button>
        <button type="button" onClick={exportProject}>Export JSON</button>
        <button type="button" onClick={() => jsonInput.current?.click()}>Import JSON</button>
        <input ref={jsonInput} className="hidden" type="file" accept="application/json,.json" onChange={importJson} />
      </div>

      <div className="toolbar-divider" />
      <div className="toolbar-group">
        <button type="button" onClick={state.undo} disabled={!state.history.length}>Undo</button>
        <button type="button" onClick={state.redo} disabled={!state.future.length}>Redo</button>
        <button type="button" onClick={state.copySelected}>Copy</button>
        <button type="button" onClick={state.pasteClipboard} disabled={!state.clipboard.length}>Paste</button>
        <button type="button" onClick={state.rotateSelected}>Rotate</button>
        <button type="button" onClick={rearrange} disabled={state.nodes.length < 2}>Rearrange</button>
        <button type="button" className="danger-button" onClick={state.deleteSelected}>Delete</button>
      </div>

      <div className="toolbar-divider" />
      <div className="toolbar-group">
        <button type="button" onClick={emitVerilog}>Generate RTL</button>
        <button type="button" onClick={exportVerilog}>Download .sv</button>
        <button type="button" onClick={importVerilog}>Import Verilog</button>
        <button type="button" onClick={exportConstraints}>Constraints</button>
      </div>

      <button type="button" className="ml-auto secondary-button" onClick={state.loadDemo}>Load demo</button>
      </>}
    </header>
  );
}
