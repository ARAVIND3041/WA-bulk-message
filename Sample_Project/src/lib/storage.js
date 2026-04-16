// localStorage utility for sharing data across pages (works without MongoDB)

const STORAGE_KEYS = {
  CONTACTS: 'whatsapp_bulk_contacts',
  TEMPLATES: 'whatsapp_bulk_templates',
  MESSAGE_LOGS: 'whatsapp_bulk_logs',
  USERS: 'whatsapp_bulk_users',
  AUTH: 'whatsapp_bulk_auth',
  BLOCKLIST: 'whatsapp_bulk_blocklist',
  ACTIVITY: 'whatsapp_bulk_activity',
  QUICK_REPLIES: 'whatsapp_bulk_quick_replies',
  THEME: 'whatsapp_bulk_theme',
  SCHEDULED: 'whatsapp_bulk_scheduled',
  SEND_LIMITS: 'whatsapp_bulk_send_limits',
};

export function saveContacts(contacts) {
  try { localStorage.setItem(STORAGE_KEYS.CONTACTS, JSON.stringify(contacts)); } catch (e) { console.warn('Failed to save contacts to localStorage', e); }
}
export function loadContacts() {
  try { const data = localStorage.getItem(STORAGE_KEYS.CONTACTS); return data ? JSON.parse(data) : []; } catch (e) { return []; }
}
export function saveTemplates(templates) {
  try { localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates)); } catch (e) { console.warn('Failed to save templates to localStorage', e); }
}
export function loadTemplates() {
  try { const data = localStorage.getItem(STORAGE_KEYS.TEMPLATES); return data ? JSON.parse(data) : []; } catch (e) { return []; }
}
export function saveMessageLogs(logs) {
  try { localStorage.setItem(STORAGE_KEYS.MESSAGE_LOGS, JSON.stringify(logs)); } catch (e) { console.warn('Failed to save message logs to localStorage', e); }
}
export function loadMessageLogs() {
  try { const data = localStorage.getItem(STORAGE_KEYS.MESSAGE_LOGS); return data ? JSON.parse(data) : []; } catch (e) { return []; }
}
export function addMessageLog(log) {
  const logs = loadMessageLogs();
  logs.push(log);
  saveMessageLogs(logs);
}

// ─── Blocklist ───────────────────────────────────────────────────────────────
export function saveBlocklist(phones) {
  try { localStorage.setItem(STORAGE_KEYS.BLOCKLIST, JSON.stringify(phones)); } catch (e) { console.warn('Failed to save blocklist', e); }
}
export function loadBlocklist() {
  try { const data = localStorage.getItem(STORAGE_KEYS.BLOCKLIST); return data ? JSON.parse(data) : []; } catch (e) { return []; }
}
export function isBlocked(phone) {
  try {
    const list = loadBlocklist();
    return list.some(entry => entry.phone === phone);
  } catch (e) { return false; }
}

// ─── Activity Log ─────────────────────────────────────────────────────────────
export function saveActivityLog(logs) {
  try { localStorage.setItem(STORAGE_KEYS.ACTIVITY, JSON.stringify(logs)); } catch (e) { console.warn('Failed to save activity log', e); }
}
export function loadActivityLog() {
  try { const data = localStorage.getItem(STORAGE_KEYS.ACTIVITY); return data ? JSON.parse(data) : []; } catch (e) { return []; }
}
export function addActivity(action, details, username) {
  try {
    const logs = loadActivityLog();
    logs.push({
      id: Date.now() + Math.random(),
      action,
      details,
      username: username || 'system',
      timestamp: new Date().toISOString(),
    });
    const capped = logs.slice(-200);
    saveActivityLog(capped);
  } catch (e) { console.warn('Failed to add activity', e); }
}

// ─── Quick Replies ────────────────────────────────────────────────────────────
export function saveQuickReplies(items) {
  try { localStorage.setItem(STORAGE_KEYS.QUICK_REPLIES, JSON.stringify(items)); } catch (e) { console.warn('Failed to save quick replies', e); }
}
export function loadQuickReplies() {
  try { const data = localStorage.getItem(STORAGE_KEYS.QUICK_REPLIES); return data ? JSON.parse(data) : []; } catch (e) { return []; }
}

// ─── Theme ────────────────────────────────────────────────────────────────────
export function saveTheme(theme) {
  try { localStorage.setItem(STORAGE_KEYS.THEME, theme); } catch (e) {}
}
export function loadTheme() {
  try { return localStorage.getItem(STORAGE_KEYS.THEME) || 'dark'; } catch (e) { return 'dark'; }
}

// ─── Scheduled Messages ───────────────────────────────────────────────────────
export function saveScheduledMessages(items) {
  try { localStorage.setItem(STORAGE_KEYS.SCHEDULED, JSON.stringify(items)); } catch (e) { console.warn('Failed to save scheduled messages', e); }
}
export function loadScheduledMessages() {
  try { const data = localStorage.getItem(STORAGE_KEYS.SCHEDULED); return data ? JSON.parse(data) : []; } catch (e) { return []; }
}

// ─── Send Limits ──────────────────────────────────────────────────────────────
export function saveSendLimits(limits) {
  try { localStorage.setItem(STORAGE_KEYS.SEND_LIMITS, JSON.stringify(limits)); } catch (e) { console.warn('Failed to save send limits', e); }
}
export function loadSendLimits() {
  try { const data = localStorage.getItem(STORAGE_KEYS.SEND_LIMITS); return data ? JSON.parse(data) : {}; } catch (e) { return {}; }
}
export function getUserDailySentCount(username) {
  try {
    const logs = loadMessageLogs();
    const today = new Date().toISOString().slice(0, 10);
    return logs.filter(l => l.sentBy === username && l.sentAt && l.sentAt.slice(0, 10) === today).length;
  } catch (e) { return 0; }
}

// ─── Users ────────────────────────────────────────────────────────────────────
export function getUsers() {
  try {
    const adminUser = process.env.NEXT_PUBLIC_ADMIN_USERNAME || 'admin';
    const adminPass = process.env.NEXT_PUBLIC_ADMIN_PASSWORD || 'admin';
    const initialAdmin = { id: 1, username: adminUser, password: adminPass, role: 'admin' };
    const data = localStorage.getItem(STORAGE_KEYS.USERS);
    if (!data) {
      const initialUsers = [initialAdmin];
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(initialUsers));
      return initialUsers;
    }
    let storedUsers = JSON.parse(data);
    const updatedUsers = storedUsers.map(u => u.id === 1 ? { ...u, username: adminUser, password: adminPass, role: 'admin' } : u);
    if (JSON.stringify(storedUsers) !== JSON.stringify(updatedUsers)) {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(updatedUsers));
    }
    return updatedUsers;
  } catch (e) {
    return [{ id: 1, username: process.env.NEXT_PUBLIC_ADMIN_USERNAME || 'admin', password: process.env.NEXT_PUBLIC_ADMIN_PASSWORD || 'admin', role: 'admin' }];
  }
}
export function saveUsers(users) {
  try { localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users)); } catch (e) { console.warn('Failed to save users', e); }
}
export function getCurrentUser() {
  try { getUsers(); const data = sessionStorage.getItem(STORAGE_KEYS.AUTH); return data ? JSON.parse(data) : null; } catch (e) { return null; }
}
export function login(username, password) {
  const users = getUsers();
  const user = users.find(u => u.username === username && u.password === password);
  if (user) {
    const sessionUser = { id: user.id, username: user.username, role: user.role };
    sessionStorage.setItem(STORAGE_KEYS.AUTH, JSON.stringify(sessionUser));
    return sessionUser;
  }
  return null;
}
export function logout() { sessionStorage.removeItem(STORAGE_KEYS.AUTH); }
export function protectRoute(router) {
  const user = getCurrentUser();
  if (!user) { router.push('/login'); return null; }
  return user;
}
