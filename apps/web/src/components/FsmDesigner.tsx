import { useState } from 'react';
import {
  generateFsmSystemVerilog,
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
  const [definition, setDefinition] = useState<FsmDefinition>(emptyDefinition);
  const [generatedCode, setGeneratedCode] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [copyLabel, setCopyLabel] = useState('Copy RTL');

  const updateDefinition = (update: (current: FsmDefinition) => FsmDefinition) => {
    setDefinition((current) => update(current));
    setGeneratedCode('');
    setErrors([]);
  };

  const setModuleField = <Key extends keyof Pick<
    FsmDefinition,
    'moduleName' | 'clockName' | 'resetName' | 'resetType' | 'resetStyle' | 'resetStateId' | 'caseStyle'
  >>(key: Key, value: FsmDefinition[Key]) => {
    updateDefinition((current) => ({ ...current, [key]: value }));
  };

  const addSignal = (direction: 'inputs' | 'outputs') => {
    const signal: FsmSignal = { id: itemId(direction === 'inputs' ? 'input' : 'output'), name: '', width: 1 };
    updateDefinition((current) => {
      const states = direction === 'outputs'
        ? current.states.map((state) => ({
          ...state,
          outputExpressions: { ...state.outputExpressions, [signal.id]: '' },
        }))
        : current.states;
      return { ...current, [direction]: [...current[direction], signal], states };
    });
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
    const state: FsmState = {
      id: itemId('state'),
      name: '',
      encoding: '',
      nextStateExpression: '',
      outputExpressions: Object.fromEntries(definition.outputs.map((output) => [output.id, ''])),
    };
    updateDefinition((current) => ({
      ...current,
      states: [...current.states, state],
      resetStateId: current.resetStateId || state.id,
    }));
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
      return {
        ...current,
        states,
        resetStateId: current.resetStateId === stateId ? (states[0]?.id ?? '') : current.resetStateId,
      };
    });
  };

  const updateOutputExpression = (stateId: string, outputId: string, expression: string) => {
    updateDefinition((current) => ({
      ...current,
      states: current.states.map((state) => state.id === stateId
        ? { ...state, outputExpressions: { ...state.outputExpressions, [outputId]: expression } }
        : state),
    }));
  };

  const generate = () => {
    const result = generateFsmSystemVerilog(definition);
    setErrors(result.errors);
    setGeneratedCode(result.code);
  };

  const copyCode = async () => {
    if (!generatedCode) return;
    await navigator.clipboard.writeText(generatedCode);
    setCopyLabel('Copied');
    window.setTimeout(() => setCopyLabel('Copy RTL'), 1200);
  };

  const downloadCode = () => {
    if (!generatedCode) return;
    downloadText(`${definition.moduleName}.sv`, generatedCode);
  };

  return (
    <main className="fsm-designer">
      <div className="fsm-designer-header">
        <div>
          <h2>FSM Design / ASM Chart to RTL Generator</h2>
          <p>Define ports, states, transitions, and state-specific output values without adding implicit signals.</p>
        </div>
        <div className="fsm-actions">
          <button type="button" onClick={() => updateDefinition(() => emptyDefinition())}>Clear</button>
          <button type="button" className="secondary-button" onClick={generate}>Generate RTL</button>
          <button type="button" onClick={copyCode} disabled={!generatedCode}>{copyLabel}</button>
          <button type="button" onClick={downloadCode} disabled={!generatedCode}>Download .sv</button>
        </div>
      </div>

      <div className="fsm-designer-body">
        <div className="fsm-form">
          {errors.length > 0 && (
            <section className="fsm-errors" aria-live="polite">
              <strong>Fix these items before generating RTL:</strong>
              <ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul>
            </section>
          )}

          <section className="fsm-card">
            <div className="fsm-card-title">
              <div><h3>1. Module Information</h3><p>Reset type controls polarity; reset style controls synchronous or asynchronous behavior.</p></div>
            </div>
            <div className="fsm-field-grid">
              <label><span>Module name</span><input className="field" value={definition.moduleName} onChange={(event) => setModuleField('moduleName', event.target.value)} placeholder="controller_fsm" /></label>
              <label><span>Clock signal</span><input className="field" value={definition.clockName} onChange={(event) => setModuleField('clockName', event.target.value)} placeholder="clk" /></label>
              <label><span>Reset signal</span><input className="field" value={definition.resetName} onChange={(event) => setModuleField('resetName', event.target.value)} placeholder="reset_n" /></label>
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
                  <option value="asynchronous">Asynchronous</option>
                  <option value="synchronous">Synchronous</option>
                </select>
              </label>
              <label>
                <span>NSL case style</span>
                <select className="field" value={definition.caseStyle} onChange={(event) => setModuleField('caseStyle', event.target.value as FsmDefinition['caseStyle'])}>
                  <option value="case">case</option>
                  <option value="casez">casez</option>
                </select>
              </label>
              <label>
                <span>Reset state</span>
                <select className="field" value={definition.resetStateId} onChange={(event) => setModuleField('resetStateId', event.target.value)}>
                  <option value="">Select a state</option>
                  {definition.states.map((state, index) => <option value={state.id} key={state.id}>{state.name || `State ${index + 1}`}</option>)}
                </select>
              </label>
            </div>
          </section>

          <section className="fsm-card">
            <div className="fsm-card-title">
              <div><h3>2. Input Signals</h3><p>Add only the inputs used by your ASM chart. Clock and reset are declared separately.</p></div>
              <button type="button" onClick={() => addSignal('inputs')}>Add input</button>
            </div>
            {!definition.inputs.length && <p className="fsm-empty">No data or control inputs added.</p>}
            {definition.inputs.map((signal, index) => (
              <div className="fsm-signal-row" key={signal.id}>
                <span>Input {index + 1}</span>
                <input className="field" value={signal.name} onChange={(event) => updateSignal('inputs', signal.id, { name: event.target.value })} placeholder="signal_name" />
                <label><span>Width</span><input className="field" type="number" min={1} max={4096} value={signal.width} onChange={(event) => updateSignal('inputs', signal.id, { width: Number(event.target.value) })} /></label>
                <button type="button" className="danger-button" onClick={() => removeSignal('inputs', signal.id)}>Remove</button>
              </div>
            ))}
          </section>

          <section className="fsm-card">
            <div className="fsm-card-title">
              <div><h3>3. Output Signals</h3><p>Every output will receive one expression for every state.</p></div>
              <button type="button" onClick={() => addSignal('outputs')}>Add output</button>
            </div>
            {!definition.outputs.length && <p className="fsm-empty">No output signals added.</p>}
            {definition.outputs.map((signal, index) => (
              <div className="fsm-signal-row" key={signal.id}>
                <span>Output {index + 1}</span>
                <input className="field" value={signal.name} onChange={(event) => updateSignal('outputs', signal.id, { name: event.target.value })} placeholder="signal_name" />
                <label><span>Width</span><input className="field" type="number" min={1} max={4096} value={signal.width} onChange={(event) => updateSignal('outputs', signal.id, { width: Number(event.target.value) })} /></label>
                <button type="button" className="danger-button" onClick={() => removeSignal('outputs', signal.id)}>Remove</button>
              </div>
            ))}
          </section>

          <section className="fsm-card">
            <div className="fsm-card-title">
              <div><h3>4. States and ASM Transition Logic</h3><p>Use a state expression such as <code>start ? RUN : IDLE</code>. Encoding is optional and decimal.</p></div>
              <button type="button" onClick={addState}>Add state</button>
            </div>
            {!definition.states.length && <p className="fsm-empty">Add every state from the ASM chart.</p>}
            {definition.states.map((state, index) => (
              <article className="fsm-state-card" key={state.id}>
                <div className="fsm-state-heading">
                  <strong>State {index + 1}</strong>
                  <button type="button" className="danger-button" onClick={() => removeState(state.id)}>Remove</button>
                </div>
                <div className="fsm-state-fields">
                  <label><span>State name</span><input className="field" value={state.name} onChange={(event) => updateState(state.id, { name: event.target.value })} placeholder="IDLE" /></label>
                  <label><span>Encoding (optional)</span><input className="field" inputMode="numeric" value={state.encoding} onChange={(event) => updateState(state.id, { encoding: event.target.value })} placeholder="Auto" /></label>
                  <label className="fsm-expression-field"><span>Next-state expression</span><input className="field fsm-code-input" value={state.nextStateExpression} onChange={(event) => updateState(state.id, { nextStateExpression: event.target.value })} placeholder="start ? RUN : IDLE" /></label>
                </div>
              </article>
            ))}
          </section>

          <section className="fsm-card">
            <div className="fsm-card-title">
              <div><h3>5. Output Logic by State</h3><p>Enter the value or input-dependent expression for each output in each state. The generator creates continuous assignments only.</p></div>
            </div>
            {(!definition.outputs.length || !definition.states.length) && <p className="fsm-empty">Add at least one output and one state to enter output logic.</p>}
            {definition.outputs.map((output) => (
              <div className="fsm-output-block" key={output.id}>
                <h4>{output.name || 'Unnamed output'} <small>{output.width === 1 ? '1 bit' : `${output.width} bits`}</small></h4>
                {definition.states.map((state, index) => (
                  <label className="fsm-output-row" key={state.id}>
                    <span>{state.name || `State ${index + 1}`}</span>
                    <input
                      className="field fsm-code-input"
                      value={state.outputExpressions[output.id] ?? ''}
                      onChange={(event) => updateOutputExpression(state.id, output.id, event.target.value)}
                      placeholder={output.width === 1 ? "1'b0" : `${output.width}'b0`}
                    />
                  </label>
                ))}
              </div>
            ))}
          </section>
        </div>

        <aside className="fsm-preview">
          <div className="fsm-preview-heading">
            <div><h3>Generated SystemVerilog</h3><p>NSL, continuous OL, and PSR sections</p></div>
          </div>
          {generatedCode
            ? <pre>{generatedCode}</pre>
            : <div className="fsm-preview-empty">Complete the form and select <strong>Generate RTL</strong> to validate and build the FSM module.</div>}
        </aside>
      </div>
    </main>
  );
}
