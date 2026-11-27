import { useState } from 'react';
import { log, recordTestError, runTestAction, simulateApiRequest } from './telemetry';

type Visit = { id: number; client: string; location: string; status: string; time: string };
const initialVisits: Visit[] = [
  { id: 101, client: 'Aarav Medical Store', location: 'Lucknow', status: 'Completed', time: '09:30 AM' },
  { id: 102, client: 'City Care Clinic', location: 'Gomti Nagar', status: 'In progress', time: '11:15 AM' },
  { id: 103, client: 'Sunrise Pharma', location: 'Aliganj', status: 'Planned', time: '02:00 PM' },
];

export default function App() {
  const [visits, setVisits] = useState(initialVisits);
  const [events, setEvents] = useState<string[]>(['Test portal loaded. Try the actions to generate telemetry.']);
  const [busy, setBusy] = useState(false);
  const addEvent = (message: string) => setEvents((old) => [ `${new Date().toLocaleTimeString()} — ${message}`, ...old].slice(0, 8));

  async function action(name: string, fn: () => Promise<void>) {
    setBusy(true);
    try { await runTestAction(name, fn); addEvent(`${name} completed`); }
    catch { addEvent(`${name} failed`); }
    finally { setBusy(false); }
  }

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">V</div><div><strong>VisitAssist</strong><small>FIELD OPERATIONS</small></div></div>
      <div className="nav-label">WORKSPACE</div>
      <div className="nav-item active">▦ <span>Overview</span></div>
      <div className="nav-item">◎ <span>Client visits</span></div>
      <div className="nav-item">⌖ <span>Field team</span></div>
      <div className="nav-item">▤ <span>Expense claims</span></div>
      <div className="nav-item">▥ <span>Reports</span></div>
      <div className="sidebar-bottom"><div className="avatar">QA</div><div><strong>QA Tester</strong><small>Demo workspace</small></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><span className="crumb">Workspace /</span> Overview</div><div className="top-right"><span className="env"><i/> QA ENVIRONMENT</span><div className="avatar small">QA</div></div></header>
      <section className="content">
        <div className="welcome"><div><p className="eyebrow">FRIDAY, 27 NOVEMBER 2026</p><h1>Good afternoon 👋</h1><p className="muted">Here's what's happening with your field operations today.</p></div><button className="primary" disabled={busy} onClick={() => action('refresh-dashboard', async () => { await new Promise(r => setTimeout(r, 350)); })}>↻ Refresh data</button></div>
        <div className="stats">
          <Stat label="TOTAL VISITS" value="128" note="↑ 12% from yesterday" icon="◎" />
          <Stat label="COMPLETED" value="96" note="75% completion rate" icon="✓" />
          <Stat label="IN PROGRESS" value="18" note="Across 6 locations" icon="◷" />
          <Stat label="PENDING CLAIMS" value="14" note="₹ 24,650 total" icon="₹" />
        </div>
        <div className="panel visits-panel">
          <div className="panel-head"><div><h2>Today's client visits</h2><p className="muted">Live sample data for frontend testing</p></div><button className="outline" onClick={() => action('add-demo-visit', async () => { setVisits(v => [{ id: Date.now(), client: 'New Demo Client', location: 'Hazratganj', status: 'Planned', time: '04:30 PM' }, ...v]); })}>＋ Add demo visit</button></div>
          <div className="table-wrap"><table><thead><tr><th>CLIENT</th><th>LOCATION</th><th>TIME</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{visits.map(v => <tr key={v.id}><td><strong>{v.client}</strong><small>Visit #{v.id}</small></td><td>{v.location}</td><td>{v.time}</td><td><span className={`pill ${v.status.toLowerCase().replace(' ', '-')}`}>{v.status}</span></td><td><button className="link" onClick={() => action('view-visit', async () => { log('info', 'Viewed visit details', { visit_id: v.id }); })}>View details →</button></td></tr>)}</tbody></table></div>
        </div>
        <div className="bottom-grid">
          <div className="panel test-panel"><div className="panel-head"><div><h2>OpenTelemetry test controls</h2><p className="muted">Generate sample traces, metrics and logs</p></div><span className="live-tag"><i/> LIVE TEST</span></div>
            <div className="test-actions"><button disabled={busy} onClick={() => action('simulate-api-request', async () => { const r = await simulateApiRequest(); addEvent(`Mock API returned ${r.status} in ${Math.round(r.durationMs)} ms`); })}>↗ Simulate API request</button><button disabled={busy} onClick={() => action('user-check-in', async () => { await new Promise(r => setTimeout(r, 220)); log('info', 'Field staff checked in', { user_id: 'demo-user-01', visit_id: 102 }); })}>⌖ Test check-in</button><button disabled={busy} onClick={() => action('expense-submit', async () => { await new Promise(r => setTimeout(r, 300)); log('info', 'Demo expense submitted', { amount: 1250, currency: 'INR' }); })}>₹ Submit demo expense</button><button className="danger" onClick={() => { recordTestError(); addEvent('Intentional error emitted'); }}>⚠ Generate test error</button></div>
            <p className="hint">Each action creates a custom span, increments frontend metrics and emits a structured log.</p>
          </div>
          <div className="panel activity-panel"><div className="panel-head"><div><h2>Test activity</h2><p className="muted">Recent browser actions</p></div><span className="activity-count">{events.length}</span></div><div className="events">{events.map((e, i) => <div className="event" key={i}><i/>{e}</div>)}</div></div>
        </div>
        <footer>VisitAssist demo portal <span>•</span> No real customer or employee data</footer>
      </section>
    </main>
  </div>;
}
function Stat({ label, value, note, icon }: { label: string; value: string; note: string; icon: string }) { return <div className="stat"><div className="stat-top"><span>{label}</span><b>{icon}</b></div><strong>{value}</strong><small>{note}</small></div>; }
