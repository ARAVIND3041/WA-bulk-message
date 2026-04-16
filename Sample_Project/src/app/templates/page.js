'use client';
import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { saveTemplates, loadTemplates, protectRoute, loadQuickReplies, saveQuickReplies, addActivity } from '@/lib/storage';

const PRESET_THEMES = [
  { id: 'festival', label: '🎉 Festival', colors: { bg: '#fff3e0', accent: '#ff9800', text: '#e65100' } },
  { id: 'diwali', label: '🪔 Diwali', colors: { bg: '#fff8e1', accent: '#ff6f00', text: '#bf360c' } },
  { id: 'pongal', label: '🌾 Pongal', colors: { bg: '#e8f5e9', accent: '#4caf50', text: '#1b5e20' } },
  { id: 'christmas', label: '🎄 Christmas', colors: { bg: '#ffebee', accent: '#c62828', text: '#1a1a1a' } },
  { id: 'business', label: '🏢 Business Offer', colors: { bg: '#e3f2fd', accent: '#1565c0', text: '#0d47a1' } },
  { id: 'door_offer', label: '🚪 Door Offers', colors: { bg: '#f3e5f5', accent: '#7b1fa2', text: '#4a148c' } },
  { id: 'general', label: '📢 General', colors: { bg: '#ffffff', accent: '#25d366', text: '#1a1a1a' } },
];

const PERSONALIZATION_TAGS = [
  { tag: '{{first_name}}', label: 'First Name' },
  { tag: '{{last_name}}', label: 'Last Name' },
  { tag: '{{phone}}', label: 'Phone' },
  { tag: '{{company}}', label: 'Company Name' },
  { tag: '{{date}}', label: 'Today\'s Date' },
  { tag: '{{discount}}', label: 'Discount %' },
];

const EMOJI_SHORTCUTS = ['🎉', '🪔', '🌾', '🎄', '✨', '🔥', '🎁', '📦', '💸', '📞', '📍', '✅', '⚠️', '⭐'];

export default function TemplatesPage() {
  const [templates, setTemplates] = useState([]);
  const [isEditing, setIsEditing] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [selectedTheme, setSelectedTheme] = useState(PRESET_THEMES[6]);
  const [imageUrl, setImageUrl] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [toast, setToast] = useState(null);
  const [editorHtml, setEditorHtml] = useState('');
  const [activeFormats, setActiveFormats] = useState({});
  const editorRef = useRef(null);
  const imageInputRef = useRef(null);
  const isInitializedRef = useRef(false);

  const [formErrors, setFormErrors] = useState({});
  const [currentUser, setCurrentUser] = useState(null);
  const router = useRouter();

  // Category filter
  const [filterCategory, setFilterCategory] = useState('all');

  // Tab switcher
  const [activeTab, setActiveTab] = useState('templates');

  // Quick Replies state
  const [quickReplies, setQuickReplies] = useState([]);
  const [qrTitle, setQrTitle] = useState('');
  const [qrText, setQrText] = useState('');
  const [qrErrors, setQrErrors] = useState({});

  useEffect(() => {
    const user = protectRoute(router);
    if (!user) return;
    setCurrentUser(user);

    const stored = loadTemplates();
    if (stored.length > 0) setTemplates(stored);

    const qrs = loadQuickReplies();
    setQuickReplies(qrs);
  }, [router]);

  useEffect(() => {
    if (templates.length > 0 || isInitializedRef.current) {
      saveTemplates(templates);
      isInitializedRef.current = true;
    }
  }, [templates]);

  function showToast(message, type = 'success') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }

  function startNewTemplate() {
    setTemplateName('');
    setSelectedTheme(PRESET_THEMES[6]);
    setImageUrl('');
    setEditingId(null);
    setEditorHtml('');
    setFormErrors({});
    setIsEditing(true);
    setTimeout(() => {
      if (editorRef.current) {
        editorRef.current.innerHTML = '';
        editorRef.current.focus();
      }
    }, 50);
  }

  function editTemplate(template) {
    setTemplateName(template.name);
    setSelectedTheme(PRESET_THEMES.find(t => t.id === template.type) || PRESET_THEMES[6]);
    setImageUrl(template.imageUrl || '');
    setEditingId(template.id);
    setEditorHtml(template.bodyHtml || template.bodyText || '');
    setFormErrors({});
    setIsEditing(true);
    setTimeout(() => {
      if (editorRef.current) {
        editorRef.current.innerHTML = template.bodyHtml || template.bodyText || '';
        editorRef.current.focus();
      }
    }, 50);
  }

  function duplicateTemplate(template) {
    const copy = {
      ...template,
      id: Date.now(),
      name: `Copy of ${template.name}`,
      createdAt: new Date().toISOString(),
    };
    setTemplates(prev => [...prev, copy]);
    addActivity('Template Duplicated', copy.name, currentUser.username);
    showToast('Template duplicated', 'success');
  }

  function saveSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) return sel.getRangeAt(0).cloneRange();
    return null;
  }

  function restoreSelection(range) {
    if (range) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }

  function checkActiveFormats() {
    setActiveFormats({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      strikethrough: document.queryCommandState('strikeThrough'),
    });
  }

  function handleFormat(command, value = null) {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    setTimeout(() => {
      document.execCommand(command, false, value);
      checkActiveFormats();
      syncEditorContent();
    }, 10);
  }

  function syncEditorContent() {
    if (editorRef.current) {
      setEditorHtml(editorRef.current.innerHTML);
    }
  }

  function insertTag(tag) {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const textNode = document.createTextNode(tag);
      range.insertNode(textNode);
      range.setStartAfter(textNode);
      range.setEndAfter(textNode);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      editor.innerHTML += tag;
    }
    syncEditorContent();
  }

  function handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Image must be less than 5MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => setImageUrl(ev.target.result);
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  function saveTemplate() {
    const bodyHtml = editorRef.current?.innerHTML || editorHtml || '';
    const bodyText = editorRef.current?.innerText || '';

    const errors = {};
    if (!templateName.trim()) errors.name = 'Template name is required';
    if (!bodyText.trim() && !imageUrl) errors.body = 'Please add a message or upload an image';
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      if (errors.body) showToast('Please add a message or upload an image', 'error');
      else if (errors.name) showToast('Please enter a template name', 'error');
      return;
    }

    const currentTemplate = templates.find(t => t.id === editingId) || {};

    const templateToSave = {
      id: editingId || Date.now(),
      name: templateName.trim(),
      type: selectedTheme.id,
      bodyText: bodyText,
      bodyHtml: bodyHtml,
      imageUrl: imageUrl,
      createdAt: currentTemplate.createdAt || new Date().toISOString(),
      createdBy: currentTemplate.createdBy || currentUser.username,
    };

    setTemplates(prev => {
      const existing = prev.findIndex(t => t.id === templateToSave.id);
      if (existing >= 0) {
        const updated = [...prev];
        updated[existing] = templateToSave;
        return updated;
      }
      return [...prev, templateToSave];
    });

    showToast('Template saved successfully!', 'success');
    setIsEditing(false);
  }

  function deleteTemplate(id, name) {
    if (!confirm(`Delete template "${name}"? This cannot be undone.`)) return;
    setTemplates(prev => prev.filter(t => t.id !== id));
    showToast('Template deleted', 'info');
  }

  function getPreviewText(htmlContent) {
    if (!htmlContent) return 'Your message will appear here...';
    let text = htmlContent;
    text = text.replace(/<(div|p|h[1-6])[^>]*>/gi, '\n');
    text = text.replace(/<\/(div|p|h[1-6])>/gi, '\n');
    text = text.replace(/<br\s*\/?>/gi, '\n');
    text = text.replace(/<li[^>]*>/gi, '• ');
    text = text.replace(/<\/?(ul|ol|li)[^>]*>/gi, '\n');
    text = text.replace(/<b\b[^>]*>(.*?)<\/b>/gi, '*$1*');
    text = text.replace(/<strong\b[^>]*>(.*?)<\/strong>/gi, '*$1*');
    text = text.replace(/<i\b[^>]*>(.*?)<\/i>/gi, '_$1_');
    text = text.replace(/<em\b[^>]*>(.*?)<\/em>/gi, '_$1_');
    text = text.replace(/<strike\b[^>]*>(.*?)<\/strike>/gi, '~$1~');
    text = text.replace(/<s\b[^>]*>(.*?)<\/s>/gi, '~$1~');
    text = text.replace(/<del\b[^>]*>(.*?)<\/del>/gi, '~$1~');
    text = text.replace(/<code\b[^>]*>(.*?)<\/code>/gi, '```$1```');
    text = text.replace(/<pre\b[^>]*>(.*?)<\/pre>/gi, '```$1```');
    text = text.replace(/<[^>]+>/g, '');
    text = text.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
    const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    return text.trim()
      .replace(/\{\{first_name\}\}/g, 'Aravind')
      .replace(/\{\{last_name\}\}/g, 'M')
      .replace(/\{\{phone\}\}/g, '9876543210')
      .replace(/\{\{company\}\}/g, process.env.NEXT_PUBLIC_SHOP_NAME || 'Your Business')
      .replace(/\{\{date\}\}/g, today)
      .replace(/\{\{discount\}\}/g, '10% OFF');
  }

  // Quick Replies functions
  function saveQuickReply() {
    const errors = {};
    if (!qrTitle.trim()) errors.title = 'Title is required';
    if (!qrText.trim()) errors.text = 'Message text is required';
    setQrErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const newQR = {
      id: Date.now(),
      title: qrTitle.trim(),
      text: qrText.trim(),
      createdAt: new Date().toISOString(),
    };
    const updated = [...quickReplies, newQR];
    setQuickReplies(updated);
    saveQuickReplies(updated);
    addActivity('Quick Reply Added', newQR.title, currentUser.username);
    showToast('Quick reply added', 'success');
    setQrTitle('');
    setQrText('');
    setQrErrors({});
  }

  function deleteQuickReply(id, title) {
    if (!confirm(`Delete quick reply "${title}"?`)) return;
    const updated = quickReplies.filter(q => q.id !== id);
    setQuickReplies(updated);
    saveQuickReplies(updated);
    showToast('Quick reply deleted', 'info');
  }

  function copyQuickReply(text) {
    navigator.clipboard.writeText(text).then(() => showToast('Copied!', 'success'));
  }

  if (!currentUser) return null;

  const filteredTemplates = filterCategory === 'all'
    ? templates
    : templates.filter(t => t.type === filterCategory);

  // Template Gallery View
  if (!isEditing) {
    return (
      <div className="animate-fade-in">
        <div className="page-header">
          <div className="flex-between">
            <div>
              <h1>🎨 Templates</h1>
              <p>Design message templates for festivals, offers, and marketing</p>
            </div>
            {activeTab === 'templates' && (
              <button className="btn btn-primary" onClick={startNewTemplate}>
                ＋ Create Template
              </button>
            )}
          </div>
        </div>

        {/* Tab Switcher */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', borderBottom: '2px solid var(--border-color)', paddingBottom: '0' }}>
          {[
            { id: 'templates', label: '🎨 Templates' },
            { id: 'quickreplies', label: '⚡ Quick Replies' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: '10px 20px',
                background: 'none',
                border: 'none',
                borderBottom: activeTab === tab.id ? '2px solid var(--accent-green)' : '2px solid transparent',
                color: activeTab === tab.id ? 'var(--accent-green)' : 'var(--text-muted)',
                fontWeight: activeTab === tab.id ? 700 : 400,
                fontSize: '14px',
                cursor: 'pointer',
                marginBottom: '-2px',
                transition: 'all 0.2s',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Templates Tab */}
        {activeTab === 'templates' && (
          <>
            {/* Category Filter Pills */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px' }}>
              <button
                onClick={() => setFilterCategory('all')}
                style={{
                  padding: '5px 14px', borderRadius: '999px', fontSize: '12px',
                  border: '1px solid var(--border-color)', cursor: 'pointer',
                  background: filterCategory === 'all' ? 'var(--accent-green)' : 'var(--bg-input)',
                  color: filterCategory === 'all' ? 'white' : 'var(--text-secondary)',
                  fontWeight: filterCategory === 'all' ? 600 : 400,
                  transition: 'all 0.2s',
                }}
              >
                All ({templates.length})
              </button>
              {PRESET_THEMES.map(theme => {
                const count = templates.filter(t => t.type === theme.id).length;
                if (count === 0) return null;
                return (
                  <button
                    key={theme.id}
                    onClick={() => setFilterCategory(theme.id)}
                    style={{
                      padding: '5px 14px', borderRadius: '999px', fontSize: '12px',
                      border: '1px solid var(--border-color)', cursor: 'pointer',
                      background: filterCategory === theme.id ? 'var(--accent-green)' : 'var(--bg-input)',
                      color: filterCategory === theme.id ? 'white' : 'var(--text-secondary)',
                      fontWeight: filterCategory === theme.id ? 600 : 400,
                      transition: 'all 0.2s',
                    }}
                  >
                    {theme.label} ({count})
                  </button>
                );
              })}
            </div>

            {filteredTemplates.length > 0 ? (
              <div className="templates-grid">
                {filteredTemplates.map((template) => {
                  const theme = PRESET_THEMES.find(t => t.id === template.type) || PRESET_THEMES[6];
                  return (
                    <div key={template.id} className="template-card" onClick={() => editTemplate(template)}>
                      <div className="template-card-preview" style={{ background: theme.colors.bg }}>
                        {template.imageUrl ? (
                          <img src={template.imageUrl} alt={template.name} />
                        ) : (
                          <span style={{ fontSize: '64px' }}>
                            {theme.id === 'diwali' ? '🪔' : theme.id === 'pongal' ? '🌾' : theme.id === 'christmas' ? '🎄' : theme.id === 'door_offer' ? '🚪' : theme.id === 'business' ? '🏢' : theme.id === 'festival' ? '🎉' : '📢'}
                          </span>
                        )}
                      </div>
                      <div className="template-card-body">
                        <h3>{template.name}</h3>
                        <p style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                          {template.bodyText}
                        </p>
                      </div>
                      <div className="template-card-footer">
                        <span className="template-card-type">
                          {PRESET_THEMES.find(t => t.id === template.type)?.label || 'General'}
                        </span>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          By {template.createdBy || 'admin'}
                        </span>
                        <div style={{ display: 'flex', gap: '4px' }} onClick={e => e.stopPropagation()}>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={(e) => { e.stopPropagation(); duplicateTemplate(template); }}
                            style={{ padding: '4px 8px', fontSize: '11px' }}
                            title="Duplicate template"
                          >
                            ⧉ Duplicate
                          </button>
                          {currentUser?.role === 'admin' && (
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={(e) => { e.stopPropagation(); deleteTemplate(template.id, template.name); }}
                              style={{ padding: '4px 10px', fontSize: '11px' }}
                            >
                              🗑️
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state mt-xl">
                <div className="empty-state-icon">🎨</div>
                <h3>{filterCategory === 'all' ? 'No templates yet' : 'No templates in this category'}</h3>
                <p>Create your first message template for festival greetings, business offers, or general marketing.</p>
                <button className="btn btn-primary mt-lg" onClick={startNewTemplate}>
                  ＋ Create Your First Template
                </button>
              </div>
            )}
          </>
        )}

        {/* Quick Replies Tab */}
        {activeTab === 'quickreplies' && (
          <div>
            {/* Add Quick Reply Form */}
            <div className="card mb-lg">
              <h3 style={{ fontSize: '16px', marginBottom: '16px' }}>⚡ Add Quick Reply</h3>
              <div className="form-group">
                <label className="form-label">Title <span style={{ color: 'var(--accent-red)' }}>*</span></label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g., Welcome Message"
                  value={qrTitle}
                  onChange={(e) => { setQrTitle(e.target.value); if (e.target.value.trim()) setQrErrors(p => ({ ...p, title: undefined })); }}
                  style={qrErrors.title ? { borderColor: 'var(--accent-red)' } : {}}
                />
                {qrErrors.title && (
                  <div style={{ fontSize: '12px', color: 'var(--accent-red)', marginTop: '4px' }}>⚠️ {qrErrors.title}</div>
                )}
              </div>
              <div className="form-group">
                <label className="form-label">Message Text <span style={{ color: 'var(--accent-red)' }}>*</span></label>
                <textarea
                  className="form-input"
                  placeholder="Type your quick reply message here..."
                  rows={3}
                  value={qrText}
                  onChange={(e) => { setQrText(e.target.value); if (e.target.value.trim()) setQrErrors(p => ({ ...p, text: undefined })); }}
                  style={{ resize: 'vertical', ...(qrErrors.text ? { borderColor: 'var(--accent-red)' } : {}) }}
                />
                {qrErrors.text && (
                  <div style={{ fontSize: '12px', color: 'var(--accent-red)', marginTop: '4px' }}>⚠️ {qrErrors.text}</div>
                )}
              </div>
              <button className="btn btn-primary" onClick={saveQuickReply}>
                ＋ Add Quick Reply
              </button>
            </div>

            {/* Quick Replies List */}
            {quickReplies.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {quickReplies.map(qr => (
                  <div key={qr.id} className="card" style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '6px', color: 'var(--text-primary)' }}>
                          {qr.title}
                        </div>
                        <div style={{
                          fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5,
                          display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                        }}>
                          {qr.text}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => copyQuickReply(qr.text)}
                          title="Copy text"
                        >
                          📋 Copy
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => deleteQuickReply(qr.id, qr.title)}
                          title="Delete"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <div className="empty-state-icon">⚡</div>
                <h3>No quick replies yet</h3>
                <p>Add quick reply messages to copy and use them instantly in chats.</p>
              </div>
            )}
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

  // Template Editor View
  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div className="flex-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1>✏️ Template Editor</h1>
            <p>Design your WhatsApp marketing message</p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-secondary" onClick={() => setIsEditing(false)}>← Back</button>
            <button className="btn btn-primary" onClick={saveTemplate}>💾 Save Template</button>
          </div>
        </div>
      </div>

      {/* Template Settings */}
      <div className="card mb-lg">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '16px' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Template Name *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g., Happy Pongal 2026"
              value={templateName}
              onChange={(e) => { setTemplateName(e.target.value); if (e.target.value.trim()) setFormErrors(p => ({ ...p, name: undefined })); }}
              style={formErrors.name ? { borderColor: 'var(--accent-red)' } : {}}
            />
            {formErrors.name && (
              <div style={{ fontSize: '12px', color: 'var(--accent-red)', marginTop: '4px' }}>⚠️ {formErrors.name}</div>
            )}
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Category / Theme</label>
            <select
              className="form-select"
              value={selectedTheme.id}
              onChange={(e) => {
                const theme = PRESET_THEMES.find(t => t.id === e.target.value);
                setSelectedTheme(theme);
              }}
            >
              {PRESET_THEMES.map(theme => (
                <option key={theme.id} value={theme.id}>{theme.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Personalization Tags */}
      <div className="card mb-lg">
        <label className="form-label" style={{ marginBottom: '8px' }}>📝 Insert Personalization Tags (click to add to message)</label>
        <div className="tag-container">
          {PERSONALIZATION_TAGS.map((pt) => (
            <button key={pt.tag} className="tag" onClick={() => insertTag(pt.tag)}>
              ＋ {pt.label}
            </button>
          ))}
        </div>
        <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '8px' }}>
          Tags like {'{{first_name}}'} will be replaced with actual customer data when sending.
        </p>
      </div>

      {/* Editor + Preview */}
      <div className="editor-container">
        {/* Editor Panel */}
        <div className="editor-panel">
          {/* Formatting Toolbar */}
          <div className="editor-toolbar">
            <button
              className={`editor-toolbar-btn ${activeFormats.bold ? 'active' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); handleFormat('bold'); }}
              title="Bold (Ctrl+B)"
            >
              <strong>B</strong>
            </button>
            <button
              className={`editor-toolbar-btn ${activeFormats.italic ? 'active' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); handleFormat('italic'); }}
              title="Italic (Ctrl+I)"
            >
              <em>I</em>
            </button>
            <button
              className={`editor-toolbar-btn ${activeFormats.underline ? 'active' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); handleFormat('underline'); }}
              title="Underline (Ctrl+U)"
            >
              <u>U</u>
            </button>
            <button
              className={`editor-toolbar-btn ${activeFormats.strikethrough ? 'active' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); handleFormat('strikeThrough'); }}
              title="Strikethrough (WhatsApp ~text~)"
            >
              <strike>S</strike>
            </button>
            <button
              className="editor-toolbar-btn"
              onMouseDown={(e) => { e.preventDefault(); handleFormat('formatBlock', 'PRE'); }}
              title="Monospace (WhatsApp ```text```)"
            >
              <code style={{ fontSize: '11px' }}>{'</>'}</code>
            </button>
            <div className="editor-toolbar-divider"></div>
            <button
              className="editor-toolbar-btn"
              onMouseDown={(e) => { e.preventDefault(); handleFormat('fontSize', '5'); }}
              title="Large Text"
            >
              A<span style={{ fontSize: '8px', verticalAlign: 'super' }}>↑</span>
            </button>
            <button
              className="editor-toolbar-btn"
              onMouseDown={(e) => { e.preventDefault(); handleFormat('fontSize', '3'); }}
              title="Normal Text"
            >
              A
            </button>
            <button
              className="editor-toolbar-btn"
              onMouseDown={(e) => { e.preventDefault(); handleFormat('fontSize', '1'); }}
              title="Small Text"
            >
              A<span style={{ fontSize: '8px', verticalAlign: 'sub' }}>↓</span>
            </button>
            <div className="editor-toolbar-divider"></div>
            <button
              className="editor-toolbar-btn"
              onMouseDown={(e) => { e.preventDefault(); handleFormat('foreColor', selectedTheme.colors.accent); }}
              title="Theme Color"
            >
              <span style={{ color: selectedTheme.colors.accent, fontWeight: 700 }}>A</span>
            </button>
            <button
              className="editor-toolbar-btn"
              onMouseDown={(e) => { e.preventDefault(); handleFormat('foreColor', '#e53935'); }}
              title="Red Color"
            >
              <span style={{ color: '#e53935', fontWeight: 700 }}>A</span>
            </button>
            <button
              className="editor-toolbar-btn"
              onMouseDown={(e) => { e.preventDefault(); handleFormat('foreColor', '#1a1a1a'); }}
              title="Black Text"
            >
              <span style={{ fontWeight: 700 }}>A</span>
            </button>
            <div className="editor-toolbar-divider"></div>
            <button
              className="editor-toolbar-btn"
              onMouseDown={(e) => { e.preventDefault(); handleFormat('justifyLeft'); }}
              title="Align Left"
            >
              ☰
            </button>
            <button
              className="editor-toolbar-btn"
              onMouseDown={(e) => { e.preventDefault(); handleFormat('justifyCenter'); }}
              title="Align Center"
            >
              ≡
            </button>
            <button
              className="editor-toolbar-btn"
              onMouseDown={(e) => { e.preventDefault(); handleFormat('insertUnorderedList'); }}
              title="Bullet List"
            >
              •
            </button>

            <div className="editor-toolbar-divider"></div>

            <div style={{ position: 'relative', display: 'inline-block' }}>
              <button
                className="editor-toolbar-btn"
                onMouseDown={(e) => {
                  e.preventDefault();
                  const picker = document.getElementById('emoji-picker');
                  picker.style.display = picker.style.display === 'none' ? 'flex' : 'none';
                }}
                title="Emojis"
              >
                😀
              </button>
              <div id="emoji-picker" style={{
                display: 'none', position: 'absolute', top: '100%', left: '0',
                background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                borderRadius: '8px', padding: '8px', zIndex: 100,
                boxShadow: '0 4px 12px rgba(0,0,0,0.15)', width: '220px',
                flexWrap: 'wrap', gap: '4px', marginTop: '4px'
              }}>
                {EMOJI_SHORTCUTS.map(emoji => (
                  <button key={emoji} onMouseDown={(e) => {
                    e.preventDefault();
                    insertTag(emoji);
                    document.getElementById('emoji-picker').style.display = 'none';
                  }} style={{
                    background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer',
                    padding: '4px', borderRadius: '4px'
                  }} className="hover:bg-input">
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <button
              className="editor-toolbar-btn"
              onMouseDown={(e) => {
                e.preventDefault();
                imageInputRef.current?.click();
              }}
              title="Upload Image"
            >
              🖼️
            </button>
            <input ref={imageInputRef} type="file" accept="image/*" hidden onChange={handleImageUpload} />
          </div>

          {/* Editor Content Area */}
          <div className="editor-canvas">
            {imageUrl && (
              <div style={{ marginBottom: '12px', position: 'relative', display: 'inline-block' }}>
                <img src={imageUrl} alt="Template" style={{ maxHeight: '200px', borderRadius: '8px', maxWidth: '100%' }} />
                <button
                  onClick={() => setImageUrl('')}
                  style={{
                    position: 'absolute', top: '4px', right: '4px',
                    width: '28px', height: '28px', borderRadius: '50%',
                    background: 'rgba(0,0,0,0.7)', color: 'white',
                    fontSize: '14px', display: 'flex', alignItems: 'center',
                    justifyContent: 'center', cursor: 'pointer', border: 'none',
                  }}
                >
                  ✕
                </button>
              </div>
            )}
            <div
              ref={editorRef}
              className="editor-workspace"
              contentEditable={true}
              suppressContentEditableWarning={true}
              onInput={() => { syncEditorContent(); setFormErrors(p => ({ ...p, body: undefined })); }}
              onKeyUp={checkActiveFormats}
              onMouseUp={checkActiveFormats}
              style={{
                background: selectedTheme.colors.bg,
                direction: 'ltr',
                textAlign: 'left',
                unicodeBidi: 'plaintext',
                ...(formErrors.body ? { outline: '2px solid var(--accent-red)', borderRadius: '6px' } : {}),
              }}
              data-placeholder="Start typing your message here..."
            />
            {formErrors.body && (
              <div style={{ fontSize: '12px', color: 'var(--accent-red)', marginTop: '6px' }}>⚠️ {formErrors.body}</div>
            )}
          </div>
        </div>

        {/* Preview Panel */}
        <div className="preview-panel">
          <div className="preview-header">
            <span>📱</span>
            <h3>WhatsApp Preview</h3>
          </div>
          <div className="phone-preview">
            <div className="phone-frame">
              <div style={{
                background: '#075e54',
                padding: '10px 14px',
                borderRadius: '8px 8px 0 0',
                display: 'flex', alignItems: 'center', gap: '8px',
                marginBottom: '8px',
              }}>
                <div style={{
                  width: '30px', height: '30px', borderRadius: '50%',
                  background: 'rgba(255,255,255,0.2)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '14px',
                }}>🏪</div>
                <div>
                  <div style={{ color: 'white', fontSize: '13px', fontWeight: 600 }}>{process.env.NEXT_PUBLIC_SHOP_NAME || 'Your Business'}</div>
                  <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: '10px' }}>Business Account</div>
                </div>
              </div>

              <div className="phone-message-bubble" style={{ padding: imageUrl ? 0 : undefined, overflow: 'hidden' }}>
                {imageUrl && (
                  <img src={imageUrl} alt="Template" style={{
                    width: '100%',
                    borderRadius: imageUrl ? '6px 6px 0 0' : '6px',
                    display: 'block',
                  }} />
                )}
                <div style={{ padding: imageUrl ? '8px 10px 6px' : 0 }}>
                  <div style={{ whiteSpace: 'pre-wrap', fontSize: '14.2px', color: '#111b21', lineHeight: '19px', fontFamily: '"Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif' }}>
                    {getPreviewText(editorHtml || 'Your message will appear here...')}
                  </div>
                  <div className="phone-message-time">
                    {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ✓✓
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {toast && (
        <div className={`toast ${toast.type}`}>
          {toast.type === 'success' ? '✅' : toast.type === 'error' ? '❌' : 'ℹ️'} {toast.message}
        </div>
      )}
    </div>
  );
}
