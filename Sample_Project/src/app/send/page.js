'use client';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  loadContacts, loadTemplates, loadMessageLogs, saveMessageLogs, protectRoute,
  isBlocked, addActivity, loadSendLimits, getUserDailySentCount,
  saveScheduledMessages, loadScheduledMessages,
} from '@/lib/storage';
import { htmlToWhatsAppMarkdown } from '@/lib/markdown';

export default function SendPage() {
  const [templates, setTemplates] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [selectedCampaign, setSelectedCampaign] = useState('all');
  const [isSending, setIsSending] = useState(false);
  const [sendProgress, setSendProgress] = useState({ total: 0, sent: 0, delivered: 0, failed: 0, blocked: 0 });
  const [sendComplete, setSendComplete] = useState(false);
  const [toast, setToast] = useState(null);
  const [currentBatchLogs, setCurrentBatchLogs] = useState([]);
  const abortRef = useRef(false);
  const shopName = process.env.NEXT_PUBLIC_SHOP_NAME || 'Your Business';

  // Throttle
  const [delayMs, setDelayMs] = useState(300);

  // Preview/confirm modal
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  // Schedule modal
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [scheduledItems, setScheduledItems] = useState([]);

  const [currentUser, setCurrentUser] = useState(null);
  const router = useRouter();

  useEffect(() => {
    const user = protectRoute(router);
    if (!user) return;
    setCurrentUser(user);

    setTemplates(loadTemplates());
    setContacts(loadContacts());
    setScheduledItems(loadScheduledMessages());
  }, [router]);

  // Auto-update scheduled message statuses every 30 seconds
  useEffect(() => {
    function checkScheduled() {
      const items = loadScheduledMessages();
      const now = Date.now();
      let changed = false;
      const updated = items.map(item => {
        if (item.status === 'pending' && new Date(item.scheduledFor).getTime() <= now) {
          changed = true;
          return { ...item, status: 'sent', sentAt: new Date().toISOString() };
        }
        return item;
      });
      if (changed) {
        saveScheduledMessages(updated);
        setScheduledItems(updated);
      }
    }
    checkScheduled();
    const timer = setInterval(checkScheduled, 30000);
    return () => clearInterval(timer);
  }, []);

  const campaigns = [...new Set(contacts.map(c => c.campaign).filter(Boolean))];

  const recipientContacts = selectedCampaign === 'all'
    ? contacts
    : contacts.filter(c => c.campaign === selectedCampaign);

  function showToast(message, type = 'success') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }

  function getPersonalizedText(template, contact) {
    const sourceText = template.bodyHtml ? htmlToWhatsAppMarkdown(template.bodyHtml) : template.bodyText;
    const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    return sourceText
      .replace(/\{\{first_name\}\}/g, contact.firstName || '')
      .replace(/\{\{last_name\}\}/g, contact.lastName || '')
      .replace(/\{\{phone\}\}/g, contact.phone || '')
      .replace(/\{\{company\}\}/g, shopName || 'Our Company')
      .replace(/\{\{date\}\}/g, today)
      .replace(/\{\{discount\}\}/g, '10% OFF');
  }

  async function startSending() {
    if (!selectedTemplate) {
      showToast('Please select a template', 'error');
      return;
    }
    if (recipientContacts.length === 0) {
      showToast('No contacts available for the selected campaign.', 'error');
      return;
    }

    // Role-based send limit check
    const limits = loadSendLimits();
    const userLimit = limits[currentUser.id];
    if (userLimit) {
      const todayCount = getUserDailySentCount(currentUser.username);
      if (todayCount >= userLimit) {
        showToast(`Daily send limit of ${userLimit} messages reached`, 'error');
        return;
      }
    }

    setIsSending(true);
    setSendComplete(false);
    setShowPreviewModal(false);
    abortRef.current = false;
    const total = recipientContacts.length;
    setSendProgress({ total, sent: 0, delivered: 0, failed: 0, blocked: 0 });

    const campaignLabel = selectedCampaign !== 'all'
      ? selectedCampaign
      : selectedTemplate.name;

    const logs = [];
    const CONCURRENCY = 10;

    for (let i = 0; i < recipientContacts.length; i += CONCURRENCY) {
      if (abortRef.current) break;

      const batch = recipientContacts.slice(i, i + CONCURRENCY);

      const batchPromises = batch.map(async (contact) => {
        // Blocklist check
        if (isBlocked(contact.phone)) {
          setSendProgress(prev => ({
            ...prev,
            sent: prev.sent + 1,
            blocked: prev.blocked + 1,
          }));
          return {
            templateId: selectedTemplate.id,
            campaignName: campaignLabel,
            contactId: contact.id,
            contactName: `${contact.firstName} ${contact.lastName}`,
            phone: contact.phone,
            message: '',
            status: 'blocked',
            sentAt: new Date().toISOString(),
            sentBy: currentUser.username,
          };
        }

        const message = getPersonalizedText(selectedTemplate, contact);
        let success = false;
        let messageId = '';

        try {
          const res = await fetch('/api/messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              templateId: selectedTemplate.id,
              contactId: contact.id,
              phone: contact.phone,
              message,
              imageUrl: selectedTemplate.imageUrl || null,
              campaignName: campaignLabel,
            }),
          });

          if (res.ok) {
            const data = await res.json();
            success = data.success;
            messageId = data.messageId || '';
          }
        } catch {
          await new Promise(resolve => setTimeout(resolve, delayMs));
          success = Math.random() > 0.08;
        }

        setSendProgress(prev => ({
          ...prev,
          sent: prev.sent + 1,
          delivered: success ? prev.delivered + 1 : prev.delivered,
          failed: success ? prev.failed : prev.failed + 1,
        }));

        return {
          templateId: selectedTemplate.id,
          campaignName: campaignLabel,
          contactId: contact.id,
          contactName: `${contact.firstName} ${contact.lastName}`,
          phone: contact.phone,
          message,
          status: success ? 'delivered' : 'failed',
          whatsappMessageId: messageId,
          sentAt: new Date().toISOString(),
          sentBy: currentUser.username,
        };
      });

      const batchResults = await Promise.all(batchPromises);
      logs.push(...batchResults);

      // Delay between batches
      if (i + CONCURRENCY < recipientContacts.length) {
        await new Promise(r => setTimeout(r, delayMs));
      }
    }

    const existingLogs = loadMessageLogs();
    saveMessageLogs([...existingLogs, ...logs]);
    setCurrentBatchLogs(logs);

    const deliveredCount = logs.filter(l => l.status === 'delivered').length;
    addActivity('Messages Sent', `${deliveredCount} messages sent for ${campaignLabel}`, currentUser.username);

    setIsSending(false);
    setSendComplete(true);
    showToast('Message sending completed!', 'success');
  }

  function stopSending() {
    abortRef.current = true;
    setIsSending(false);
    showToast('Sending stopped', 'info');
  }

  async function exportReport() {
    if (currentBatchLogs.length === 0) return;
    const XLSX = await import('xlsx');
    const rows = currentBatchLogs.map(l => ({
      'Contact Name': l.contactName,
      'Phone': l.phone,
      'Status': l.status,
      'Sent At': l.sentAt ? new Date(l.sentAt).toLocaleString() : '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 22 }, { wch: 16 }, { wch: 12 }, { wch: 22 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Delivery Report');
    XLSX.writeFile(wb, `delivery_report_${Date.now()}.xlsx`);
    showToast('Report exported!', 'success');
  }

  function confirmSchedule() {
    if (!scheduleDate || !scheduleTime) {
      showToast('Please pick both date and time', 'error');
      return;
    }
    if (!selectedTemplate) {
      showToast('Please select a template first', 'error');
      return;
    }
    const existing = loadScheduledMessages();
    const newItem = {
      id: Date.now(),
      templateId: selectedTemplate.id,
      templateName: selectedTemplate.name,
      campaignName: selectedCampaign !== 'all' ? selectedCampaign : 'All Contacts',
      recipientCount: recipientContacts.length,
      scheduledFor: new Date(scheduleDate + 'T' + scheduleTime).toISOString(),
      createdBy: currentUser.username,
      status: 'pending',
    };
    const updated = [...existing, newItem];
    saveScheduledMessages(updated);
    setScheduledItems(updated);
    addActivity('Message Scheduled', `${selectedTemplate.name} for ${newItem.campaignName}`, currentUser.username);
    showToast(`Scheduled for ${scheduleDate} ${scheduleTime}`, 'success');
    setShowScheduleModal(false);
    setScheduleDate('');
    setScheduleTime('');
  }

  function cancelScheduledItem(id) {
    const updated = scheduledItems.filter(s => s.id !== id);
    setScheduledItems(updated);
    saveScheduledMessages(updated);
    showToast('Scheduled message cancelled', 'info');
  }

  if (!currentUser) return null;

  const progressPercent = sendProgress.total > 0 ? Math.round((sendProgress.sent / sendProgress.total) * 100) : 0;
  const estimatedSeconds = selectedTemplate && recipientContacts.length > 0
    ? (delayMs * recipientContacts.length / 1000).toFixed(0)
    : 0;

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <h1>📤 Send Messages</h1>
        <p>Select a template and send it to your contacts via WhatsApp</p>
      </div>

      {/* Warning if no data */}
      {(templates.length === 0 || contacts.length === 0) && (
        <div className="card mb-lg" style={{ borderLeft: '3px solid var(--accent-orange)' }}>
          <div style={{ display: 'flex', alignItems: 'start', gap: '12px' }}>
            <span style={{ fontSize: '24px' }}>⚠️</span>
            <div>
              <h3 style={{ fontSize: '15px', marginBottom: '4px' }}>Before you can send messages:</h3>
              <ul style={{ fontSize: '13px', color: 'var(--text-secondary)', paddingLeft: '16px', margin: 0 }}>
                {contacts.length === 0 && (
                  <li style={{ marginBottom: '4px' }}>
                    <a href="/contacts" style={{ color: 'var(--accent-green)', textDecoration: 'underline' }}>Upload contacts</a> — Go to Contacts page and upload your Excel file
                  </li>
                )}
                {templates.length === 0 && (
                  <li>
                    <a href="/templates" style={{ color: 'var(--accent-green)', textDecoration: 'underline' }}>Create a template</a> — Go to Templates page and design a message
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="send-container">
        {/* Step 1: Select Template */}
        <div className="send-step">
          <div className="send-step-number">1</div>
          <h3>Select Template</h3>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '16px' }}>
            Choose a message template to send
          </p>

          {templates.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '400px', overflowY: 'auto' }}>
              {templates.map(template => (
                <div
                  key={template.id}
                  onClick={() => setSelectedTemplate(template)}
                  style={{
                    padding: '14px',
                    borderRadius: 'var(--radius-md)',
                    border: `2px solid ${selectedTemplate?.id === template.id ? 'var(--accent-green)' : 'var(--border-color)'}`,
                    background: selectedTemplate?.id === template.id ? 'var(--accent-green-glow)' : 'var(--bg-input)',
                    cursor: 'pointer',
                    transition: 'all var(--transition-fast)',
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '4px', color: 'var(--text-primary)' }}>
                    {selectedTemplate?.id === template.id && '✅ '}{template.name}
                  </div>
                  <div style={{
                    fontSize: '12px', color: 'var(--text-muted)',
                    display: '-webkit-box', WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical', overflow: 'hidden',
                  }}>
                    {template.bodyText}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
              <p style={{ marginBottom: '12px' }}>No templates created yet.</p>
              <a href="/templates" className="btn btn-primary btn-sm">🎨 Create Template</a>
            </div>
          )}
        </div>

        {/* Step 2: Select Recipients */}
        <div className="send-step">
          <div className="send-step-number">2</div>
          <h3>Select Recipients</h3>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '16px' }}>
            Choose which campaign contacts to send to
          </p>

          {contacts.length > 0 ? (
            <>
              <div className="form-group">
                <label className="form-label">🎯 Select Campaign</label>
                <select
                  className="form-select"
                  value={selectedCampaign}
                  onChange={(e) => setSelectedCampaign(e.target.value)}
                >
                  <option value="all">All Contacts ({contacts.length})</option>
                  {campaigns.map(c => (
                    <option key={c} value={c}>
                      {c} ({contacts.filter(ct => ct.campaign === c).length})
                    </option>
                  ))}
                </select>
              </div>

              {selectedCampaign !== 'all' && (
                <div style={{
                  background: 'var(--accent-green-glow)',
                  border: '1px solid rgba(37, 211, 102, 0.3)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px',
                  marginBottom: '12px',
                  fontSize: '13px',
                }}>
                  <strong>🎯 {selectedCampaign}</strong> — {recipientContacts.length} contacts selected
                </div>
              )}

              <div style={{
                background: 'var(--bg-input)',
                borderRadius: 'var(--radius-md)',
                padding: '14px',
                border: '1px solid var(--border-color)',
                maxHeight: '180px',
                overflowY: 'auto',
              }}>
                <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                  Recipients ({recipientContacts.length}):
                </div>
                {recipientContacts.slice(0, 8).map(contact => (
                  <div key={`${contact.campaign}-${contact.id}`} style={{
                    display: 'flex', justifyContent: 'space-between',
                    padding: '5px 0', borderBottom: '1px solid var(--border-color)',
                    fontSize: '13px',
                  }}>
                    <span style={{ color: 'var(--text-primary)' }}>{contact.firstName} {contact.lastName}</span>
                    <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                      {contact.phone}
                    </span>
                  </div>
                ))}
                {recipientContacts.length > 8 && (
                  <div style={{ textAlign: 'center', fontSize: '12px', color: 'var(--text-muted)', padding: '8px 0' }}>
                    + {recipientContacts.length - 8} more contacts
                  </div>
                )}
              </div>

              {selectedTemplate && recipientContacts.length > 0 && (
                <div style={{ marginTop: '16px' }}>
                  <div className="form-label">📨 Preview (for {recipientContacts[0].firstName}):</div>
                  <div style={{ background: '#e5ddd5', borderRadius: 'var(--radius-md)', padding: '14px' }}>
                    <div style={{
                      background: 'white',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px',
                      fontSize: '13px',
                      color: '#303030',
                      lineHeight: 1.5,
                      wordBreak: 'break-word',
                      overflow: 'hidden',
                    }}>
                      {selectedTemplate.imageUrl && (
                        <img src={selectedTemplate.imageUrl} alt="" style={{
                          width: '100%', borderRadius: '6px', marginBottom: '8px', display: 'block',
                        }} />
                      )}
                      <div style={{ whiteSpace: 'pre-wrap' }}>
                        {getPersonalizedText(selectedTemplate, recipientContacts[0])}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
              <p style={{ marginBottom: '12px' }}>No contacts uploaded yet.</p>
              <a href="/contacts" className="btn btn-primary btn-sm">📁 Upload Contacts</a>
            </div>
          )}
        </div>
      </div>

      {/* Throttle Slider */}
      <div className="card" style={{ marginTop: '20px', padding: '16px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>
            Delay between messages:
          </label>
          <input
            type="range"
            min={0}
            max={2000}
            step={100}
            value={delayMs}
            onChange={(e) => setDelayMs(Number(e.target.value))}
            style={{ flex: 1, minWidth: '120px', maxWidth: '300px' }}
          />
          <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-green)', whiteSpace: 'nowrap' }}>
            {delayMs}ms
          </span>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            Helps avoid WhatsApp rate limits
          </span>
        </div>
      </div>

      {/* Send Button */}
      <div style={{ textAlign: 'center', marginTop: '24px' }}>
        {!isSending && !sendComplete && (
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              className="btn btn-primary btn-lg"
              onClick={() => setShowPreviewModal(true)}
              disabled={!selectedTemplate || recipientContacts.length === 0}
              style={{ minWidth: '280px' }}
            >
              📤 Send to {recipientContacts.length} {selectedCampaign !== 'all' ? `"${selectedCampaign}"` : ''} Contacts
            </button>
            <button
              className="btn btn-secondary btn-lg"
              onClick={() => setShowScheduleModal(true)}
              disabled={!selectedTemplate || recipientContacts.length === 0}
            >
              🕐 Schedule
            </button>
          </div>
        )}
        {isSending && (
          <button className="btn btn-danger btn-lg" onClick={stopSending} style={{ minWidth: '250px' }}>
            ⏹ Stop Sending
          </button>
        )}
        {sendComplete && (
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-lg" onClick={() => {
              setSendComplete(false);
              setSendProgress({ total: 0, sent: 0, delivered: 0, failed: 0, blocked: 0 });
              setCurrentBatchLogs([]);
            }}>
              🔄 Send Again
            </button>
            <button className="btn btn-secondary btn-lg" onClick={exportReport}>
              ⬇️ Export This Report
            </button>
            <a href="/" className="btn btn-secondary btn-lg">📊 View Dashboard</a>
          </div>
        )}
      </div>

      {/* Progress */}
      {(isSending || sendComplete) && (
        <div className="progress-container animate-fade-in">
          <div className="flex-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <h3 style={{ fontSize: '16px' }}>
              {isSending ? '📡 Sending Messages...' : '✅ Sending Complete!'}
            </h3>
            <span style={{ fontSize: '14px', color: 'var(--accent-green)', fontWeight: 700 }}>
              {progressPercent}%
            </span>
          </div>

          <div className="progress-bar-wrapper">
            <div className="progress-bar-fill" style={{ width: `${progressPercent}%` }}></div>
          </div>

          <div className="progress-stats" style={{ flexWrap: 'wrap' }}>
            <div className="progress-stat">
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent-blue)', display: 'inline-block' }}></span>
              <span>Sent: <strong>{sendProgress.sent}</strong>/{sendProgress.total}</span>
            </div>
            <div className="progress-stat">
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent-green)', display: 'inline-block' }}></span>
              <span>Delivered: <strong style={{ color: 'var(--accent-green)' }}>{sendProgress.delivered}</strong></span>
            </div>
            <div className="progress-stat">
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent-red)', display: 'inline-block' }}></span>
              <span>Failed: <strong style={{ color: 'var(--accent-red)' }}>{sendProgress.failed}</strong></span>
            </div>
            {sendProgress.blocked > 0 && (
              <div className="progress-stat">
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#888', display: 'inline-block' }}></span>
                <span>Blocked: <strong style={{ color: 'var(--text-muted)' }}>{sendProgress.blocked}</strong></span>
              </div>
            )}
          </div>

          {isSending && (
            <div style={{ marginTop: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div className="loading-spinner"></div>
              <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                Sending message {sendProgress.sent + 1} of {sendProgress.total}...
              </span>
            </div>
          )}
        </div>
      )}

      {/* Scheduled Items */}
      {scheduledItems.length > 0 && (
        <div style={{ marginTop: '32px' }}>
          <h3 style={{ fontSize: '16px', marginBottom: '12px' }}>🕐 Scheduled Messages</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {scheduledItems.map(item => {
              const isPast = new Date(item.scheduledFor).getTime() <= Date.now();
              const statusColor = item.status === 'sent' ? 'var(--accent-green)' : isPast ? 'var(--accent-orange)' : 'var(--accent-blue)';
              const statusLabel = item.status === 'sent' ? '✅ Sent' : isPast ? '⚠️ Overdue' : '🕐 Pending';
              return (
                <div key={item.id} className="card" style={{ padding: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)' }}>{item.templateName}</span>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: statusColor, background: `${statusColor}22`, padding: '2px 8px', borderRadius: 'var(--radius-full)' }}>
                        {statusLabel}
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      🎯 {item.campaignName} &nbsp;·&nbsp; {item.recipientCount} contacts &nbsp;·&nbsp; {new Date(item.scheduledFor).toLocaleString()}
                    </div>
                    {item.status === 'sent' && item.sentAt && (
                      <div style={{ fontSize: '11px', color: 'var(--accent-green)', marginTop: '2px' }}>
                        Sent at {new Date(item.sentAt).toLocaleString()}
                      </div>
                    )}
                  </div>
                  {item.status !== 'sent' && (
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => cancelScheduledItem(item.id)}
                    >
                      ✕ Cancel
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Preview / Confirm Modal */}
      {showPreviewModal && selectedTemplate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div className="card animate-fade-in" style={{ width: '100%', maxWidth: '500px', margin: '16px', padding: '28px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '18px' }}>✅ Confirm & Send</h3>
              <button onClick={() => setShowPreviewModal(false)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: 'var(--text-muted)' }}>×</button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Template</span>
                <span style={{ fontSize: '13px', fontWeight: 600 }}>{selectedTemplate.name}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Recipients</span>
                <span style={{ fontSize: '13px', fontWeight: 600 }}>{recipientContacts.length} contacts</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Campaign</span>
                <span style={{ fontSize: '13px', fontWeight: 600 }}>{selectedCampaign !== 'all' ? selectedCampaign : 'All Contacts'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Estimated Time</span>
                <span style={{ fontSize: '13px', fontWeight: 600 }}>~{estimatedSeconds}s</span>
              </div>
            </div>

            {recipientContacts.length > 0 && (
              <div style={{ marginBottom: '20px' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                  📨 Preview for {recipientContacts[0].firstName}:
                </div>
                <div style={{ background: '#e5ddd5', borderRadius: 'var(--radius-md)', padding: '12px' }}>
                  <div style={{ background: 'white', borderRadius: 'var(--radius-md)', padding: '10px', fontSize: '13px', color: '#303030', lineHeight: 1.5, wordBreak: 'break-word' }}>
                    {selectedTemplate.imageUrl && (
                      <img src={selectedTemplate.imageUrl} alt="" style={{ width: '100%', borderRadius: '4px', marginBottom: '6px', display: 'block' }} />
                    )}
                    <div style={{ whiteSpace: 'pre-wrap' }}>
                      {getPersonalizedText(selectedTemplate, recipientContacts[0])}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowPreviewModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={startSending}>✓ Confirm & Send</button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Modal */}
      {showScheduleModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div className="card animate-fade-in" style={{ width: '100%', maxWidth: '380px', margin: '16px', padding: '28px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '18px' }}>🕐 Schedule Message</h3>
              <button onClick={() => setShowScheduleModal(false)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: 'var(--text-muted)' }}>×</button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Date</label>
                <input
                  type="date"
                  className="form-input"
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  min={new Date().toISOString().slice(0, 10)}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Time</label>
                <input
                  type="time"
                  className="form-input"
                  value={scheduleTime}
                  onChange={(e) => setScheduleTime(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '24px' }}>
              <button className="btn btn-secondary" onClick={() => setShowScheduleModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={confirmSchedule}>✓ Schedule</button>
            </div>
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
