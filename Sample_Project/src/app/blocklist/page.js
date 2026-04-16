'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { loadBlocklist, saveBlocklist, addActivity, protectRoute } from '@/lib/storage';

export default function BlocklistPage() {
  const [blocklist, setBlocklist] = useState([]);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [toast, setToast] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const router = useRouter();

  useEffect(() => {
    const user = protectRoute(router);
    if (!user) return;
    setCurrentUser(user);
    setBlocklist(loadBlocklist());
  }, [router]);

  function showToast(message, type = 'success') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  }

  function addToBlocklist() {
    const cleaned = phone.replace(/[^0-9+]/g, '').trim();
    if (cleaned.length < 10) {
      setPhoneError('Phone must have at least 10 digits');
      return;
    }
    setPhoneError('');
    const existing = loadBlocklist();
    if (existing.some(e => e.phone === cleaned)) {
      showToast('This number is already in the blocklist', 'error');
      return;
    }
    const entry = { phone: cleaned, addedAt: new Date().toISOString(), addedBy: currentUser.username };
    const updated = [...existing, entry];
    saveBlocklist(updated);
    setBlocklist(updated);
    addActivity('Blocklist Add', `Blocked ${cleaned}`, currentUser.username);
    showToast(`${cleaned} added to blocklist`, 'success');
    setPhone('');
  }

  function removeFromBlocklist(ph) {
    if (!confirm(`Remove ${ph} from blocklist?`)) return;
    const updated = blocklist.filter(e => e.phone !== ph);
    saveBlocklist(updated);
    setBlocklist(updated);
    addActivity('Blocklist Remove', `Unblocked ${ph}`, currentUser.username);
    showToast(`${ph} removed from blocklist`, 'info');
  }

  function clearAll() {
    if (!confirm(`Clear all ${blocklist.length} blocked numbers? This cannot be undone.`)) return;
    saveBlocklist([]);
    setBlocklist([]);
    addActivity('Blocklist Clear', `Cleared all ${blocklist.length} entries`, currentUser.username);
    showToast('Blocklist cleared', 'info');
  }

  const filtered = blocklist.filter(e => e.phone.includes(searchTerm.trim()));

  if (!currentUser) return null;

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <h1>🚫 Blocklist</h1>
        <p>Numbers on this list will be automatically skipped when sending messages</p>
      </div>

      {/* Add form */}
      <div className="card mb-lg">
        <h3 style={{ fontSize: '15px', marginBottom: '14px' }}>Add Number to Blocklist</h3>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: '220px' }}>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. 919876543210"
              value={phone}
              onChange={(e) => { setPhone(e.target.value); if (phoneError) setPhoneError(''); }}
              onKeyDown={(e) => e.key === 'Enter' && addToBlocklist()}
              style={phoneError ? { borderColor: 'var(--accent-red)' } : {}}
            />
            {phoneError && <div style={{ fontSize: '12px', color: 'var(--accent-red)', marginTop: '4px' }}>⚠️ {phoneError}</div>}
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>Include country code. Numbers will be auto-skipped during bulk send.</div>
          </div>
          <button className="btn btn-danger" onClick={addToBlocklist}>🚫 Block Number</button>
        </div>
      </div>

      {/* List */}
      {blocklist.length > 0 && (
        <div className="mt-lg">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '16px' }}>Blocked Numbers ({filtered.length})</h3>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="form-input"
                placeholder="🔍 Search..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ width: '180px' }}
              />
              {currentUser.role === 'admin' && (
                <button className="btn btn-danger btn-sm" onClick={clearAll}>🗑️ Clear All</button>
              )}
            </div>
          </div>

          <div className="table-container animate-fade-in">
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Phone Number</th>
                    <th>Added By</th>
                    <th>Added At</th>
                    <th style={{ textAlign: 'center' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((entry, idx) => (
                    <tr key={entry.phone}>
                      <td>{idx + 1}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--accent-red)' }}>
                        🚫 {entry.phone}
                      </td>
                      <td style={{ color: 'var(--text-muted)' }}>{entry.addedBy || 'admin'}</td>
                      <td style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
                        {entry.addedAt ? new Date(entry.addedAt).toLocaleString('en-IN') : '—'}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => removeFromBlocklist(entry.phone)}
                          style={{ fontSize: '12px' }}
                        >
                          ✕ Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                        No results match your search
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {blocklist.length === 0 && (
        <div className="empty-state mt-xl">
          <div className="empty-state-icon">🚫</div>
          <h3>No blocked numbers</h3>
          <p>Add phone numbers above to prevent them from receiving your bulk messages.</p>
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
