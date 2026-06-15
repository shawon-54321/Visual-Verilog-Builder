import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { putProject } from './core/projectDb';
import { useCircuitStore } from './store/useCircuitStore';
import { BottomPanel } from './components/BottomPanel';
import { FsmDesigner } from './components/FsmDesigner';
import { PropertiesPanel } from './components/PropertiesPanel';
import { SchematicCanvas } from './components/SchematicCanvas';
import { StatusBar } from './components/StatusBar';
import { Toolbox } from './components/Toolbox';
import { Toolbar, type WorkspaceSection } from './components/Toolbar';

const DEFAULT_BOTTOM_PANEL_HEIGHT = 210;
const MIN_BOTTOM_PANEL_HEIGHT = 72;
const MIN_WORKSPACE_HEIGHT = 180;
const FIXED_SHELL_ROWS_HEIGHT = 58 + 42 + 6 + 26;
const BOTTOM_PANEL_HEIGHT_KEY = 'vvlb-bottom-panel-height';
const WORKSPACE_SECTION_KEY = 'vvlb-workspace-section';

type AppShellStyle = CSSProperties & {
  '--bottom-panel-height': string;
};

function clampBottomPanelHeight(height: number, shellHeight = window.innerHeight) {
  const maxHeight = Math.max(
    MIN_BOTTOM_PANEL_HEIGHT,
    shellHeight - FIXED_SHELL_ROWS_HEIGHT - MIN_WORKSPACE_HEIGHT,
  );
  return Math.min(Math.max(height, MIN_BOTTOM_PANEL_HEIGHT), maxHeight);
}

function getInitialBottomPanelHeight() {
  const savedHeight = Number(window.localStorage.getItem(BOTTOM_PANEL_HEIGHT_KEY));
  return clampBottomPanelHeight(Number.isFinite(savedHeight) && savedHeight > 0 ? savedHeight : DEFAULT_BOTTOM_PANEL_HEIGHT);
}

function SimulationControls() {
  const running = useCircuitStore((state) => state.running);
  const mode = useCircuitStore((state) => state.simulationMode);
  const setRunning = useCircuitStore((state) => state.setRunning);
  const setMode = useCircuitStore((state) => state.setSimulationMode);
  const step = useCircuitStore((state) => state.stepSimulation);

  return (
    <div className="simulation-strip">
      <strong>Simulation</strong>
      <select className="simulation-select" value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}>
        <option value="slow">Slow</option>
        <option value="normal">Normal</option>
        <option value="fast">Fast</option>
        <option value="step">Step-by-step</option>
      </select>
      <button type="button" onClick={() => setRunning(!running)} disabled={mode === 'step'}>{running ? 'Pause' : 'Run'}</button>
      <button type="button" onClick={step}>Step</button>
      <span>Wire colors: <b className="logic-key logic-key-0">0</b> <b className="logic-key logic-key-1">1</b> <b className="logic-key logic-key-x">X</b></span>
    </div>
  );
}

export default function App() {
  const appShellRef = useRef<HTMLDivElement>(null);
  const bottomPanelHeightRef = useRef(DEFAULT_BOTTOM_PANEL_HEIGHT);
  const resizeStartRef = useRef<{ pointerId: number; y: number; height: number } | null>(null);
  const [bottomPanelHeight, setBottomPanelHeight] = useState(getInitialBottomPanelHeight);
  const [activeSection, setActiveSection] = useState<WorkspaceSection>(() => (
    window.localStorage.getItem(WORKSPACE_SECTION_KEY) === 'fsm' ? 'fsm' : 'schematic'
  ));
  const mode = useCircuitStore((state) => state.simulationMode);
  const running = useCircuitStore((state) => state.running);
  const stepSimulation = useCircuitStore((state) => state.stepSimulation);
  const nodes = useCircuitStore((state) => state.nodes);
  const edges = useCircuitStore((state) => state.edges);
  const projectName = useCircuitStore((state) => state.projectName);
  const moduleName = useCircuitStore((state) => state.moduleName);
  const setProjectName = useCircuitStore((state) => state.setProjectName);
  const setModuleName = useCircuitStore((state) => state.setModuleName);
  const toProject = useCircuitStore((state) => state.toProject);

  bottomPanelHeightRef.current = bottomPanelHeight;

  const updateBottomPanelHeight = (height: number) => {
    const shellHeight = appShellRef.current?.clientHeight ?? window.innerHeight;
    const nextHeight = clampBottomPanelHeight(height, shellHeight);
    bottomPanelHeightRef.current = nextHeight;
    setBottomPanelHeight(nextHeight);
    window.localStorage.setItem(BOTTOM_PANEL_HEIGHT_KEY, String(Math.round(nextHeight)));
  };

  const finishBottomPanelResize = (target?: HTMLElement, pointerId?: number) => {
    if (target && pointerId !== undefined && target.hasPointerCapture(pointerId)) {
      target.releasePointerCapture(pointerId);
    }
    resizeStartRef.current = null;
    document.body.classList.remove('resizing-bottom-panel');
  };

  const onResizePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    resizeStartRef.current = { pointerId: event.pointerId, y: event.clientY, height: bottomPanelHeightRef.current };
    event.currentTarget.setPointerCapture(event.pointerId);
    document.body.classList.add('resizing-bottom-panel');
  };

  const onResizePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = resizeStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    updateBottomPanelHeight(start.height + start.y - event.clientY);
  };

  const onResizePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (resizeStartRef.current?.pointerId !== event.pointerId) return;
    finishBottomPanelResize(event.currentTarget, event.pointerId);
  };

  const onResizeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 40 : 16;
    let nextHeight: number | undefined;
    if (event.key === 'ArrowUp') nextHeight = bottomPanelHeight + step;
    if (event.key === 'ArrowDown') nextHeight = bottomPanelHeight - step;
    if (event.key === 'Home') nextHeight = MIN_BOTTOM_PANEL_HEIGHT;
    if (event.key === 'End') nextHeight = Number.POSITIVE_INFINITY;
    if (nextHeight === undefined) return;
    event.preventDefault();
    updateBottomPanelHeight(nextHeight);
  };

  useEffect(() => {
    if (activeSection !== 'schematic' || !running || mode === 'step') return;
    const delay = mode === 'slow' ? 850 : mode === 'fast' ? 110 : 350;
    const interval = window.setInterval(stepSimulation, delay);
    return () => window.clearInterval(interval);
  }, [activeSection, mode, running, stepSimulation]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void putProject(toProject()).catch(() => undefined);
    }, 900);
    return () => window.clearTimeout(timeout);
  }, [nodes, edges, projectName, moduleName, toProject]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (activeSection !== 'schematic') return;
      if (target?.matches('input, textarea, select')) return;
      const store = useCircuitStore.getState();
      if (event.key === 'Delete' || event.key === 'Backspace') store.deleteSelected();
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); store.undo(); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') { event.preventDefault(); store.redo(); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') store.copySelected();
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') store.pasteClipboard();
      if (event.key.toLowerCase() === 'r') store.rotateSelected();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSection]);

  useEffect(() => {
    const onResize = () => updateBottomPanelHeight(bottomPanelHeightRef.current);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      document.body.classList.remove('resizing-bottom-panel');
    };
  }, []);

  const maxBottomPanelHeight = clampBottomPanelHeight(
    Number.POSITIVE_INFINITY,
    appShellRef.current?.clientHeight ?? window.innerHeight,
  );
  const appShellStyle: AppShellStyle = { '--bottom-panel-height': `${bottomPanelHeight}px` };
  const changeSection = (section: WorkspaceSection) => {
    setActiveSection(section);
    window.localStorage.setItem(WORKSPACE_SECTION_KEY, section);
  };

  return (
    <ReactFlowProvider>
      <div className={`app-shell ${activeSection === 'fsm' ? 'fsm-shell' : ''}`} ref={appShellRef} style={appShellStyle}>
        <Toolbar activeSection={activeSection} onSectionChange={changeSection} />
        {activeSection === 'schematic' ? <>
        <div className="project-strip">
          <label>Project <input value={projectName} onChange={(event) => setProjectName(event.target.value)} /></label>
          <label>Top module <input value={moduleName} onChange={(event) => setModuleName(event.target.value)} /></label>
          <SimulationControls />
        </div>
        <div className="workspace">
          <Toolbox />
          <SchematicCanvas />
          <PropertiesPanel />
        </div>
        <div
          className="bottom-panel-resizer"
          role="separator"
          aria-label="Resize bottom panel"
          aria-orientation="horizontal"
          aria-valuemin={MIN_BOTTOM_PANEL_HEIGHT}
          aria-valuemax={maxBottomPanelHeight}
          aria-valuenow={Math.round(bottomPanelHeight)}
          tabIndex={0}
          onPointerDown={onResizePointerDown}
          onPointerMove={onResizePointerMove}
          onPointerUp={onResizePointerUp}
          onPointerCancel={onResizePointerUp}
          onLostPointerCapture={() => finishBottomPanelResize()}
          onKeyDown={onResizeKeyDown}
          onDoubleClick={() => updateBottomPanelHeight(DEFAULT_BOTTOM_PANEL_HEIGHT)}
        />
        <BottomPanel />
        <StatusBar />
        </> : <FsmDesigner />}
      </div>
    </ReactFlowProvider>
  );
}
