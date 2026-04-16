'use client';
import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { saveContacts, loadContacts, protectRoute, addActivity } from '@/lib/storage';

const EMPTY_FORM = { firstName: '', lastName: '', phone: '', campaign: '', tags: '' };

export default function ContactsPage() {
  const [contacts, setContacts] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const [previewData, setPreviewData] = useState(null);
  const [campaignName, setCampaignName] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [toast, setToast] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState('all');
  const [currentUser, setCurrentUser] = useState(null);
  const [selectedTag, setSelectedTag] = useState('all');

  // Modal state
  const [modalMode, setModalMode] = useState(null);
  const [editingContact, setEditingContact] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});

  const router = useRouter();
  const fileRef = useRef(null);

  useEffect(() => {
    const user = protectRoute(router);
    if (!user) return;
    setCurrentUser(user);
    const stored = loadContacts();
    if (stored.length > 0) setContacts(stored);
  }, [router]);

  useEffect(() => {
    if (contacts.length > 0) saveContacts(contacts);
  }, [contacts]);

  function showToast(message, type = 'success') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }

  function getCampaigns() {
    return [...new Set(contacts.map(c => c.campaign).filter(Boolean))];
  }

  function getAllTags() {
    const tagSet = new Set();
    contacts.forEach(c => { if (c.tags && c.tags.length > 0) c.tags.forEach(t => tagSet.add(t)); });
    return [...tagSet];
  }

  async function downloadTemplate() {
    const XLSX = await import('xlsx');
    const templateData = [
      { 'First Name': 'Aravind', 'Last Name': 'Kumar', 'Phone Number': '919876543210' },
      { 'First Name': 'Priya',   'Last Name': 'Sharma', 'Phone Number': '919123456789' },
      { 'First Name': 'Ramesh',  'Last Name': 'Babu',   'Phone Number': '917654321098' },
    ];
    const worksheet = XLSX.utils.json_to_sheet(templateData);
    worksheet['!cols'] = [{ wch: 16 }, { wch: 16 }, { wch: 18 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Contacts');
    XLSX.writeFile(workbook, 'contacts_template.xlsx');
    showToast('Template downloaded!', 'success');
  }

  async function handleFile(file) {
    if (!file) return;
    if (!file.name.match(/\.(xlsx|xls|csv)$/i)) {
      showToast('Please upload an Excel file (.xlsx, .xls) or CSV file', 'error');
      return;
    }
    setIsLoading(true);
    setFileName(file.name);
    try {
      const XLSX = await import('xlsx');
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: 'array' });
          const worksheet = workbook.Sheets[workbook.SheetNames[0]];
          const jsonData = XLSX.utils.sheet_to_json(worksheet);

          if (jsonData.length === 0) {
            showToast('The Excel file is empty', 'error');
            setIsLoading(false);
            return;
          }

          const allRows = jsonData.map((row, index) => {
            const keys = Object.keys(row);
            const firstName = row['First Name'] || row['first_name'] || row['FirstName']
              || row['first name'] || row['FIRST NAME'] || row['Name'] || row['name'] || row[keys[0]] || '';
            const lastName = row['Last Name'] || row['last_name'] || row['LastName']
              || row['last name'] || row['LAST NAME'] || row['Surname'] || row[keys[1]] || '';
            const rawPhone = String(row['Phone'] || row['Phone Number'] || row['phone_number']
              || row['phone'] || row['Mobile'] || row['mobile'] || row['PHONE']
              || row['Phone No'] || row['Contact'] || row[keys[2]] || '');
            const phone = rawPhone.replace(/[^0-9+]/g, '').trim();
            return { rowNum: index + 2, firstName: String(firstName).trim(), lastName: String(lastName).trim(), phone, rawPhone };
          });

          let valid = [];
          const skipped = [];
          allRows.forEach(r => {
            if (!r.phone) {
              skipped.push(`Row ${r.rowNum} (${r.firstName || 'unnamed'}): phone is empty`);
            } else if (r.phone.length < 10) {
              skipped.push(`Row ${r.rowNum} (${r.firstName || 'unnamed'}): "${r.rawPhone}" has only ${r.phone.length} digit(s)`);
            } else {
              valid.push({ id: valid.length + 1, firstName: r.firstName, lastName: r.lastName, phone: r.phone });
            }
          });

          // Duplicate detection against existing contacts
          const existingPhones = new Set(contacts.map(c => c.phone));
          const dupes = valid.filter(v => existingPhones.has(v.phone));
          valid = valid.filter(v => !existingPhones.has(v.phone));

          if (dupes.length > 0) {
            const dupePhones = dupes.slice(0, 3).map(d => d.phone).join(', ');
            const more = dupes.length > 3 ? ` (+${dupes.length - 3} more)` : '';
            showToast(`⚠️ ${dupes.length} duplicate(s) skipped: ${dupePhones}${more}`, 'error');
          }

          if (valid.length === 0) {
            showToast('No valid contacts found — all rows have missing, short, or duplicate phone numbers.', 'error');
            setIsLoading(false);
            return;
          }

          setPreviewData(valid);

          if (!dupes.length && skipped.length > 0) {
            const preview = skipped.slice(0, 3).join('; ');
            const more = skipped.length > 3 ? ` (+${skipped.length - 3} more)` : '';
            showToast(`⚠️ ${skipped.length} row(s) skipped — invalid phone: ${preview}${more}`, 'error');
          } else if (!dupes.length) {
            showToast(`Found ${valid.length} valid contacts in ${file.name}`, 'info');
          }
        } catch (err) {
          console.error('Parse error:', err);
          showToast('Error parsing file. Please check the format and try again.', 'error');
        }
        setIsLoading(false);
      };
      reader.onerror = () => { showToast('Error reading file', 'error'); setIsLoading(false); };
      reader.readAsArrayBuffer(file);
    } catch (err) {
      console.error('Import error:', err);
      showToast('Error loading Excel parser. Please refresh and try again.', 'error');
      setIsLoading(false);
    }
  }

  function confirmUpload() {
    if (!previewData || previewData.length === 0) return;
    if (!campaignName.trim()) {
      showToast('Please enter a campaign/purpose name for this upload', 'error');
      return;
    }
    const startId = contacts.length;
    const newContacts = previewData.map((c, i) => ({
      ...c,
      id: startId + i + 1,
      campaign: campaignName.trim(),
      tags: [],
      uploadedBy: currentUser.username,
      uploadedAt: new Date().toISOString(),
    }));
    const allContacts = [...contacts, ...newContacts];
    setContacts(allContacts);
    saveContacts(allContacts);
    addActivity('Contacts Uploaded', `${newContacts.length} contacts uploaded for ${campaignName.trim()}`, currentUser.username);
    showToast(`✅ ${newContacts.length} contacts uploaded for "${campaignName.trim()}"!`, 'success');
    setPreviewData(null);
    setFileName('');
    setCampaignName('');
  }

  function cancelUpload() {
    setPreviewData(null);
    setFileName('');
    setCampaignName('');
  }

  function clearCampaign(campaign) {
    const updated = contacts.filter(c => c.campaign !== campaign);
    setContacts(updated);
    saveContacts(updated);
    showToast(`Cleared all contacts from "${campaign}"`, 'info');
  }

  function clearAll() {
    setContacts([]);
    saveContacts([]);
    showToast('All contacts cleared', 'info');
  }

  function openAddModal() {
    const defaultCampaign = selectedCampaign !== 'all' ? selectedCampaign : (getCampaigns()[0] || '');
    setFormData({ ...EMPTY_FORM, campaign: defaultCampaign });
    setFormErrors({});
    setEditingContact(null);
    setModalMode('add');
  }

  function openEditModal(contact) {
    setFormData({
      firstName: contact.firstName,
      lastName: contact.lastName,
      phone: contact.phone,
      campaign: contact.campaign || '',
      tags: (contact.tags || []).join(', '),
    });
    setFormErrors({});
    setEditingContact(contact);
    setModalMode('edit');
  }

  function closeModal() {
    setModalMode(null);
    setEditingContact(null);
    setFormData(EMPTY_FORM);
    setFormErrors({});
  }

  function validateForm() {
    const errors = {};
    if (!formData.firstName.trim()) errors.firstName = 'First name is required';
    const cleaned = formData.phone.replace(/[^0-9+]/g, '');
    if (cleaned.length < 10) errors.phone = 'Phone must have at least 10 digits';
    if (!formData.campaign.trim()) errors.campaign = 'Campaign/group name is required';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  function saveContact() {
    if (!validateForm()) return;
    const cleanedPhone = formData.phone.replace(/[^0-9+]/g, '');
    const parsedTags = formData.tags.split(',').map(t => t.trim()).filter(Boolean);

    if (modalMode === 'add') {
      // Duplicate phone check
      const duplicate = contacts.find(c => c.phone === cleanedPhone);
      if (duplicate) {
        showToast('A contact with this phone number already exists', 'error');
        return;
      }
      const newContact = {
        id: Date.now(),
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        phone: cleanedPhone,
        campaign: formData.campaign.trim(),
        tags: parsedTags,
        uploadedBy: currentUser.username,
        uploadedAt: new Date().toISOString(),
      };
      const updated = [...contacts, newContact];
      setContacts(updated);
      saveContacts(updated);
      addActivity('Contact Added', `${newContact.firstName} ${newContact.lastName}`, currentUser.username);
      showToast(`Contact "${newContact.firstName}" added successfully`, 'success');
    } else {
      const updated = contacts.map(c =>
        c.id === editingContact.id
          ? { ...c, firstName: formData.firstName.trim(), lastName: formData.lastName.trim(), phone: cleanedPhone, campaign: formData.campaign.trim(), tags: parsedTags }
          : c
      );
      setContacts(updated);
      saveContacts(updated);
      addActivity('Contact Edited', `${formData.firstName.trim()} ${formData.lastName.trim()}`, currentUser.username);
      showToast(`Contact "${formData.firstName.trim()}" updated`, 'success');
    }
    closeModal();
  }

  function deleteContact(contact) {
    if (!confirm(`Delete ${contact.firstName} ${contact.lastName} (${contact.phone})?`)) return;
    const updated = contacts.filter(c => c.id !== contact.id);
    setContacts(updated.length > 0 ? updated : []);
    saveContacts(updated);
    addActivity('Contact Deleted', `${contact.firstName} ${contact.lastName}`, currentUser.username);
    showToast(`Contact "${contact.firstName}" deleted`, 'info');
  }

  const campaigns = getCampaigns();
  const allTags = getAllTags();

  const filteredContacts = contacts
    .filter(c => selectedCampaign === 'all' || c.campaign === selectedCampaign)
    .filter(c => selectedTag === 'all' || (c.tags && c.tags.includes(selectedTag)))
    .filter(c =>
      `${c.firstName} ${c.lastName} ${c.phone}`.toLowerCase().includes(searchTerm.toLowerCase())
    );

  if (!currentUser) return null;

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <h1>📁 Contacts</h1>
        <p>Upload your customer list from an Excel file</p>
      </div>

      {/* File Upload Area */}
      {!previewData && (
        <>
          <div className="card mb-lg" style={{ borderLeft: '3px solid var(--accent-blue)', padding: '14px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '2px' }}>📥 Need a template?</div>
                <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                  Download our sample Excel file with the correct column format (First Name, Last Name, Phone Number).
                </div>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={downloadTemplate} style={{ whiteSpace: 'nowrap' }}>
                ⬇️ Download Template
              </button>
            </div>
          </div>

          <div
            className={`file-uploader ${isDragging ? 'dragover' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFile(e.dataTransfer.files[0]);
            }}
            onClick={() => fileRef.current?.click()}
          >
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              hidden
              onChange={(e) => { handleFile(e.target.files[0]); e.target.value = ''; }}
            />
            {isLoading ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
                  <div className="loading-spinner" style={{ width: '40px', height: '40px', borderWidth: '3px' }}></div>
                </div>
                <h3>Reading Excel file...</h3>
                <p>Please wait while we parse your file</p>
              </>
            ) : (
              <>
                <div className="file-uploader-icon">📂</div>
                <h3>{isDragging ? 'Drop your file here!' : 'Upload Excel File'}</h3>
                <p>
                  Drag & drop your .xlsx file here, or click to browse<br />
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Required columns: First Name, Last Name, Phone Number
                  </span>
                </p>
              </>
            )}
          </div>
        </>
      )}

      {/* Preview Table */}
      {previewData && (
        <div className="animate-fade-in">
          <div className="card mb-lg" style={{ borderLeft: '3px solid var(--accent-green)' }}>
            <div style={{ display: 'flex', alignItems: 'start', gap: '12px' }}>
              <span style={{ fontSize: '28px' }}>🎯</span>
              <div style={{ flex: 1 }}>
                <h3 style={{ fontSize: '16px', marginBottom: '4px' }}>What is this upload for?</h3>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '12px' }}>
                  Give a purpose/campaign name so you can track results in the dashboard separately.
                </p>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g., Pongal 2026 Festival Offer, Diwali Sale, New Year Greeting..."
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  style={{ maxWidth: '500px' }}
                  autoFocus
                />
              </div>
            </div>
          </div>

          <div className="table-container">
            <div className="table-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3>📋 Preview: {fileName}</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {previewData.length} contacts found — Review before uploading
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button className="btn btn-secondary btn-sm" onClick={cancelUpload}>✕ Cancel</button>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={confirmUpload}
                  disabled={!campaignName.trim()}
                >
                  ✓ Upload for "{campaignName || '...'}"
                </button>
              </div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>First Name</th>
                    <th>Last Name</th>
                    <th>Phone Number</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {previewData.slice(0, 20).map((contact) => (
                    <tr key={contact.id}>
                      <td>{contact.id}</td>
                      <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{contact.firstName}</td>
                      <td>{contact.lastName}</td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{contact.phone}</td>
                      <td>
                        <span className="status-badge delivered">
                          <span className="status-dot delivered"></span>
                          Valid
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {previewData.length > 20 && (
              <div style={{ padding: '12px 24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                Showing 20 of {previewData.length} contacts
              </div>
            )}
          </div>
        </div>
      )}

      {/* Uploaded Contacts Table */}
      {contacts.length > 0 && !previewData && (
        <div className="mt-xl">
          <div className="flex-between mb-lg" style={{ flexWrap: 'wrap', gap: '12px' }}>
            <h3 style={{ fontSize: '18px' }}>Uploaded Contacts ({filteredContacts.length})</h3>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
              <select
                className="form-select"
                value={selectedCampaign}
                onChange={(e) => setSelectedCampaign(e.target.value)}
                style={{ width: '200px', minWidth: '150px' }}
              >
                <option value="all">All Campaigns ({contacts.length})</option>
                {campaigns.map(c => (
                  <option key={c} value={c}>
                    {c} ({contacts.filter(ct => ct.campaign === c).length})
                  </option>
                ))}
              </select>
              {allTags.length > 0 && (
                <select
                  className="form-select"
                  value={selectedTag}
                  onChange={(e) => setSelectedTag(e.target.value)}
                  style={{ width: '160px' }}
                >
                  <option value="all">All Tags</option>
                  {allTags.map(tag => (
                    <option key={tag} value={tag}>{tag}</option>
                  ))}
                </select>
              )}
              <input
                type="text"
                className="form-input"
                placeholder="🔍 Search..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ width: '200px', minWidth: '120px' }}
              />
              <button className="btn btn-primary btn-sm" onClick={openAddModal}>
                ➕ Add Contact
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}>
                📂 Upload More
              </button>
              {currentUser?.role === 'admin' && (selectedCampaign !== 'all' ? (
                <button className="btn btn-danger btn-sm" onClick={() => clearCampaign(selectedCampaign)}>
                  🗑️ Clear "{selectedCampaign}"
                </button>
              ) : (
                <button className="btn btn-danger btn-sm" onClick={clearAll}>
                  🗑️ Clear All
                </button>
              ))}
            </div>
          </div>

          {/* Campaign summary cards */}
          {campaigns.length > 1 && selectedCampaign === 'all' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '12px', marginBottom: '16px' }}>
              {campaigns.map(c => {
                const count = contacts.filter(ct => ct.campaign === c).length;
                return (
                  <div
                    key={c}
                    className="card"
                    style={{ cursor: 'pointer', padding: '14px', transition: 'all 0.2s' }}
                    onClick={() => setSelectedCampaign(c)}
                  >
                    <div style={{ fontSize: '14px', fontWeight: 600, marginBottom: '4px' }}>🎯 {c}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{count} contacts</div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="table-container animate-fade-in">
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>First Name</th>
                    <th>Last Name</th>
                    <th>Phone Number</th>
                    <th>Campaign</th>
                    <th>Tags</th>
                    <th>Uploaded By</th>
                    <th style={{ textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredContacts.map((contact, idx) => (
                    <tr key={`${contact.campaign}-${contact.id}`}>
                      <td>{idx + 1}</td>
                      <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{contact.firstName}</td>
                      <td>{contact.lastName}</td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{contact.phone}</td>
                      <td>
                        <span className="status-badge sent">{contact.campaign || 'General'}</span>
                      </td>
                      <td>
                        {contact.tags && contact.tags.length > 0
                          ? contact.tags.map(tag => (
                            <span key={tag} style={{ background: 'var(--accent-blue)', color: 'white', fontSize: '10px', padding: '2px 7px', borderRadius: '999px', marginRight: '3px' }}>
                              {tag}
                            </span>
                          ))
                          : null
                        }
                      </td>
                      <td style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                        {contact.uploadedBy || 'admin'}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '4px 10px', fontSize: '12px' }}
                            onClick={() => openEditModal(contact)}
                            title="Edit contact"
                          >
                            ✏️
                          </button>
                          <button
                            className="btn btn-danger btn-sm"
                            style={{ padding: '4px 10px', fontSize: '12px' }}
                            onClick={() => deleteContact(contact)}
                            title="Delete contact"
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredContacts.length === 0 && (
                    <tr>
                      <td colSpan="8" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                        No contacts match your search
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Empty State */}
      {contacts.length === 0 && !previewData && (
        <div className="empty-state mt-xl">
          <div className="empty-state-icon">📇</div>
          <h3>No contacts uploaded yet</h3>
          <p>Upload an Excel file (.xlsx) with your customer list to get started, or add a contact manually.</p>
          <button className="btn btn-primary" style={{ marginTop: '16px' }} onClick={openAddModal}>
            ➕ Add Contact Manually
          </button>
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalMode && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
          }}
          onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}
        >
          <div
            className="card animate-fade-in"
            style={{ width: '100%', maxWidth: '460px', margin: '16px', padding: '28px' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '18px' }}>
                {modalMode === 'add' ? '➕ Add Contact' : '✏️ Edit Contact'}
              </h3>
              <button
                onClick={closeModal}
                style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: 'var(--text-muted)', lineHeight: 1 }}
              >
                ×
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* First Name */}
              <div>
                <label style={{ fontSize: '13px', fontWeight: 600, marginBottom: '5px', display: 'block' }}>
                  First Name <span style={{ color: 'var(--accent-red)' }}>*</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g., Aravind"
                  value={formData.firstName}
                  onChange={(e) => { setFormData(p => ({ ...p, firstName: e.target.value })); if (e.target.value.trim()) setFormErrors(p => ({ ...p, firstName: undefined })); }}
                  style={formErrors.firstName ? { borderColor: 'var(--accent-red)' } : {}}
                  autoFocus
                />
                {formErrors.firstName && (
                  <div style={{ fontSize: '12px', color: 'var(--accent-red)', marginTop: '4px' }}>⚠️ {formErrors.firstName}</div>
                )}
              </div>

              {/* Last Name */}
              <div>
                <label style={{ fontSize: '13px', fontWeight: 600, marginBottom: '5px', display: 'block' }}>
                  Last Name
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g., Kumar"
                  value={formData.lastName}
                  onChange={(e) => setFormData(p => ({ ...p, lastName: e.target.value }))}
                />
              </div>

              {/* Phone */}
              <div>
                <label style={{ fontSize: '13px', fontWeight: 600, marginBottom: '5px', display: 'block' }}>
                  Phone Number <span style={{ color: 'var(--accent-red)' }}>*</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g., 919876543210"
                  value={formData.phone}
                  onChange={(e) => { setFormData(p => ({ ...p, phone: e.target.value })); if (e.target.value.replace(/[^0-9+]/g, '').length >= 10) setFormErrors(p => ({ ...p, phone: undefined })); }}
                  style={formErrors.phone ? { borderColor: 'var(--accent-red)' } : {}}
                />
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Include country code, e.g. 91 for India
                </div>
                {formErrors.phone && (
                  <div style={{ fontSize: '12px', color: 'var(--accent-red)', marginTop: '4px' }}>⚠️ {formErrors.phone}</div>
                )}
              </div>

              {/* Campaign */}
              <div>
                <label style={{ fontSize: '13px', fontWeight: 600, marginBottom: '5px', display: 'block' }}>
                  Campaign / Group <span style={{ color: 'var(--accent-red)' }}>*</span>
                </label>
                {campaigns.length > 0 ? (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <select
                      className="form-select"
                      value={campaigns.includes(formData.campaign) ? formData.campaign : '__custom__'}
                      onChange={(e) => {
                        if (e.target.value !== '__custom__') { setFormData(p => ({ ...p, campaign: e.target.value })); setFormErrors(p => ({ ...p, campaign: undefined })); }
                        else setFormData(p => ({ ...p, campaign: '' }));
                      }}
                      style={{ flex: 1, ...(formErrors.campaign ? { borderColor: 'var(--accent-red)' } : {}) }}
                    >
                      {campaigns.map(c => <option key={c} value={c}>{c}</option>)}
                      <option value="__custom__">+ New campaign...</option>
                    </select>
                    {!campaigns.includes(formData.campaign) && (
                      <input
                        type="text"
                        className="form-input"
                        placeholder="New campaign name"
                        value={formData.campaign}
                        onChange={(e) => { setFormData(p => ({ ...p, campaign: e.target.value })); if (e.target.value.trim()) setFormErrors(p => ({ ...p, campaign: undefined })); }}
                        style={{ flex: 1, ...(formErrors.campaign ? { borderColor: 'var(--accent-red)' } : {}) }}
                        autoFocus
                      />
                    )}
                  </div>
                ) : (
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g., Diwali Sale 2026"
                    value={formData.campaign}
                    onChange={(e) => { setFormData(p => ({ ...p, campaign: e.target.value })); if (e.target.value.trim()) setFormErrors(p => ({ ...p, campaign: undefined })); }}
                    style={formErrors.campaign ? { borderColor: 'var(--accent-red)' } : {}}
                  />
                )}
                {formErrors.campaign && (
                  <div style={{ fontSize: '12px', color: 'var(--accent-red)', marginTop: '4px' }}>⚠️ {formErrors.campaign}</div>
                )}
              </div>

              {/* Tags */}
              <div>
                <label style={{ fontSize: '13px', fontWeight: 600, marginBottom: '5px', display: 'block' }}>
                  Tags
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. VIP, Wholesale, Repeat"
                  value={formData.tags}
                  onChange={(e) => setFormData(p => ({ ...p, tags: e.target.value }))}
                />
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Separate multiple tags with commas
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '24px' }}>
              <button className="btn btn-secondary" onClick={closeModal}>Cancel</button>
              <button className="btn btn-primary" onClick={saveContact}>
                {modalMode === 'add' ? '➕ Add Contact' : '✓ Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className={`toast ${toast.type}`}>
          {toast.type === 'success' ? '✅' : toast.type === 'error' ? '❌' : 'ℹ️'} {toast.message}
        </div>
      )}
    </div>
  );
}
