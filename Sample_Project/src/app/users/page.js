'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  getUsers, saveUsers, protectRoute,
  loadSendLimits, saveSendLimits, getUserDailySentCount,
  addActivity, loadActivityLog, saveActivityLog,
} from '@/lib/storage';

function timeAgo(isoString) {
  if (!isoString) return '';
  const diff = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

const ACTION_ICONS = {
  'Contact Added': '👤',
  'Contact Edited': '✏️',
  'Contact Deleted': '🗑️',
  'Contacts Uploaded': '📂',
  'Template Duplicated': '⧉',
  'Quick Reply Added': '⚡',
  'Messages Sent': '📤',
  'Message Scheduled': '🕐',
  'Send Limit Set': '🔒',
  'User Created': '👥',
};

export default function UsersPage() {
  const router = useRouter();
  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [toast, setToast] = useState(null);

  // New user form state
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('user');

  // Send limits
  const [limits, setLimits] = useState({});
  const [editingLimitId, setEditingLimitId] = useState(null);
  const [limitInputValue, setLimitInputValue] = useState('');

  // Activity log
  const [activityLog, setActivityLog] = useState([]);

  useEffect(() => {
    const user = protectRoute(router);
    if (!user) return;

    if (user.role !== 'admin') {
      router.push('/');
      return;
    }

    setCurrentUser(user);
    setUsers(getUsers());
    setLimits(loadSendLimits());
    setActivityLog(loadActivityLog().reverse().slice(0, 15));
  }, [router]);

  function showToast(message, type = 'success') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }

  function handleCreateUser(e) {
    e.preventDefault();
    if (!newUsername.trim() || !newPassword.trim()) {
      showToast('Username and password are required', 'error');
      return;
    }

    if (users.find(u => u.username.toLowerCase() === newUsername.trim().toLowerCase())) {
      showToast('Username already exists', 'error');
      return;
    }

    const newUser = {
      id: Date.now(),
      username: newUsername.trim(),
      password: newPassword.trim(),
      role: newRole,
      createdBy: currentUser.username,
      createdAt: new Date().toISOString()
    };

    const updatedUsers = [...users, newUser];
    setUsers(updatedUsers);
    saveUsers(updatedUsers);
    addActivity('User Created', newUser.username, currentUser.username);
    setActivityLog(loadActivityLog().reverse().slice(0, 15));

    showToast(`User ${newUser.username} created successfully!`, 'success');
    setShowModal(false);
    setNewUsername('');
    setNewPassword('');
    setNewRole('user');
  }

  function handleDelete(id) {
    const userToDelete = users.find(u => u.id === id);
    if (userToDelete.username === 'admin' || userToDelete.id === 1) {
      showToast('Cannot delete the primary admin user', 'error');
      return;
    }
    if (userToDelete.id === currentUser.id) {
      showToast('Cannot delete your own account', 'error');
      return;
    }

    if (window.confirm(`Are you sure you want to delete user "${userToDelete.username}"?`)) {
      const updatedUsers = users.filter(u => u.id !== id);
      setUsers(updatedUsers);
      saveUsers(updatedUsers);
      showToast('User deleted', 'info');
    }
  }

  function startEditLimit(userId, currentLimit) {
    setEditingLimitId(userId);
    setLimitInputValue(currentLimit !== undefined ? String(currentLimit) : '');
  }

  function saveLimit(userId, username) {
    const value = limitInputValue.trim();
    const newLimits = { ...limits };
    if (value === '' || value === '0') {
      delete newLimits[userId];
    } else {
      const num = parseInt(value, 10);
      if (isNaN(num) || num < 0) {
        showToast('Please enter a valid number', 'error');
        return;
      }
      newLimits[userId] = num;
    }
    setLimits(newLimits);
    saveSendLimits(newLimits);
    addActivity('Send Limit Set', `Limit set to ${value || 'unlimited'} for ${username}`, currentUser.username);
    setActivityLog(loadActivityLog().reverse().slice(0, 15));
    setEditingLimitId(null);
    setLimitInputValue('');
    showToast('Send limit updated', 'success');
  }

  function clearActivityLog() {
    if (!window.confirm('Clear all activity logs?')) return;
    saveActivityLog([]);
    setActivityLog([]);
    showToast('Activity log cleared', 'info');
  }

  if (!currentUser) return null;

  return (
    <div className="animate-fade-in">
      <div className="page-header flex-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1>👥 User Management</h1>
          <p>Create and manage accounts for your team</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          ＋ Add New User
        </button>
      </div>

      <div className="card mb-lg" style={{ borderLeft: '3px solid var(--accent-blue)' }}>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
          <strong>Admin Control:</strong> Here you can create additional logins so other people can access the BulkSender dashboard without sharing your admin password. Future actions (like sending messages and uploading contacts) will be tagged with their username.
        </p>
      </div>

      <div className="table-container">
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Username</th>
                <th>Role</th>
                <th>Daily Limit</th>
                <th>Sent Today</th>
                <th>Created By</th>
                <th>Created At</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{
                        background: 'var(--accent-green-glow)', color: 'var(--accent-green)',
                        width: '24px', height: '24px', borderRadius: '50%',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 'bold'
                      }}>
                        {u.username.charAt(0).toUpperCase()}
                      </span>
                      {u.username}
                      {u.id === currentUser.id && (
                        <span style={{ fontSize: '10px', background: 'var(--border-color)', padding: '2px 6px', borderRadius: '4px', marginLeft: '6px' }}>You</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <span className={`status-badge ${u.role === 'admin' ? 'read' : 'sent'}`}>
                      {u.role.toUpperCase()}
                    </span>
                  </td>
                  <td>
                    {editingLimitId === u.id ? (
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <input
                          type="number"
                          className="form-input"
                          value={limitInputValue}
                          onChange={(e) => setLimitInputValue(e.target.value)}
                          placeholder="e.g. 500"
                          style={{ width: '80px', padding: '4px 8px', fontSize: '12px' }}
                          autoFocus
                          min={0}
                        />
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ padding: '4px 8px', fontSize: '11px' }}
                          onClick={() => saveLimit(u.id, u.username)}
                        >
                          Save
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '4px 8px', fontSize: '11px' }}
                          onClick={() => setEditingLimitId(null)}
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '13px', color: limits[u.id] ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                          {limits[u.id] ? limits[u.id].toLocaleString() : 'Unlimited'}
                        </span>
                        <button
                          title="Edit limit"
                          onClick={() => startEditLimit(u.id, limits[u.id])}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '13px', color: 'var(--text-muted)', padding: '2px' }}
                        >
                          ✏️
                        </button>
                      </div>
                    )}
                  </td>
                  <td style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {getUserDailySentCount(u.username)}
                  </td>
                  <td style={{ color: 'var(--text-muted)' }}>{u.createdBy || 'System'}</td>
                  <td style={{ color: 'var(--text-muted)' }}>
                    {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : 'N/A'}
                  </td>
                  <td>
                    <button
                      className="btn btn-sm btn-secondary"
                      style={{ color: 'var(--accent-red)', borderColor: 'var(--accent-red)', background: 'transparent' }}
                      onClick={() => handleDelete(u.id)}
                      disabled={u.username === 'admin' || u.id === currentUser.id}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Activity Section */}
      <div style={{ marginTop: '32px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <h3 style={{ fontSize: '17px' }}>📋 Recent Activity</h3>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <a href="/activity" style={{ fontSize: '13px', color: 'var(--accent-green)', textDecoration: 'none' }}>View All →</a>
            <button className="btn btn-danger btn-sm" onClick={clearActivityLog}>
              🗑️ Clear Log
            </button>
          </div>
        </div>

        {activityLog.length > 0 ? (
          <div className="table-container">
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th style={{ width: '32px' }}></th>
                    <th>Action</th>
                    <th>Details</th>
                    <th>User</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {activityLog.map((entry) => (
                    <tr key={entry.id}>
                      <td style={{ textAlign: 'center', fontSize: '16px' }}>
                        {ACTION_ICONS[entry.action] || '📌'}
                      </td>
                      <td style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>
                        {entry.action}
                      </td>
                      <td style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                        {entry.details}
                      </td>
                      <td style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {entry.username}
                      </td>
                      <td style={{ fontSize: '12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {timeAgo(entry.timestamp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="card" style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)' }}>
            No activity recorded yet
          </div>
        )}
      </div>

      {/* Add User Modal */}
      {showModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }}>
          <div className="card animate-fade-in" style={{ width: '100%', maxWidth: '400px', margin: '16px' }}>
            <div className="flex-between mb-lg">
              <h3 style={{ fontSize: '18px', fontWeight: 700 }}>Add New User</h3>
              <button style={{ background: 'transparent', border: 'none', fontSize: '20px', cursor: 'pointer', color: 'var(--text-muted)' }} onClick={() => setShowModal(false)}>✕</button>
            </div>

            <form onSubmit={handleCreateUser}>
              <div className="form-group">
                <label className="form-label">Username</label>
                <input
                  type="text"
                  className="form-input"
                  value={newUsername}
                  onChange={e => setNewUsername(e.target.value)}
                  placeholder="e.g. jdoe"
                  required
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label className="form-label">Password</label>
                <input
                  type="text"
                  className="form-input"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Set initial password"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Role</label>
                <select className="form-select" value={newRole} onChange={e => setNewRole(e.target.value)}>
                  <option value="user">User (Cannot manage other users)</option>
                  <option value="admin">Admin (Full access)</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>Create User</button>
              </div>
            </form>
          </div>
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
