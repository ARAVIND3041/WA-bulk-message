'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { loadMessageLogs, loadContacts, loadTemplates, loadActivityLog, loadBlocklist, protectRoute } from '@/lib/storage';

function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

const ACTION_ICONS = {
  'Blocklist Add': '🚫', 'Blocklist Remove': '✅', 'Contact Added': '➕',
  'Contact Edited': '✏️', 'Contact Deleted': '🗑️', 'Contacts Uploaded': '📂',
  'Template Saved': '🎨', 'Template Deleted': '🗑️', 'Template Duplicated': '⧉',
  'Messages Sent': '📤', 'Quick Reply Added': '⚡', 'Message Scheduled': '🕐',
};

export default function DashboardPage() {
  const [allLogs, setAllLogs] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [activityLog, setActivityLog] = useState([]);
  const [blocklist, setBlocklist] = useState([]);
  const [selectedCampaign, setSelectedCampaign] = useState('all');
  const shopName = process.env.NEXT_PUBLIC_SHOP_NAME || 'Your Business';
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    const user = protectRoute(router);
    if (!user) return;
    setCurrentUser(user);
    setAllLogs(loadMessageLogs());
    setContacts(loadContacts());
    setTemplates(loadTemplates());
    setActivityLog(loadActivityLog().reverse().slice(0, 10));
    setBlocklist(loadBlocklist());
  }, [router]);

  if (!currentUser) return null;

  async function exportReport() {
    if (allLogs.length === 0) return;
    const XLSX = await import('xlsx');
    const rows = allLogs.map(l => ({
      'Contact Name': l.contactName || '',
      'Phone': l.phone || '',
      'Campaign': l.campaignName || '',
      'Status': l.status || '',
      'Sent At': l.sentAt ? new Date(l.sentAt).toLocaleString('en-IN') : '',
      'Sent By': l.sentBy || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 20 }, { wch: 16 }, { wch: 20 }, { wch: 12 }, { wch: 22 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Delivery Report');
    XLSX.writeFile(wb, `delivery_report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  const campaigns = [...new Set([
    ...contacts.map(c => c.campaign).filter(Boolean),
    ...allLogs.map(l => l.campaignName).filter(Boolean),
  ])];

  const logs = selectedCampaign === 'all' ? allLogs : allLogs.filter(l => l.campaignName === selectedCampaign);
  const totalSent = logs.length;
  const delivered = logs.filter(l => l.status === 'delivered' || l.status === 'read').length;
  const failed = logs.filter(l => l.status === 'failed').length;
  const blocked = logs.filter(l => l.status === 'blocked').length;
  const totalMessages = totalSent || 1;
  const deliveryRate = totalSent > 0 ? ((delivered / totalMessages) * 100).toFixed(1) : '0.0';
  const failRate = totalSent > 0 ? ((failed / totalMessages) * 100).toFixed(1) : '0.0';
  const campaignContacts = selectedCampaign === 'all' ? contacts : contacts.filter(c => c.campaign === selectedCampaign);

  const campaignGroups = {};
  allLogs.forEach(log => {
    const name = log.campaignName || 'Unknown';
    if (!campaignGroups[name]) campaignGroups[name] = { name, sent: 0, delivered: 0, failed: 0, blocked: 0, date: log.sentAt };
    campaignGroups[name].sent++;
    if (log.status === 'delivered' || log.status === 'read') campaignGroups[name].delivered++;
    if (log.status === 'failed') campaignGroups[name].failed++;
    if (log.status === 'blocked') campaignGroups[name].blocked++;
    if (log.sentAt > campaignGroups[name].date) campaignGroups[name].date = log.sentAt;
  });
  const campaignList = Object.values(campaignGroups).sort((a, b) => new Date(b.date) - new Date(a.date));

  const steps = [
    { label: 'Upload contacts', done: contacts.length > 0, href: '/contacts', icon: '📁' },
    { label: 'Create a template', done: templates.length > 0, href: '/templates', icon: '🎨' },
    { label: 'Send your first message', done: allLogs.length > 0, href: '/send', icon: '📤' },
    { label: 'Set up blocklist (opt-outs)', done: blocklist.length > 0, href: '/blocklist', icon: '🚫' },
  ];
  const stepsComplete = steps.filter(s => s.done).length;
  const allComplete = stepsComplete === steps.length;

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div className="flex-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1>📊 {shopName} Dashboard</h1>
            <p>Track your WhatsApp marketing campaign performance</p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            {campaigns.length > 0 && (
              <select className="form-select" value={selectedCampaign} onChange={(e) => setSelectedCampaign(e.target.value)} style={{ width: '220px' }}>
                <option value="all">📋 All Campaigns</option>
                {campaigns.map(c => <option key={c} value={c}>🎯 {c}</option>)}
              </select>
            )}
            {allLogs.length > 0 && (
              <button className="btn btn-secondary btn-sm" onClick={exportReport}>⬇️ Export Report</button>
            )}
          </div>
        </div>
      </div>

      {/* Active Campaign Banner */}
      {selectedCampaign !== 'all' && (
        <div className="card mb-lg" style={{ borderLeft: '3px solid var(--accent-green)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '28px' }}>🎯</span>
            <div>
              <div style={{ fontSize: '18px', fontWeight: 700 }}>{selectedCampaign}</div>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{campaignContacts.length} contacts • {totalSent} messages sent</div>
            </div>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={() => setSelectedCampaign('all')}>← View All</button>
        </div>
      )}

      {/* Onboarding Checklist */}
      {!allComplete && (
        <div className="card mb-lg" style={{ borderLeft: '3px solid var(--accent-blue)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
            <h3 style={{ fontSize: '15px' }}>🚀 Getting Started — {stepsComplete} of {steps.length} complete</h3>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{Math.round((stepsComplete / steps.length) * 100)}%</span>
          </div>
          <div style={{ height: '6px', background: 'var(--bg-input)', borderRadius: '999px', marginBottom: '16px', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${(stepsComplete / steps.length) * 100}%`, background: 'var(--gradient-green)', borderRadius: '999px', transition: 'width 0.5s ease' }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {steps.map((step, i) => (
              <a key={i} href={step.href} style={{ display: 'flex', alignItems: 'center', gap: '12px', textDecoration: 'none', padding: '8px 12px', borderRadius: 'var(--radius-md)', background: step.done ? 'rgba(37,211,102,0.06)' : 'var(--bg-input)', border: `1px solid ${step.done ? 'rgba(37,211,102,0.2)' : 'var(--border-color)'}` }}>
                <span style={{ fontSize: '18px', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: 'var(--bg-card)', flexShrink: 0 }}>
                  {step.done ? '✅' : step.icon}
                </span>
                <span style={{ fontSize: '14px', fontWeight: 500, color: step.done ? 'var(--text-muted)' : 'var(--text-primary)', textDecoration: step.done ? 'line-through' : 'none' }}>{step.label}</span>
                {!step.done && <span style={{ marginLeft: 'auto', fontSize: '12px', color: 'var(--accent-green)' }}>Go →</span>}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="stats-grid">
        <div className="stat-card green">
          <div className="stat-card-header"><div className="stat-card-icon green">📤</div><span className="stat-card-badge up">Total</span></div>
          <div className="stat-card-value">{totalSent.toLocaleString()}</div>
          <div className="stat-card-label">Messages Sent</div>
        </div>
        <div className="stat-card blue">
          <div className="stat-card-header"><div className="stat-card-icon blue">✅</div><span className="stat-card-badge up">{deliveryRate}%</span></div>
          <div className="stat-card-value">{delivered.toLocaleString()}</div>
          <div className="stat-card-label">Delivered</div>
        </div>
        <div className="stat-card red">
          <div className="stat-card-header"><div className="stat-card-icon red">❌</div><span className="stat-card-badge down">{failRate}%</span></div>
          <div className="stat-card-value">{failed.toLocaleString()}</div>
          <div className="stat-card-label">Failed</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        {[
          { icon: '📇', val: campaignContacts.length, label: selectedCampaign === 'all' ? 'Total Contacts' : 'Campaign Contacts' },
          { icon: '🎨', val: templates.length, label: 'Templates Created' },
          { icon: '📋', val: campaigns.length, label: 'Campaigns' },
          { icon: '🚫', val: blocklist.length, label: 'Blocked Numbers' },
        ].map((item, i) => (
          <div key={i} className="card" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '28px' }}>{item.icon}</span>
            <div>
              <div style={{ fontSize: '20px', fontWeight: 700 }}>{item.val}</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{item.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Charts */}
      {totalSent > 0 && (
        <div className="charts-grid">
          <div className="chart-card">
            <h3>{selectedCampaign === 'all' ? 'Campaign Performance' : `"${selectedCampaign}" Performance`}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '8px' }}>
              {(selectedCampaign === 'all' ? campaignList : campaignList.filter(c => c.name === selectedCampaign)).map((campaign) => {
                const maxSent = Math.max(...campaignList.map(c => c.sent), 1);
                return (
                  <div key={campaign.name}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{campaign.name}</span>
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{campaign.sent} sent</span>
                    </div>
                    <div style={{ display: 'flex', gap: '2px', height: '24px', borderRadius: '6px', overflow: 'hidden' }}>
                      <div style={{ width: `${(campaign.delivered / maxSent) * 100}%`, background: 'var(--accent-green)', borderRadius: '6px 0 0 6px', minWidth: campaign.delivered > 0 ? '4px' : '0' }} />
                      <div style={{ width: `${(campaign.failed / maxSent) * 100}%`, background: 'var(--accent-red)', minWidth: campaign.failed > 0 ? '4px' : '0' }} />
                      <div style={{ width: `${(campaign.blocked / maxSent) * 100}%`, background: 'var(--accent-orange)', borderRadius: '0 6px 6px 0', minWidth: campaign.blocked > 0 ? '4px' : '0' }} />
                    </div>
                  </div>
                );
              })}
              <div style={{ display: 'flex', gap: '16px', fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', flexWrap: 'wrap' }}>
                {[['var(--accent-green)', 'Delivered'], ['var(--accent-red)', 'Failed'], ['var(--accent-orange)', 'Blocked']].map(([color, label]) => (
                  <span key={label} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: color, display: 'inline-block' }}></span> {label}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="chart-card">
            <h3>Message Status</h3>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: '16px' }}>
              <svg width="180" height="180" viewBox="0 0 180 180">
                <circle cx="90" cy="90" r="70" fill="none" stroke="var(--border-color)" strokeWidth="20" />
                <circle cx="90" cy="90" r="70" fill="none" stroke="var(--accent-green)" strokeWidth="20"
                  strokeDasharray={`${(delivered / totalMessages) * 440} 440`} strokeDashoffset="0" transform="rotate(-90 90 90)" />
                <circle cx="90" cy="90" r="70" fill="none" stroke="var(--accent-red)" strokeWidth="20"
                  strokeDasharray={`${(failed / totalMessages) * 440} 440`} strokeDashoffset={`${-(delivered / totalMessages) * 440}`} transform="rotate(-90 90 90)" />
                <text x="90" y="82" textAnchor="middle" fill="var(--text-primary)" fontSize="28" fontWeight="800">{deliveryRate}%</text>
                <text x="90" y="102" textAnchor="middle" fill="var(--text-muted)" fontSize="11">Delivery Rate</text>
              </svg>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '16px', width: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}><span style={{ color: 'var(--accent-green)' }}>● Delivered</span><span>{delivered.toLocaleString()}</span></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}><span style={{ color: 'var(--accent-red)' }}>● Failed</span><span>{failed.toLocaleString()}</span></div>
                {blocked > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}><span style={{ color: 'var(--accent-orange)' }}>● Blocked</span><span>{blocked.toLocaleString()}</span></div>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Campaign Cards */}
      {campaigns.length > 0 && selectedCampaign === 'all' && totalSent === 0 && (
        <div style={{ marginBottom: '24px' }}>
          <h3 style={{ fontSize: '16px', marginBottom: '12px' }}>🎯 Your Campaigns</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '16px' }}>
            {campaigns.map(c => (
              <div key={c} className="card" style={{ cursor: 'pointer' }} onClick={() => setSelectedCampaign(c)}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                  <div>
                    <div style={{ fontSize: '16px', fontWeight: 700, marginBottom: '8px' }}>{c}</div>
                    <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{contacts.filter(ct => ct.campaign === c).length} contacts</div>
                  </div>
                  <span style={{ fontSize: '24px' }}>📋</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* All Campaigns Table */}
      {campaignList.length > 0 && selectedCampaign === 'all' && (
        <div className="table-container mb-lg">
          <div className="table-header"><h3>📋 All Campaigns</h3></div>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead><tr><th>Campaign</th><th>Sent</th><th>Delivered</th><th>Failed</th><th>Blocked</th><th>Rate</th><th>Action</th></tr></thead>
              <tbody>
                {campaignList.map((campaign) => {
                  const successRate = campaign.sent > 0 ? ((campaign.delivered / campaign.sent) * 100).toFixed(0) : 0;
                  return (
                    <tr key={campaign.name}>
                      <td style={{ fontWeight: 600 }}>🎯 {campaign.name}</td>
                      <td>{campaign.sent}</td>
                      <td style={{ color: 'var(--accent-green)' }}>{campaign.delivered}</td>
                      <td style={{ color: 'var(--accent-red)' }}>{campaign.failed}</td>
                      <td style={{ color: 'var(--accent-orange)' }}>{campaign.blocked || 0}</td>
                      <td><span className={`status-badge ${parseInt(successRate) >= 90 ? 'delivered' : parseInt(successRate) >= 70 ? 'sent' : 'failed'}`}>{successRate}%</span></td>
                      <td><button className="btn btn-secondary btn-sm" onClick={() => setSelectedCampaign(campaign.name)} style={{ fontSize: '11px' }}>Details →</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Recent Activity Feed */}
      {activityLog.length > 0 && (
        <div className="card mt-lg">
          <div className="flex-between mb-lg">
            <h3 style={{ fontSize: '16px' }}>⚡ Recent Activity</h3>
            <a href="/activity" style={{ fontSize: '12px', color: 'var(--accent-green)' }}>View All →</a>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {activityLog.map((log) => (
              <div key={log.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '8px 0', borderBottom: '1px solid var(--border-color)' }}>
                <span style={{ fontSize: '18px', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-input)', borderRadius: '8px', flexShrink: 0 }}>
                  {ACTION_ICONS[log.action] || '📌'}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '13px', fontWeight: 600 }}>{log.action}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{log.details}</div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{timeAgo(log.timestamp)}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>by {log.username}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {campaigns.length === 0 && allLogs.length === 0 && (
        <div className="card" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>🚀</div>
          <h3 style={{ fontSize: '20px', marginBottom: '8px' }}>Welcome to {shopName}!</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', maxWidth: '500px', margin: '0 auto 24px' }}>Follow the checklist above to send your first marketing campaign</p>
          <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <a href="/contacts" className="btn btn-secondary"><span>1️⃣</span> Upload Contacts</a>
            <a href="/templates" className="btn btn-secondary"><span>2️⃣</span> Create Template</a>
            <a href="/send" className="btn btn-primary"><span>3️⃣</span> Send Messages</a>
          </div>
        </div>
      )}
    </div>
  );
}
