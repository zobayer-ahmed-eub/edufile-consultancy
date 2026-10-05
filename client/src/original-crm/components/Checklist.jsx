import React, { useState, useEffect } from 'react';
import { doc, getDoc, setDoc, addDoc, serverTimestamp, collection, query, where, getDocs } from 'firebase/firestore';
import { db, auth } from '../firebase'; 

import { CheckCircle, ShieldCheck, User, Search, Handshake, Folder, Plus, MessageCircle, Download, X, Save, Clock } from 'lucide-react';

const openWhatsAppChat = (message) => {
  if (window.openEdufileWhatsApp) return window.openEdufileWhatsApp(message);
  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
};

export default function Checklist() {
  const [notification, setNotification] = useState({ msg: '', type: '' });
  const [activeClientId, setActiveClientId] = useState(''); 
  const [displayId, setDisplayId] = useState('');

  const [clientName, setClientName] = useState('');
  const [intakeMonth, setIntakeMonth] = useState('');
  const [checklistData, setChecklistData] = useState([]);
  const [isFileLoaded, setIsFileLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isPartnership, setIsPartnership] = useState(false);

  // ⚠️ PASTE YOUR NEW APP SCRIPT URL HERE!
  const CHECKLIST_API_URL = 'https://script.google.com/macros/s/AKfycbwbyDxwQlPUA4dAUQrP3G1lY6SbYk7_W_Ojp4kbc29zLeFV_LWI4nB5oUsXWmyhkx8t/exec';
  const ROOT_FOLDER_ID = '1oCLhBHftk1d2adsxfUXi7UOpS68n80uo';

  const DOC_FOLDER_MAPPING = {
    "Applicant's passport": ["CA", "Financial Affidavit"],
    "Applicant's passport size photo": ["Financial Affidavit"],
    "Bank statement and solvency": ["CA", "Source Of Fund"], 
    "COE": ["Financial Affidavit"],
    "Deed/Khatian (Khatian preferred)": ["CA", "Deed Summary"], 
    "Previous Tax certificate or return if any": ["TAX"],
    "Sponsor Identity -> NID or Passport": ["CA", "Financial Affidavit"],
    "Sponsor Multiple signature photo": ["Financial Affidavit"],
    "Sponsor passport size photo": ["Financial Affidavit"],
    "Sponsor's mobile number Registered on own NID": ["Supporting Doc"],
    "Successor Certificate": ["Supporting Doc"], 
    "TIN certificate": ["TAX"],
    "Trade licence": ["Business Audit Report"],
    "Financial Affidavit": ["Supporting Doc"], 
    "Partnership Trade License": ["Partnership Deed"],
    "Partnership NID": ["Partnership Deed"]
  };

  const defaultDocuments = [
    { doc: "Applicant's passport", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "Applicant's passport size photo", qty: 2, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "Bank statement and solvency", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "COE", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "Deed/Khatian (Khatian preferred)", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "Previous Tax certificate or return if any", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "Sponsor Identity -> NID or Passport", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "Sponsor Multiple signature photo", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "Sponsor passport size photo", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "Sponsor's mobile number Registered on own NID", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "Successor Certificate", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "TIN certificate", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "Trade licence", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "Financial Affidavit", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "Partnership Trade License", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" },
    { doc: "Partnership NID", qty: 1, status: "Not Received", remarks: "", updatedBy: "", updatedAt: "" }
  ];

  const showNotify = (msg, type = 'success') => {
    setNotification({ msg, type });
    if (type !== 'loading') setTimeout(() => setNotification({ msg: '', type: '' }), 4000);
  };

  const getLogString = (action) => {
    const user = auth.currentUser?.displayName?.split(' ')[0] || 'Team Member';
    const date = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    return `[${date}] ${user} - ${action}`;
  };

  const chkFetchAPI = async (payload) => {
    try {
      const response = await fetch(CHECKLIST_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const responseText = await response.text(); 
      try {
        return JSON.parse(responseText); 
      } catch (parseError) {
        return { status: 'warning', savedFiles: 1, message: 'Google returned an invalid response, but the file may have saved successfully.' };
      }
    } catch (networkError) { return { status: 'error', message: networkError.message }; }
  };

  const fileToBase64 = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result);
      reader.onerror = error => reject(error);
    });
  };

  useEffect(() => {
    const handleGlobalSearchLoad = () => {
      const pendingClient = localStorage.getItem('autoLoadClient');
      if (pendingClient) {
        setClientName(pendingClient);
        loadClientChecklist(pendingClient);
        localStorage.removeItem('autoLoadClient');
      }
    };
    window.addEventListener('client-search-triggered', handleGlobalSearchLoad);
    handleGlobalSearchLoad();
    return () => window.removeEventListener('client-search-triggered', handleGlobalSearchLoad);
  }, []);

  const handleInitEmptyFolders = async (cName, cMonth) => {
    try {
      const payload = { action: 'initFolders', rootFolderId: ROOT_FOLDER_ID, intakeMonth: cMonth, clientName: cName.trim() };
      const res = await chkFetchAPI(payload);
      if (res.status === 'success') showNotify("Main Base Folders automatically generated in Drive.", "success");
    } catch (err) { console.error("Failed to init folders:", err); }
  };

  const loadClientChecklist = async (overrideSearchTerm) => {
    const term = typeof overrideSearchTerm === 'string' ? overrideSearchTerm.trim() : clientName.trim();
    if (!term) return showNotify("Please enter a client name or ID.", "error");
    
    setIsLoading(true); showNotify("Searching & Loading Checklist...", "loading");

    try {
      const clientsRef = collection(db, "clients");
      let foundDoc = null;

      try {
        const directDocSnap = await getDoc(doc(db, "clients", term));
        if (directDocSnap.exists()) foundDoc = directDocSnap;
      } catch(e) { }

      if (!foundDoc) {
        const termLower = term.toLowerCase();
        const qName = query(clientsRef, where("clientNameLowercase", "==", termLower));
        const qPhone = query(clientsRef, where("contactNumber", "==", term));
        const qId = query(clientsRef, where("displayId", "==", term.toUpperCase()));

        const [snapName, snapPhone, snapId] = await Promise.all([getDocs(qName), getDocs(qPhone), getDocs(qId)]);
        if (!snapId.empty) foundDoc = snapId.docs[0];
        else if (!snapPhone.empty) foundDoc = snapPhone.docs[0];
        else if (!snapName.empty) foundDoc = snapName.docs[0];
      }

      let cId = ''; let cName = term; let cDisplayId = '';
      let fetchedMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

      if (foundDoc) {
        cId = foundDoc.id; cName = foundDoc.data().clientName || term; cDisplayId = foundDoc.data().displayId || '';
        fetchedMonth = foundDoc.data().intakeMonth || fetchedMonth;
        setActiveClientId(cId); setDisplayId(cDisplayId); setClientName(cName); setIntakeMonth(fetchedMonth);
      } 
      else {
        showNotify("Creating new client file in database...", "loading");
        const newDisplayId = `EFC-${Date.now().toString().slice(-5)}`;
        const newDocRef = await addDoc(collection(db, "clients"), {
          displayId: newDisplayId, clientName: term, clientNameLowercase: term.toLowerCase(),
          intakeMonth: fetchedMonth, serviceStage: 'Document Collection', 
          createdAt: serverTimestamp(), lastUpdated: serverTimestamp(),
          historyLog: [getLogString(`Client profile generated via Checklist. ID: ${newDisplayId}`)]
        });
        cId = newDocRef.id; cName = term;
        setActiveClientId(cId); setDisplayId(newDisplayId); setClientName(term); setIntakeMonth(fetchedMonth);
        handleInitEmptyFolders(term, fetchedMonth);
      }

      let checkSnap = await getDoc(doc(db, "checklists", cId));

      if (!checkSnap.exists()) {
        const oldCheckSnap = await getDoc(doc(db, "checklists", cName.toLowerCase()));
        if (oldCheckSnap.exists()) checkSnap = oldCheckSnap; 
      }
      
      if (checkSnap.exists() && checkSnap.data().items) {
        let dbItems = checkSnap.data().items.map(item => ({
          ...item, fileCount: item.fileCount || 0, uploadStatus: '', isUploading: false, updatedBy: item.updatedBy || "", updatedAt: item.updatedAt || ""
        }));
        const hasTradeLicense = dbItems.some(i => i.doc && i.doc.toLowerCase().includes("partnership trade"));
        if (!hasTradeLicense) {
           dbItems.push({ doc: "Partnership Trade License", qty: 1, status: "Not Received", remarks: "", fileCount: 0, uploadStatus: '', isUploading: false, updatedBy: '', updatedAt: '' });
           dbItems.push({ doc: "Partnership NID", qty: 1, status: "Not Received", remarks: "", fileCount: 0, uploadStatus: '', isUploading: false, updatedBy: '', updatedAt: '' });
        }
        setChecklistData(dbItems); setIsPartnership(checkSnap.data().isPartnership === true);
        showNotify("Checklist loaded successfully.", "success");
      } else {
        const defaultItems = defaultDocuments.map(item => ({ ...item, fileCount: 0, uploadStatus: '', isUploading: false }));
        setChecklistData(defaultItems); setIsPartnership(false); showNotify("Checklist generated successfully.", "success");
      }
      setIsFileLoaded(true);
    } catch (error) { showNotify("Database Error. Check DevTools.", "error"); } finally { setIsLoading(false); }
  };

  const handleFileUpload = async (e, index) => {
    const files = e.target.files;
    if (!files.length) return;
    const docName = checklistData[index].doc.trim();
    if (!docName) { alert("Please ensure the document has a name before uploading."); e.target.value = ""; return; }

    setChecklistData(prev => { const updated = [...prev]; updated[index].isUploading = true; updated[index].uploadStatus = `Preparing ${files.length} file(s)...`; return updated; });

    let successCount = 0; let warningCount = 0; let failCount = 0;
    let targetFolders = DOC_FOLDER_MAPPING[docName] || ["Supporting Doc"];
    if (targetFolders.length === 0) targetFolders = ["Supporting Doc"];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > 37 * 1024 * 1024) { alert(`File ${file.name} is too large. Max size is ~37MB per individual file to prevent Google timeouts.`); failCount++; continue; }
      setChecklistData(prev => { const temp = [...prev]; temp[index].uploadStatus = `Uploading ${i + 1}/${files.length} to Folders...`; return temp; });

      try {
        const base64Str = await fileToBase64(file);
        const payload = { action: 'upload', rootFolderId: ROOT_FOLDER_ID, intakeMonth: intakeMonth, clientName: clientName.trim(), docName: docName, targetPaths: targetFolders, files: [{ name: file.name, mimeType: file.type, base64: base64Str.split(',')[1] }] };
        const result = await chkFetchAPI(payload);
        
        if (result.status === 'success') successCount += 1;
        else if (result.status === 'warning') { warningCount++; successCount += 1; } 
        else { failCount++; }
      } catch (err) { failCount++; }
    }

    setChecklistData(prev => {
      const updated = [...prev];
      updated[index].fileCount = (updated[index].fileCount || 0) + successCount;
      updated[index].isUploading = false;
      if (failCount === 0) { updated[index].uploadStatus = `✅ Uploaded ${successCount}`; updated[index].status = "Received"; } 
      else { updated[index].uploadStatus = `⚠️ ${successCount} OK, ${failCount} Failed`; if (successCount > 0) updated[index].status = "Received"; }
      if (successCount > 0) { updated[index].updatedBy = auth.currentUser?.displayName?.split(' ')[0] || 'User'; updated[index].updatedAt = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
      return updated;
    });
    e.target.value = ""; 
  };

  const saveChecklist = async () => {
    if (!activeClientId) return showNotify("System Error: No Active Client ID linked.", "error");
    setIsLoading(true); showNotify("Saving checklist to database...", "loading");
    
    const dataToSave = checklistData.map(item => ({
      doc: item.doc.trim(), qty: item.qty || "1", status: item.status, remarks: item.remarks || "", fileCount: item.fileCount || 0, updatedBy: item.updatedBy || "", updatedAt: item.updatedAt || ""  
    })).filter(item => item.doc !== "");

    const receivedCount = dataToSave.filter(i => i.status === "Received").length;

    try {
      await setDoc(doc(db, "checklists", activeClientId), { clientName: clientName.trim(), intakeMonth: intakeMonth, isPartnership: isPartnership, items: dataToSave, lastUpdated: serverTimestamp() }, { merge: true });
      await setDoc(doc(db, "clients", activeClientId), { lastUpdated: serverTimestamp() }, { merge: true });
      showNotify(`Success! Saved ${receivedCount} received documents.`, "success");
    } catch (error) { showNotify(error.message, "error"); } finally { setIsLoading(false); }
  };

  const handleWhatsAppMissing = () => {
    if (!clientName.trim()) return showNotify("Please load a client first.", "error");

    const missingDocs = checklistData.filter(item => {
      const docName = (item.doc || "").trim().toLowerCase();
      const isPartnershipExclusive = docName === "partnership trade license" || docName === "partnership nid";
      if (isPartnershipExclusive && !isPartnership) return false; 
      return item.status === 'Not Received' && item.doc.trim() !== "";
    });

    if (missingDocs.length === 0) return alert("Great news! All required documents have been received.");

    let message = `Hello ${clientName.trim()},\n\nThis is a gentle reminder from EduFile Consultancy. To proceed smoothly with your application, we are currently waiting on the following pending documents:\n\n`;

    missingDocs.forEach((doc, idx) => {
      message += `✅ *${String(idx + 1).padStart(2, '0')}. ${doc.doc}*`;
      if (doc.qty > 1) message += ` (Qty: ${doc.qty})`;
      if (doc.remarks && doc.remarks.trim() !== '') message += `\n   ↳ _Note: ${doc.remarks.trim()}_`;
      message += `\n\n`;
    });

    message += `Please provide these at your earliest convenience so we can move forward.\n\nThank you!\n*EduFile Consultancy*`;
    openWhatsAppChat(message); 
  };

  const handleExportPDF = async () => {
    if (!clientName.trim()) return showNotify("Load a client file first.", "error");
    const btn = document.getElementById('exportPdfBtn');
    if (btn) btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 8px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg> Generating PDF...';
    try {
      const filename = `Checklist_${clientName.trim()}.pdf`;
      const res = await window.electronAPI.saveInvoicePDF(filename);
      if (res.status === 'success') showNotify("PDF generated successfully.", "success");
      else alert("PDF generation failed: " + res.message);
    } catch (err) { alert("Export error occurred. Check DevTools."); } finally { 
      if (btn) btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 8px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg> Export & Print PDF'; 
    }
  };

  const updateItem = (index, field, value) => {
    const updated = [...checklistData];
    updated[index][field] = value;
    updated[index].updatedBy = auth.currentUser?.displayName?.split(' ')[0] || 'User';
    updated[index].updatedAt = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    setChecklistData(updated);
  };

  const addCustomRow = () => {
    setChecklistData([...checklistData, { doc: "Custom Document", qty: 1, status: "Not Received", remarks: "", fileCount: 0, uploadStatus: '', isUploading: false, updatedBy: '', updatedAt: '' }]);
  };

  return (
    <div className="animation-fade-in checklist-page">
      <style>
        {`
          .horizontal-scroll-container { overflow-x: auto; width: 100%; -webkit-overflow-scrolling: touch; padding-bottom: 10px; }
          .horizontal-scroll-container::-webkit-scrollbar { height: 12px; }
          .horizontal-scroll-container::-webkit-scrollbar-track { background: rgba(0, 0, 0, 0.1); border-radius: 8px; }
          .horizontal-scroll-container::-webkit-scrollbar-thumb { background: var(--brand-teal); border-radius: 8px; border: 2px solid var(--bg-panel); }
          .horizontal-scroll-container::-webkit-scrollbar-thumb:hover { background: #14b8a6; }
          @media screen and (max-width: 900px) {
            .chk-header { flex-direction: column; align-items: flex-start !important; gap: 15px; }
            .chk-search-bar { flex-direction: column; align-items: stretch; }
            .chk-search-bar input { min-width: 100% !important; }
            .chk-search-bar button { width: 100% !important; }
            .chk-action-btns { flex-direction: column; align-items: stretch !important; gap: 10px !important; }
            .chk-action-btns button { width: 100% !important; margin-left: 0 !important; }
          }
          @media screen { #checklist-print-section { display: none !important; } }
          @page { size: A4; margin: 15mm !important; }
          @media print {
            .no-print, .no-print * { display: none !important; height: 0 !important; overflow: hidden !important; opacity: 0 !important; }
            html, body, #root, .app-container, .main-layout, .main-content { background-color: white !important; color: black !important; margin: 0 !important; padding: 0 !important; height: auto !important; overflow: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            #checklist-print-section { display: block !important; width: 100%; font-family: 'Inter', sans-serif !important; color: black !important; padding: 10px; }
            .chk-print-table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            .chk-print-table th, .chk-print-table td { border: 1px solid #cbd5e1 !important; padding: 10px 12px; text-align: left; font-size: 13px; color: #0f172a !important; word-break: break-word; }
            .chk-print-table th { background-color: #f1f5f9 !important; font-weight: bold; color: #1e293b !important; text-transform: uppercase; font-size: 12px; letter-spacing: 0.5px; }
            .status-rcv { color: #10b981 !important; font-weight: bold; }
            .status-not { color: #ef4444 !important; font-weight: bold; }
            .status-notreq { color: #64748b !important; font-weight: bold; } 
          }
        `}
      </style>

      <div className="no-print">
        {notification.msg && ( <div className={`app-notify notify-${notification.type === 'loading' ? 'loading' : notification.type === 'success' ? 'success' : 'error'}`} style={{ display: 'block' }}>{notification.msg}</div> )}

        <div className="chk-header" style={{ marginBottom: '30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, color: 'var(--brand-teal)', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <CheckCircle size={28}/> Document Tracker
              {displayId && <span style={{ background: 'rgba(255,255,255,0.1)', padding: '4px 10px', borderRadius: '6px', fontSize: '14px', color: '#a9c2d9', fontWeight: 'normal' }}>{displayId}</span>}
            </h1>
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>Client Document Verification Checklist</p>
          </div>
          {isFileLoaded && (
            <button className="btn btn-danger" style={{ display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => { setIsFileLoaded(false); setActiveClientId(''); setDisplayId(''); setClientName(''); setChecklistData([]); setIsPartnership(false); }}>
              <X size={16}/> Reset View
            </button>
          )}
        </div>

        <div className="chk-search-bar" style={{ display: 'flex', gap: '10px', marginBottom: '2rem', background: 'var(--bg-panel)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-color)', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '200px', position: 'relative' }}>
             <Search size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }}/>
             <input type="text" className="crm-input" placeholder="Search by Name, Phone or ID (EFC-...)" style={{ width: '100%', paddingLeft: '40px' }} value={clientName} onChange={(e) => setClientName(e.target.value)} disabled={isFileLoaded} onKeyDown={(e) => { if (e.key === 'Enter') loadClientChecklist(); }} />
          </div>
          <button className="btn" style={{ display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => loadClientChecklist()} disabled={isLoading || isFileLoaded}><Folder size={18}/> Load / Create File</button>
        </div>

        {isFileLoaded && (
          <div style={{ background: 'var(--bg-panel)', padding: '25px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <h3 style={{ marginTop: 0, color: 'var(--brand-teal)', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <User size={20}/> Editing File: <strong style={{ color: 'var(--text-main)' }}>{clientName}</strong>
              <span style={{ fontSize: '14px', color: 'var(--text-muted)', marginLeft: '10px' }}>({intakeMonth})</span>
            </h3>
            
            <div className="checklist-partnership-row" style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '15px', marginBottom: '20px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: 'var(--text-main)', fontSize: '14px', fontWeight: 'bold' }}>
                <input type="checkbox" checked={isPartnership} onChange={(e) => setIsPartnership(e.target.checked)} style={{ width: '18px', height: '18px', cursor: 'pointer' }} />
                <Handshake size={18} color="var(--brand-teal)"/> Client has a Partnership Business
              </label>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>(Unlocks Partnership Trade License & NID)</span>
            </div>
            
            <div className="horizontal-scroll-container">
              <table className="checklist-table" style={{ minWidth: '1100px' }}>
                <thead>
                  <tr>
                    <th style={{ width: '5%', minWidth: '50px', textAlign: 'center' }}>No.</th>
                    <th style={{ width: '15%', minWidth: '180px' }}>Document Name</th>
                    <th style={{ width: '8%', minWidth: '60px', textAlign: 'center' }}>Qty</th>
                    <th style={{ width: '12%', minWidth: '130px' }}>Status</th>
                    <th style={{ width: '20%', minWidth: '160px' }}>Remarks</th>
                    <th style={{ width: '20%', minWidth: '160px' }}>Upload Files</th>
                    <th style={{ width: '15%', minWidth: '120px' }}>Last Activity</th>
                  </tr>
                </thead>
                <tbody>
                  {checklistData.map((item, originalIndex) => ({ item, originalIndex })).filter(({ item }) => {
                      const docName = (item.doc || "").trim().toLowerCase();
                      const isPartnershipExclusive = docName === "partnership trade license" || docName === "partnership nid";
                      if (!isPartnership && isPartnershipExclusive) return false;
                      return true;
                    }).map(({ item, originalIndex }, displayIndex) => {
                      const index = originalIndex; 
                      const badgeClass = item.fileCount > 0 ? "file-badge has-files" : "file-badge";
                      
                      return (
                        <tr key={index} style={{ opacity: item.status === 'Not Required' ? 0.6 : 1, transition: '0.3s' }}>
                          <td style={{ textAlign: 'center', verticalAlign: 'top', paddingTop: '15px', fontWeight: 'bold', color: 'var(--brand-teal)' }}>{String(displayIndex + 1).padStart(2, '0')}</td>
                          <td style={{ verticalAlign: 'top' }}><input type="text" className="crm-input" value={item.doc} onChange={(e) => updateItem(index, 'doc', e.target.value)} placeholder="Doc Name..." disabled={item.status === 'Not Required'} /></td>
                          <td style={{ textAlign: 'center', verticalAlign: 'top' }}><input type="number" className="crm-input" style={{ textAlign: 'center' }} value={item.qty} min="0" onChange={(e) => updateItem(index, 'qty', e.target.value)} disabled={item.status === 'Not Required'} /></td>
                          <td style={{ verticalAlign: 'top' }}>
                            <select className="crm-input" value={item.status} onChange={(e) => updateItem(index, 'status', e.target.value)} style={{ color: item.status === 'Received' ? 'var(--brand-teal)' : item.status === 'Not Required' ? '#94a3b8' : '#ef4444', borderColor: item.status === 'Received' ? 'var(--brand-teal)' : item.status === 'Not Required' ? '#475569' : '#ef4444', fontWeight: 'bold' }}>
                              <option value="Not Received">Not Received</option>
                              <option value="Received">Received</option>
                              <option value="Not Required">Not Required</option>
                            </select>
                          </td>
                          <td style={{ verticalAlign: 'top' }}><textarea className="crm-input" placeholder="Notes..." value={item.remarks} onChange={(e) => updateItem(index, 'remarks', e.target.value)} style={{ resize: 'vertical', minHeight: '40px', lineHeight: '1.4' }} rows="2" disabled={item.status === 'Not Required'} /></td>
                          <td style={{ verticalAlign: 'top' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                              <span className={badgeClass} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Folder size={14}/> {item.fileCount} File(s)</span>
                              <input type="file" multiple onChange={(e) => handleFileUpload(e, index)} style={{ fontSize: '12px' }} disabled={item.isUploading || item.status === 'Not Required'} />
                              <div style={{ fontSize: '12px', fontWeight: 'bold', color: item.uploadStatus.includes('Failed') ? '#ef4444' : (item.uploadStatus.includes('⚠️') ? '#f59e0b' : 'var(--brand-teal)') }}>{item.uploadStatus}</div>
                            </div>
                          </td>
                          <td style={{ verticalAlign: 'top', paddingTop: '12px', fontSize: '11px', color: 'var(--text-muted)' }}>
                            {item.updatedBy ? (
                              <div style={{ background: 'rgba(255,255,255,0.05)', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.05)' }}>
                                <div style={{ color: 'var(--text-main)', fontWeight: 'bold', marginBottom: '3px', display: 'flex', alignItems: 'center', gap: '4px' }}><User size={12}/> {item.updatedBy}</div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Clock size={12}/> {item.updatedAt}</div>
                              </div>
                            ) : (<span style={{ fontStyle: 'italic', opacity: 0.5, display: 'block', padding: '8px' }}>No updates yet...</span>)}
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>

            <div className="chk-action-btns" style={{ display: 'flex', gap: '15px', marginTop: '30px', flexWrap: 'wrap' }}>
              <button className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '6px' }} onClick={addCustomRow}><Plus size={18}/> Add Additional Document</button>
              <button className="btn" style={{ background: '#25D366', color: 'white', borderColor: '#25D366', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={handleWhatsAppMissing}><MessageCircle size={18}/> Select Group & Notify</button>
              <button className="btn" style={{ display: 'flex', alignItems: 'center', gap: '6px' }} onClick={saveChecklist} disabled={isLoading}><Save size={18}/> Save / Update Checklist</button>
              <button id="exportPdfBtn" className="btn btn-secondary" style={{ background: '#3b82f6', color: 'white', borderColor: '#3b82f6', marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={handleExportPDF}>
                <Download size={18}/> Export & Print PDF
              </button>
            </div>
          </div>
        )}
      </div>

      {isFileLoaded && (
        <div id="checklist-print-section">
          <div style={{ textAlign: 'center', marginBottom: '30px' }}>
            <img src="https://i.postimg.cc/Wb8PDWWz/Stylized-Open-Book-Logo-for-Edu-File-(1).png" alt="EduFile Consultancy" style={{ width: '220px', marginBottom: '10px' }} />
            <h2 style={{ margin: 0, color: '#15304b', textTransform: 'uppercase', letterSpacing: '1px', fontSize: '20px' }}>Client Document Checklist</h2>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px', fontSize: '14px', borderBottom: '2px solid #15304b', paddingBottom: '10px', color: '#0f172a' }}>
            <div><strong style={{ color: '#15304b' }}>Client Name:</strong> {clientName}</div>
            <div><strong style={{ color: '#15304b' }}>Intake Month:</strong> {intakeMonth || 'N/A'}</div>
            <div><strong style={{ color: '#15304b' }}>Date Printed:</strong> {new Date().toLocaleDateString()}</div>
          </div>
          <table className="chk-print-table">
            <thead>
              <tr>
                <th style={{ width: '8%', textAlign: 'center', whiteSpace: 'nowrap' }}>No.</th>
                <th style={{ width: '37%' }}>Document Name</th>
                <th style={{ width: '10%', textAlign: 'center' }}>Qty</th>
                <th style={{ width: '15%' }}>Status</th>
                <th style={{ width: '30%' }}>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {checklistData.filter(item => {
                  const docName = (item.doc || "").trim().toLowerCase();
                  const isPartnershipExclusive = docName === "partnership trade license" || docName === "partnership nid";
                  return isPartnership ? true : !isPartnershipExclusive;
                }).map((item, displayIndex) => {
                  const statusClass = item.status === 'Received' ? 'status-rcv' : item.status === 'Not Required' ? 'status-notreq' : 'status-not';
                  return (
                    <tr key={displayIndex}>
                      <td style={{ textAlign: 'center', verticalAlign: 'top', whiteSpace: 'nowrap' }}>{String(displayIndex + 1).padStart(2, '0')}</td>
                      <td style={{ fontWeight: '500', verticalAlign: 'top', opacity: item.status === 'Not Required' ? 0.5 : 1 }}>{item.doc}</td>
                      <td style={{ textAlign: 'center', verticalAlign: 'top', opacity: item.status === 'Not Required' ? 0.5 : 1 }}>{item.qty}</td>
                      <td className={statusClass} style={{ verticalAlign: 'top' }}>{item.status}</td>
                      <td style={{ color: '#475569', fontStyle: item.remarks ? 'normal' : 'italic', whiteSpace: 'pre-wrap', verticalAlign: 'top', opacity: item.status === 'Not Required' ? 0.5 : 1 }}>{item.remarks || 'None'}</td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
          <div style={{ marginTop: '50px', fontSize: '12px', color: '#64748b', textAlign: 'center', borderTop: '1px solid #cbd5e1', paddingTop: '15px' }}><strong style={{ color: '#15304b' }}>EduFile Consultancy</strong> • Professional Educational Documentation<br/>+8801738-851260 • edufile.consultancy@gmail.com</div>
        </div>
      )}
    </div>
  );
}