import { useMemo } from 'react';
import { useCircuitStore } from '../store/useCircuitStore';

export function BottomPanel() {
  const activeTab = useCircuitStore((state) => state.bottomTab);
  const setBottomTab = useCircuitStore((state) => state.setBottomTab);
  const logs = useCircuitStore((state) => state.logs);
  const waveSamples = useCircuitStore((state) => state.waveSamples);
  const clearWaveforms = useCircuitStore((state) => state.clearWaveforms);
  const generatedVerilog = useCircuitStore((state) => state.generatedVerilog);

  const signals = useMemo(() => [...new Set(waveSamples.flatMap((sample) => Object.keys(sample.values)))].slice(0, 18), [waveSamples]);

  return (
    <section className="bottom-panel">
      <div className="bottom-tabs">
        {(['console', 'waveform', 'verilog'] as const).map((tab) => (
          <button type="button" key={tab} className={activeTab === tab ? 'active' : ''} onClick={() => setBottomTab(tab)}>{tab === 'verilog' ? 'RTL' : tab}</button>
        ))}
        {activeTab === 'waveform' && <button type="button" className="bottom-action" onClick={clearWaveforms}>Clear traces</button>}
      </div>

      <div className="bottom-content">
        {activeTab === 'console' && (
          <div className="console-view">
            {logs.slice(-100).map((entry) => <p key={entry.id} className={`console-${entry.level}`}><time>{entry.timestamp}</time> {entry.message}</p>)}
          </div>
        )}
        {activeTab === 'waveform' && (
          <div className="waveform-view">
            {!waveSamples.length && <p className="empty-state">Run or step the simulation to capture traces.</p>}
            {!!waveSamples.length && (
              <table>
                <thead><tr><th>Signal</th>{waveSamples.slice(-24).map((sample) => <th key={sample.time}>t{sample.time}</th>)}</tr></thead>
                <tbody>{signals.map((signal) => <tr key={signal}><td>{signal}</td>{waveSamples.slice(-24).map((sample) => <td key={sample.time} className={`logic-${String(sample.values[signal] ?? 'X').toLowerCase()}`}>{sample.values[signal] ?? 'X'}</td>)}</tr>)}</tbody>
              </table>
            )}
          </div>
        )}
        {activeTab === 'verilog' && (
          generatedVerilog ? <pre className="verilog-view">{generatedVerilog}</pre> : <p className="empty-state">Use Generate RTL to emit synthesizable SystemVerilog.</p>
        )}
      </div>
    </section>
  );
}
