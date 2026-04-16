'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { loadActivityLog, saveActivityLog, protectRoute } from '@/lib/storage';

const ACTION_ICONS = {
  'Blocklist Add': '🚫',
  'Blocklist Remove': '✅',
  'Blocklist Clear': '🗑️',
  'Contact Added': '➕',
  'Contact Edited': '✏️',
  'Contact Deleted': '🗑️',
  'Contacts Uploaded': '📂',
  'Template Saved': '🎨',
  'Template Deleted': '🗑️',
  'Template Duplicated': '⧉',
  'Messages Sent': '📤',
  'Quick Reply Added': '⚡',
  'Quick Reply Deleted': '🗑️',
  'Send Limit Set': '⚙️',
  'Message Scheduled': '🕐',
  'Schedule Cancelled': '✕',
};

function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

export default function ActivityPage() {
  const [logs, setLogs] = useState([]);
  const [filterUser, setFilterUser] = useState('all');
  const [filterAction, setFilterAction] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [toast, setToast] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const router = useRouter();

  useEffect(() => {
    const user = protectRoute(router);
    if (!user) return;
    setCurrentUser(user);
    setLogs(loadActivityLog().reverse());
  }, [router]);

  function showToast(message, type = 'success') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }

  function refresh() {
    setLogs(loadActivityLog().reverse());
    showToast('Refreshed', 'info');
  }

  function clearAll() {
    if (!confirm('Clear all activity logs? This cannot be undone.')) return;
    saveActivityLog([]);
    setLogs([]);
    showToast('Activity log cleared', 'info');
  }

  const allUsers = [...new Set(logs.map(l => l.username).filter(Boolean))];
  const allActions = [...new Set(logs.map(l => l.action).filter(Boolean))];

  const filtered = logs.filter(l => {
    if (filterUser !== 'all' && l.username !== filterUser) return false;
    if (filterAction !== 'all' && l.action !== filterAction) return false;
    if (fromDate && l.timestamp < fromDate) return false;
    if (toDate && l.timestamp > toDate + 'T23:59:59') return false;
    return true;
  });

  if (!currentUser) return null;

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div className="flex-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1>📋 Activity Log</h1>
            <p>Track all actions performed across the application</p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-secondary btn-sm" onClick={refresh}>🔄 Refresh</button>
            {currentUser.role === 'admin' && logs.length > 0 && (
              <button className="btn btn-danger btn-sm" onClick={clearAll}>🗑️ Clear All</button>
            )}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card mb-lg">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
          <div>
            <label className="form-label" style={{ fontSize: '12px' }}>Filter by User</label>
            <select className="form-select" value={filterUser} onChange={e => setFilterUser(e.target.value)}>
              <option value="all">All Users</option>
              {allUsers.map(u => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label" style={{ fontSize: '12px' }}>Filter by Action</label>
            <select className="form-select" value={filterAction} onChange={e => setFilterAction(e.target.value)}>
              <option value="all">All Actions</option>
              {allActions.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label" style={{ fontSize: '12px' }}>From Date</label>
            <input type="date" className="form-input" value={fromDate} onChange={e => setFromDate(e.target.value)} />
          </div>
          <div>
            <label className="form-label" style={{ fontSize: '12px' }}>To Date</label>
            <input type="date" className="form-input" value={toDate} onChange={e => setToDate(e.target.value)} />
          </div>
        </div>
      </div>

      {/* Table */}
      {filtered.length > 0 ? (
        <div className="table-container animate-fade-in">
          <div className="table-header">
            <h3>Activity ({filtered.length} entries)</h3>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Details</th>
                  <th>User</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                        <span>{ACTION_ICONS[log.action] || '📌'}</span>
                        {log.action}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '13px', maxWidth: '300px' }}>
                      {log.details}
                    </td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ background: 'var(--accent-green-glow)', color: 'var(--accent-green)', width: '22px', height: '22px', borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 700 }}>
                          {(log.username || '?').charAt(0).toUpperCase()}
                        </span>
                        <span style={{ fontSize: '13px' }}>{log.username || 'system'}</span>
                      </span>
                    </td>
                    <td style={{ fontSize: '12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      <span title={new Date(log.timestamp).toLocaleString('en-IN')}>{timeAgo(log.timestamp)}</span>
                      <div style={{ fontSize: '11px', marginTop: '2px' }}>{new Date(log.timestamp).toLocaleDateString('en-IN')}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="empty-state mt-xl">
          <div className="empty-state-icon">📋</div>
          <h3>{logs.length === 0 ? 'No activity yet' : 'No results match your filters'}</h3>
          <p>{logs.length === 0 ? 'Actions like sending messages, adding contacts, and editing templates will appear here.' : 'Try adjusting your filters.'}</p>
        </div>
      )}

      {toast && (
        <div className={`toast ${toast.type}`}>
          {toast.type === 'success' ? '✅' : toast.type === 'error' ? '❌' : 'ℹ️'} {toast.message}
        </div>
      )}
    </div>
  );
}
