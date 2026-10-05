import React, { useState, useEffect, useMemo } from 'react';
import { collection, doc, setDoc, addDoc, deleteDoc, onSnapshot, arrayUnion, getDoc, serverTimestamp, runTransaction } from 'firebase/firestore';
import { db, auth } from '../firebase';

// 💡 IMPORTING LUCIDE ICONS
import { FolderOpen, ShieldCheck, User, Plus, Users, Timer, FileSpreadsheet, CreditCard, Bell, AlertTriangle, Clock, Activity, CalendarDays, BarChart3, Search, MessageCircle, Edit, Trash2, Check, Undo2, LayoutDashboard, X, Archive, RefreshCcw, Download, Send } from 'lucide-react';

const openWhatsAppChat = (message) => {
  if (window.openEdufileWhatsApp) return window.openEdufileWhatsApp(message);
  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
};

const STAGES = [
  'Lead / Initial Inquiry', 'Document Collection', 'Docs Processing', 
  'Draft Received', 'Final Docs Received', 'Quality Check',
  'Fixing Errors', 'Awaiting Payment', 'Complete', 'Cancelled'
];
const HANDLERS = ["Unassigned", "Zobayer", "Hridoy", "Other"];

export default function DocsTracker() {
  const [activeSubTab, setActiveSubTab] = useState('table');
  const [clients, setClients] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // 💡 NEW: Notification State added to prevent alert() freezes
  const [notification, setNotification] = useState({ msg: '', type: '' });
  const showNotify = (msg, type = 'success') => {
    setNotification({ msg, type });
    if (type !== 'loading') setTimeout(() => setNotification({ msg: '', type: '' }), 4000);
  };

  const [draggedClientId, setDraggedClientId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [handlerFilter, setHandlerFilter] = useState('All Handlers');
  const [statusFilter, setStatusFilter] = useState('All Statuses');

  const currentMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const [monthFilter, setMonthFilter] = useState(currentMonth);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [formData, setFormData] = useState({ clientName: '', deliveryDeadline: '', caseHandler: 'Unassigned', serviceStage: 'Lead / Initial Inquiry', notes: '' });

  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentClient, setPaymentClient] = useState(null);
  const [paymentData, setPaymentData] = useState({ finalPrice: 0, originalAdvance: 0, advancePaid: 0, duePayment: 0, netDue: 0, paymentMethod: 'Cash', paymentReference: '', adjustmentReason: '' });
  const [isPaymentSaving, setIsPaymentSaving] = useState(false);

  const [waModal, setWaModal] = useState({ isOpen: false, client: null, message: '', template: 'status' });
  const [confirmDialog, setConfirmDialog] = useState({ isOpen: false, type: '', client: null, message: '' });
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAlertsDismissed, setIsAlertsDismissed] = useState(false);

  const getLogString = (action) => {
    const user = auth.currentUser?.displayName?.split(' ')[0] || 'Team Member';
    const date = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    return `[${date}] ${user} - ${action}`;
  };

  useEffect(() => {
    const unsubscribeAuth = auth.onAuthStateChanged(async (user) => {
      if (user) {
        try {
          const userDoc = await getDoc(doc(db, "employees", user.uid));
          if (userDoc.exists() && userDoc.data().role === 'admin') setIsAdmin(true);
          else setIsAdmin(false);
        } catch (err) { setIsAdmin(false); }
      }
    });

    const dismissedDate = localStorage.getItem('smartAlertsDismissedOn');
    if (dismissedDate === new Date().toDateString()) setIsAlertsDismissed(true);

    return () => unsubscribeAuth();
  }, []);

  useEffect(() => {
    setIsLoading(true);
    const unsubscribe = onSnapshot(collection(db, "clients"), (querySnapshot) => {
      const fetchedClients = [];
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const clientMonth = data.intakeMonth ? data.intakeMonth.substring(0, 7) : null;
        if (clientMonth === monthFilter || (!clientMonth && monthFilter === currentMonth)) {
          fetchedClients.push({ id: docSnap.id, ...data });
        }
      });
      setClients(fetchedClients);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [monthFilter, currentMonth]);

  useEffect(() => {
    if (!paymentClient || isPaymentSaving) return;
    const liveClient = clients.find((client) => client.id === paymentClient.id);
    if (!liveClient) return;

    setPaymentClient(liveClient);
    const total = Number(liveClient.negotiatedPrice || liveClient.finalPrice || 0);
    const advanced = Number(liveClient.advancePaid || 0);
    const due = Number(liveClient.netDue !== undefined ? liveClient.netDue : (total - advanced));

    setPaymentData(prev => ({
      ...prev, finalPrice: total, originalAdvance: advanced, advancePaid: advanced, netDue: due - Number(prev.duePayment || 0)
    }));
  }, [clients, paymentClient?.id, isPaymentSaving]);

  const handleDismissAlerts = () => {
    localStorage.setItem('smartAlertsDismissedOn', new Date().toDateString());
    setIsAlertsDismissed(true);
  };

  const filteredClients = useMemo(() => {
    return clients.filter(client => {
      if (client.isArchived) return false; 
      const safeName = client.clientName || '';
      const safeId = client.displayId || '';
      const safeHandler = client.caseHandler || 'Unassigned';
      const safeStatus = client.serviceStage || 'Lead / Initial Inquiry';
      const q = searchQuery.toLowerCase();
      const matchesSearch = safeName.toLowerCase().includes(q) || safeId.toLowerCase().includes(q);
      const matchesHandler = handlerFilter === 'All Handlers' || safeHandler === handlerFilter;
      const matchesStatus = statusFilter === 'All Statuses' || safeStatus === statusFilter;
      return matchesSearch && matchesHandler && matchesStatus;
    });
  }, [clients, searchQuery, handlerFilter, statusFilter]);

  const archivedClients = useMemo(() => {
    return clients.filter(client => client.isArchived === true);
  }, [clients]);

  const { calendarClients, totalCases, collectionBottleneck, readyForSubmission, fullyPaidCount, stageCounts, maxStageCount, totalCollected, totalPending } = useMemo(() => {
    const calClients = [...filteredClients].filter(c => c.deliveryDeadline).sort((a, b) => new Date(a.deliveryDeadline) - new Date(b.deliveryDeadline));
    const tCases = filteredClients.length;
    const colBottle = filteredClients.filter(c => (c.serviceStage || 'Lead / Initial Inquiry') === 'Document Collection').length;
    const rdySub = filteredClients.filter(c => (c.serviceStage || 'Lead / Initial Inquiry') === 'Docs Processing').length;
    const fPaid = filteredClients.filter(c => (c.netDue !== undefined && Number(c.netDue) === 0 && Number(c.advancePaid || 0) > 0) || c.trackerFullyPaid === true).length;
    const sCounts = STAGES.reduce((acc, stage) => { acc[stage] = filteredClients.filter(c => (c.serviceStage || 'Lead / Initial Inquiry') === stage).length; return acc; }, {});
    const mStageCount = Math.max(...Object.values(sCounts), 1);
    let tCollected = 0; let tPending = 0;
    filteredClients.forEach(c => { tCollected += Number(c.advancePaid || 0); tPending += c.trackerFullyPaid ? 0 : Number(c.netDue || 0); });
    return { calendarClients: calClients, totalCases: tCases, collectionBottleneck: colBottle, readyForSubmission: rdySub, fullyPaidCount: fPaid, stageCounts: sCounts, maxStageCount: mStageCount, totalCollected: tCollected, totalPending: tPending };
  }, [filteredClients]);

  const { smartAlerts, hasAlerts } = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const inThreeDays = new Date(today); inThreeDays.setDate(today.getDate() + 3);
    const alerts = { overdue: [], upcoming: [], payments: [], unassigned: [], noDeadline: [], stagnant: [] };

    filteredClients.forEach(c => {
      const isCompleteOrCancelled = c.serviceStage === 'Complete' || c.serviceStage === 'Cancelled';
      if (!isCompleteOrCancelled) {
        if (!c.deliveryDeadline) alerts.noDeadline.push(c);
        else {
          const deadline = new Date(c.deliveryDeadline); deadline.setHours(0, 0, 0, 0);
          if (deadline < today) alerts.overdue.push(c); 
          else if (deadline >= today && deadline <= inThreeDays) alerts.upcoming.push(c);
        }
        if (!c.caseHandler || c.caseHandler === 'Unassigned') alerts.unassigned.push(c);
        if (c.serviceStage === 'Document Collection') {
          let lastUpdatedDate = null;
          if (c.lastUpdated?.toDate) lastUpdatedDate = c.lastUpdated.toDate(); 
          else if (c.lastUpdated) lastUpdatedDate = new Date(c.lastUpdated); 
          else if (c.intakeMonth) lastUpdatedDate = new Date(c.intakeMonth);
          if (lastUpdatedDate) { const diffDays = Math.floor((today.getTime() - lastUpdatedDate.getTime()) / (1000 * 60 * 60 * 24)); if (diffDays >= 14) alerts.stagnant.push({ ...c, diffDays }); }
        }
      }
      const isFullyPaid = (c.netDue !== undefined && Number(c.netDue) === 0 && Number(c.advancePaid || 0) > 0) || c.trackerFullyPaid === true;
      const isAdvancedStage = ["Docs Processing", "Draft Received", "Final Docs Received", "Quality Check", "Fixing Errors", "Complete"].includes(c.serviceStage);
      if (!isFullyPaid && isAdvancedStage && Number(c.netDue) > 0) alerts.payments.push(c);
    });
    return { smartAlerts: alerts, hasAlerts: Object.values(alerts).some(arr => arr.length > 0) };
  }, [filteredClients]);

  const handleExportCSV = () => {
    if (filteredClients.length === 0) return showNotify("No active records found to export for this month.", "error");
    const headers = ['No', 'Client Name', 'Client ID', 'Intake Month', 'Phone Number', 'Delivery Deadline', 'Case Handler', 'Progress Status', 'Total Bill', 'Advance Paid', 'Net Due', 'Payment Status', 'Notes'];
    const csvRows = filteredClients.map((row, index) => {
      const isAdvPaid = Number(row.advancePaid || 0) > 0 || row.trackerAdvPaid === true;
      const isFullyPaid = (row.netDue !== undefined && Number(row.netDue) === 0 && Number(row.advancePaid || 0) > 0) || row.trackerFullyPaid === true;
      let payStatusLabel = "Pending";
      if (isFullyPaid) payStatusLabel = "Cleared"; else if (isAdvPaid) payStatusLabel = "Partial";
      const escapeStr = (str) => `"${String(str || '').replace(/"/g, '""')}"`;

      return [
        index + 1, escapeStr(row.clientName), escapeStr(row.displayId), escapeStr(row.intakeMonth),
        escapeStr(`="${row.contactNumber || ''}"`), escapeStr(row.deliveryDeadline ? row.deliveryDeadline.split('T')[0] : 'Not Set'),
        escapeStr(row.caseHandler || 'Unassigned'), escapeStr(row.serviceStage),
        row.finalPrice || 0, row.advancePaid || 0, row.trackerFullyPaid ? 0 : (row.netDue !== undefined ? row.netDue : 0),
        escapeStr(payStatusLabel), escapeStr(row.notes)
      ].join(',');
    });

    const csvString = [headers.join(','), ...csvRows].join('\n');
    const blob = new Blob(["\uFEFF" + csvString], { type: 'text/csv;charset=utf-8;' }); 
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.setAttribute('href', url); link.setAttribute('download', `EduFile_Pipeline_Report_${monthFilter}.csv`);
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
  };

  const triggerConfirm = (type, client, message) => {
    if (!isAdmin) return showNotify("You do not have permission for this action.", "error");
    setConfirmDialog({ isOpen: true, type, client, message });
  };

  const handleConfirmAction = async () => {
    const { type, client } = confirmDialog;
    setConfirmDialog({ isOpen: false, type: '', client: null, message: '' });

    try {
      if (type === 'archive') {
        await setDoc(doc(db, "clients", client.id), { isArchived: true, archivedAt: serverTimestamp(), historyLog: arrayUnion(getLogString(`File moved to Archive.`)) }, { merge: true }); 
        setIsModalOpen(false); 
      } 
      else if (type === 'restore') { await setDoc(doc(db, "clients", client.id), { isArchived: false, historyLog: arrayUnion(getLogString(`File restored from Archive.`)) }, { merge: true }); } 
      else if (type === 'delete') { await deleteDoc(doc(db, "clients", client.id)); }
    } catch (error) { showNotify(`Failed to ${type} client.`, "error"); }
  };

  const openModal = (client = null) => {
    if (client) {
      setEditingClient(client);
      setFormData({ clientName: client.clientName || '', deliveryDeadline: client.deliveryDeadline ? client.deliveryDeadline.split('T')[0] : '', caseHandler: client.caseHandler || 'Unassigned', serviceStage: client.serviceStage || 'Lead / Initial Inquiry', notes: client.notes || '' });
    } else {
      setEditingClient(null);
      setFormData({ clientName: '', deliveryDeadline: '', caseHandler: 'Unassigned', serviceStage: 'Lead / Initial Inquiry', notes: '' });
    }
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!formData.clientName.trim()) return showNotify("Applicant Name is required.", "error");
    try {
      const cleanName = formData.clientName.trim();
      if (editingClient) {
        const payload = { clientName: cleanName, clientNameLowercase: cleanName.toLowerCase(), deliveryDeadline: formData.deliveryDeadline, caseHandler: formData.caseHandler, serviceStage: formData.serviceStage, notes: formData.notes, lastUpdated: serverTimestamp(), historyLog: arrayUnion(getLogString(`Tracker updated details. Stage: ${formData.serviceStage}`)) };
        await setDoc(doc(db, "clients", editingClient.id), payload, { merge: true });
      } else {
        const newDisplayId = `EFC-${Date.now().toString().slice(-5)}`;
        const payload = { displayId: newDisplayId, clientName: cleanName, clientNameLowercase: cleanName.toLowerCase(), intakeMonth: monthFilter, applicants: 1, contactNumber: '', deliveryDeadline: formData.deliveryDeadline, caseHandler: formData.caseHandler, serviceStage: formData.serviceStage, notes: formData.notes, createdAt: serverTimestamp(), lastUpdated: serverTimestamp(), isArchived: false, historyLog: [getLogString(`Added new applicant via Docs Tracker. ID: ${newDisplayId}`)] };
        await addDoc(collection(db, "clients"), payload);
      }
      setIsModalOpen(false); setStatusFilter('All Statuses'); setHandlerFilter('All Handlers'); setSearchQuery('');
    } catch (error) { showNotify("Failed to save changes. Check the Developer Console.", "error"); }
  };

  const generateWaMessage = (client, template) => {
    if (!client) return '';
    let msg = '';
    if (template === 'status') {
      msg = `Hi ${client.clientName},\n\nThis is an update regarding your file at EduFile Consultancy. Your current status is: *${client.serviceStage || 'Lead / Initial Inquiry'}*.\n\nThank you,\nEduFile Consultancy`;
    } else if (template === 'payment') {
      const dueAmount = client.trackerFullyPaid ? 0 : (client.netDue !== undefined ? client.netDue : 0);
      msg = `Hi ${client.clientName},\n\nThis is a gentle reminder from EduFile Consultancy regarding a pending payment.\n\n💳 Pending Balance: ${dueAmount} ৳.\n\nPlease clear the dues at your earliest convenience to avoid any delays in processing.\n\nThank you!`;
    } else if (template === 'docs') {
      msg = `Hi ${client.clientName},\n\nThis is EduFile Consultancy. We are currently missing some important documents to proceed with your file.\n\n⚠️ Pending Documents:\n${client.missingDocs || '- Please contact us for details.'}\n\nPlease submit these as soon as possible.\n\nThank you!`;
    } else {
      msg = `Hi ${client.clientName},\n\n`;
    }
    return msg;
  };

  const openWaModal = (client) => {
    setWaModal({ isOpen: true, client: client, template: 'status', message: generateWaMessage(client, 'status') });
  };

  const sendWhatsAppReal = async () => {
    if (window.openEdufileWhatsApp) window.openEdufileWhatsApp(waModal.message);
    else window.open(`https://wa.me/?text=${encodeURIComponent(waModal.message)}`, '_blank', 'noopener,noreferrer');
    
    if (waModal.client && waModal.client.id) {
      try {
        await setDoc(doc(db, "clients", waModal.client.id), {
          historyLog: arrayUnion(getLogString(`Sent WhatsApp Message (${waModal.template} template).`))
        }, { merge: true });
      } catch(e) { console.error("Log failed", e); }
    }
    setWaModal({ isOpen: false, client: null, message: '', template: 'status' });
  };

  const openPaymentModal = (client) => {
    setPaymentClient(client);
    const total = Number(client.negotiatedPrice || client.finalPrice || 0); const advanced = Number(client.advancePaid || 0); const due = Number(client.netDue !== undefined ? client.netDue : (total - advanced));
    setPaymentData({ finalPrice: total, originalAdvance: advanced, advancePaid: advanced, duePayment: 0, netDue: due, paymentMethod: 'Cash', paymentReference: '', adjustmentReason: '' });
    setIsPaymentModalOpen(true);
  };

  const handlePaymentInputChange = (field, value) => {
    setPaymentData(prev => {
      const updated = { ...prev, [field]: value };
      const finalP = Number(updated.finalPrice) || 0; const adv = Number(updated.advancePaid) || 0; const newPay = Number(updated.duePayment) || 0;
      updated.netDue = finalP - adv - newPay; return updated;
    });
  };

  const handlePaymentSave = async () => {
    if (!paymentClient) return;
    const newPaymentAmount = Number(paymentData.duePayment) || 0; const baseAdvance = Number(paymentData.advancePaid) || 0;
    const isAdjusting = baseAdvance !== paymentData.originalAdvance || newPaymentAmount < 0;
    
    // 💡 FIXED: Replaced alert with custom showNotify
    if (isAdjusting && !paymentData.adjustmentReason.trim()) return showNotify("A Reason for Adjustment/Refund is required.", "error");

    setIsPaymentSaving(true);
    try {
      await runTransaction(db, async (transaction) => {
        const clientRef = doc(db, "clients", paymentClient.id); const clientSnap = await transaction.get(clientRef);
        if (!clientSnap.exists()) throw new Error("Client record missing!");
        const newFinalPrice = Number(paymentData.finalPrice) || 0; const updatedTotalPaid = baseAdvance + newPaymentAmount; const newNetDue = newFinalPrice - updatedTotalPaid; const fullyPaid = newFinalPrice > 0 && newNetDue <= 0;
        let logMsg = `Tracker Financial override: Total ${newFinalPrice}৳, Adv ${updatedTotalPaid}৳, Due ${newNetDue}৳.`;
        if (isAdjusting) logMsg += ` Reason: ${paymentData.adjustmentReason}`;

        if (newPaymentAmount > 0) {
           const newPaymentRef = doc(collection(db, `clients/${paymentClient.id}/payments`));
           transaction.set(newPaymentRef, { amount: newPaymentAmount, date: serverTimestamp(), method: paymentData.paymentMethod || 'Cash', reference: paymentData.paymentReference || '', receivedBy: auth.currentUser?.displayName?.split(' ')[0] || 'Unknown' });
           logMsg = `Tracker Payment Collected: ${newPaymentAmount}৳ (${paymentData.paymentMethod}). Total Paid: ${updatedTotalPaid}৳. Due: ${newNetDue}৳.`;
        } else if (newPaymentAmount < 0) {
           const newPaymentRef = doc(collection(db, `clients/${paymentClient.id}/payments`));
           transaction.set(newPaymentRef, { amount: newPaymentAmount, date: serverTimestamp(), method: 'Refund / Adjustment', reference: paymentData.adjustmentReason, receivedBy: auth.currentUser?.displayName?.split(' ')[0] || 'Unknown' });
        }
        transaction.update(clientRef, { negotiatedPrice: newFinalPrice, finalPrice: newFinalPrice, advancePaid: updatedTotalPaid, netDue: newNetDue, trackerAdvPaid: updatedTotalPaid > 0, trackerFullyPaid: fullyPaid, lastUpdated: serverTimestamp(), historyLog: arrayUnion(getLogString(logMsg)) });
      });
      setIsPaymentModalOpen(false);
      showNotify("Payment updated successfully!", "success");
    } catch (error) { 
      showNotify("Failed to sync payment safely. Please try again.", "error"); 
    } finally { 
      setIsPaymentSaving(false); 
    }
  };

  const changeStage = async (clientId, newStage) => {
    try { await setDoc(doc(db, "clients", clientId), { serviceStage: newStage, historyLog: arrayUnion(getLogString(`Moved stage to '${newStage}' via Kanban.`)) }, { merge: true }); } catch (error) { console.error("Stage update failed:", error); }
  };

  const handleDragStart = (e, clientId) => { setDraggedClientId(clientId); e.dataTransfer.effectAllowed = 'move'; };
  const handleDrop = async (e, newStage) => { e.preventDefault(); if (!draggedClientId) return; await changeStage(draggedClientId, newStage); setDraggedClientId(null); };

  const isAdjustingPayment = Number(paymentData.advancePaid) !== Number(paymentData.originalAdvance) || Number(paymentData.duePayment) < 0;

  return (
    <div className="animation-fade-in docs-tracker-page" style={{ padding: '20px', width: '100%', boxSizing: 'border-box' }}>
      <style>
        {`
          .data-table-container { width: 100%; overflow-x: auto; overflow-y: auto; max-height: 65vh; border-radius: 8px; border: 1px solid var(--border-color); background: var(--bg-deep); -webkit-overflow-scrolling: touch; }
          .data-table-container thead th { position: sticky; top: 0; z-index: 10; background: #0f172a; border-bottom: 2px solid var(--border-color); box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3); }
          .data-table-container::-webkit-scrollbar, .kanban-scroll-container::-webkit-scrollbar { height: 12px; width: 12px; }
          .data-table-container::-webkit-scrollbar-track, .kanban-scroll-container::-webkit-scrollbar-track { background: rgba(0, 0, 0, 0.2); border-radius: 8px; }
          .data-table-container::-webkit-scrollbar-thumb, .kanban-scroll-container::-webkit-scrollbar-thumb { background: var(--brand-teal); border-radius: 8px; border: 2px solid var(--bg-panel); }
          .data-table-container::-webkit-scrollbar-thumb:hover, .kanban-scroll-container::-webkit-scrollbar-thumb:hover { background: #14b8a6; }
          .kanban-scroll-container { overflow-x: auto; width: 100%; padding-bottom: 10px; }
          .docs-header-wrap { display: flex; justify-content: space-between; align-items: center; background: var(--bg-panel); padding: 25px; border-radius: 12px; border: 1px solid var(--border-color); margin-bottom: 20px; flex-wrap: wrap; gap: 15px; }
          .docs-filter-wrap { display: flex; gap: 15px; flex-wrap: wrap; }
          .docs-filter-wrap input, .docs-filter-wrap select { flex: 1; min-width: 150px; }
          @media (max-width: 768px) { .docs-header-wrap { flex-direction: column; align-items: stretch; } .docs-filter-wrap { flex-direction: column; align-items: stretch; } }
          
          .icon-btn { background: transparent; border: none; cursor: pointer; color: var(--text-muted); transition: 0.2s; display: flex; align-items: center; justify-content: center; padding: 6px; border-radius: 6px; }
          .icon-btn:hover { background: rgba(255,255,255,0.05); color: var(--text-main); }
          .icon-btn.primary:hover { color: var(--brand-teal); background: rgba(20,184,166,0.1); }
          .icon-btn.danger:hover { color: #ef4444; background: rgba(239,68,68,0.1); }
        `}
      </style>

      {/* 💡 Top Notification Banner */}
      {notification.msg && (
        <div className={`app-notify notify-${notification.type === 'loading' ? 'loading' : notification.type === 'success' ? 'success' : 'error'}`} style={{ display: 'block', zIndex: 999999 }}>
          {notification.msg}
        </div>
      )}

      <div className="docs-header-wrap">
        <div className="docs-header-main" style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
          <div className="docs-header-icon" style={{ background: 'rgba(20,184,166,0.1)', color: 'var(--brand-teal)', padding: '15px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FolderOpen size={28} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h1 style={{ margin: '0 0 5px 0', fontSize: '22px', color: 'var(--text-main)' }}>Docs Tracker</h1>
              <span style={{ padding: '2px 8px', borderRadius: '12px', fontSize: '10px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px', background: isAdmin ? 'rgba(16,185,129,0.2)' : 'rgba(59,130,246,0.2)', color: isAdmin ? '#10b981' : '#3b82f6' }}>
                {isAdmin ? <ShieldCheck size={12}/> : <User size={12}/>} {isAdmin ? 'Admin' : 'Handler'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginTop: '5px' }}>
              <button style={{ background: 'transparent', border: 'none', color: activeSubTab !== 'archive' ? 'var(--brand-teal)' : 'var(--text-muted)', fontWeight: 'bold', cursor: 'pointer', padding: 0, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }} onClick={() => setActiveSubTab('table')}>Active Cases</button>
              <span style={{ color: 'var(--border-color)' }}>|</span>
              <button style={{ background: 'transparent', border: 'none', color: activeSubTab === 'archive' ? '#ef4444' : 'var(--text-muted)', fontWeight: 'bold', cursor: 'pointer', padding: 0, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }} onClick={() => setActiveSubTab('archive')}><Archive size={14}/> Archived Files</button>
            </div>
          </div>
        </div>
        
        <div className="docs-header-actions" style={{ display: 'flex', gap: '15px', alignItems: 'center', flexWrap: 'wrap', flex: '1 1 300px', justifyContent: 'flex-end' }}>
          <input type="month" className="crm-input" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} style={{ fontWeight: 'bold', color: 'var(--brand-teal)', borderColor: 'var(--brand-teal)' }} />
          <button className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '6px' }} onClick={handleExportCSV}><Download size={18}/> Export CSV</button>
          <button className="btn" style={{ display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => openModal()}><Plus size={18}/> Add Applicant</button>
        </div>
      </div>

      <div className="horizontal-scroll-container docs-stats-scroller" style={{ marginBottom: '20px' }}>
        <div className="docs-stats-grid" style={{ display: 'flex', gap: '20px', minWidth: 'max-content' }}>
          <div className="docs-stat-card" style={{ width: '280px', background: 'var(--bg-panel)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 'bold' }}>TOTAL MONTHLY CASES <Users size={16}/></div>
            <div style={{ fontSize: '32px', fontWeight: 'bold', margin: '10px 0', color: 'var(--text-main)' }}>{totalCases}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{monthFilter}</div>
          </div>
          <div className="docs-stat-card" style={{ width: '280px', background: 'var(--bg-panel)', padding: '20px', borderRadius: '12px', border: '1px solid rgba(245,158,11,0.3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 'bold' }}>COLLECTION BOTTLENECK <Timer size={16}/></div>
            <div style={{ fontSize: '32px', fontWeight: 'bold', margin: '10px 0', color: '#f59e0b' }}>{collectionBottleneck}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Awaiting client documents</div>
          </div>
          <div className="docs-stat-card" style={{ width: '280px', background: 'var(--bg-panel)', padding: '20px', borderRadius: '12px', border: '1px solid rgba(16,185,129,0.3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 'bold' }}>IN PROCESSING <FileSpreadsheet size={16}/></div>
            <div style={{ fontSize: '32px', fontWeight: 'bold', margin: '10px 0', color: '#10b981' }}>{readyForSubmission}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Currently processing</div>
          </div>
          <div className="docs-stat-card" style={{ width: '280px', background: 'var(--bg-panel)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 'bold' }}>PAYMENT CLEARANCE <CreditCard size={16}/></div>
            <div style={{ fontSize: '32px', fontWeight: 'bold', margin: '10px 0', color: 'var(--text-main)' }}>{fullyPaidCount} <span style={{ fontSize: '14px', color: 'var(--text-muted)', fontWeight: 'normal' }}>/ {totalCases}</span></div>
            <div style={{ fontSize: '12px', color: 'var(--brand-teal)', fontWeight: 'bold' }}>Fully Paid Profiles</div>
          </div>
        </div>
      </div>

      {hasAlerts && !isAlertsDismissed && (
        <div className="animation-fade-in horizontal-scroll-container" style={{ position: 'relative', marginBottom: '20px', background: 'var(--bg-panel)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
          <button onClick={handleDismissAlerts} title="Dismiss Alerts for Today" className="icon-btn" style={{ position: 'absolute', top: '15px', right: '15px' }}><X size={20}/></button>
          <h3 style={{ margin: '0 0 15px 0', fontSize: '15px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}><Bell size={16} color="#f59e0b"/> Actionable Smart Alerts</h3>
          <div style={{ display: 'flex', gap: '15px', minWidth: 'max-content' }}>
            {smartAlerts.overdue.length > 0 && (
              <div style={{ width: '250px', background: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.2)', padding: '15px', borderRadius: '8px' }}>
                <div style={{ color: '#ef4444', fontWeight: 'bold', fontSize: '12px', textTransform: 'uppercase', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}><AlertTriangle size={14}/> Overdue Deadlines ({smartAlerts.overdue.length})</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '120px', overflowY: 'auto' }}>
                  {smartAlerts.overdue.map(c => (<div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', paddingBottom: '5px', borderBottom: '1px dashed rgba(255,255,255,0.05)' }}><span style={{ color: 'var(--text-main)', cursor: 'pointer' }} onClick={() => openModal(c)}>{c.clientName}</span><span style={{ color: '#ef4444', fontWeight: 'bold' }}>{c.deliveryDeadline.split('T')[0]}</span></div>))}
                </div>
              </div>
            )}
            {smartAlerts.upcoming.length > 0 && (
              <div style={{ width: '250px', background: 'rgba(245,158,11,0.05)', border: '1px solid rgba(245,158,11,0.2)', padding: '15px', borderRadius: '8px' }}>
                <div style={{ color: '#f59e0b', fontWeight: 'bold', fontSize: '12px', textTransform: 'uppercase', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}><Clock size={14}/> Due in next 3 days ({smartAlerts.upcoming.length})</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '120px', overflowY: 'auto' }}>
                  {smartAlerts.upcoming.map(c => (<div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', paddingBottom: '5px', borderBottom: '1px dashed rgba(255,255,255,0.05)' }}><span style={{ color: 'var(--text-main)', cursor: 'pointer' }} onClick={() => openModal(c)}>{c.clientName}</span><span style={{ color: '#f59e0b', fontWeight: 'bold' }}>{c.deliveryDeadline.split('T')[0]}</span></div>))}
                </div>
              </div>
            )}
            {smartAlerts.stagnant.length > 0 && (
              <div style={{ width: '250px', background: 'rgba(217,70,239,0.05)', border: '1px solid rgba(217,70,239,0.2)', padding: '15px', borderRadius: '8px' }}>
                <div style={{ color: '#d946ef', fontWeight: 'bold', fontSize: '12px', textTransform: 'uppercase', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}><Activity size={14}/> Stagnant Cases ({smartAlerts.stagnant.length})</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '120px', overflowY: 'auto' }}>
                  {smartAlerts.stagnant.map(c => (<div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', paddingBottom: '5px', borderBottom: '1px dashed rgba(255,255,255,0.05)' }}><span style={{ color: 'var(--text-main)', cursor: 'pointer' }} onClick={() => openModal(c)}>{c.clientName}</span><span style={{ color: '#d946ef', fontWeight: 'bold' }}>{c.diffDays} Days</span></div>))}
                </div>
              </div>
            )}
            {smartAlerts.noDeadline.length > 0 && (
              <div style={{ width: '250px', background: 'rgba(148,163,184,0.05)', border: '1px solid rgba(148,163,184,0.2)', padding: '15px', borderRadius: '8px' }}>
                <div style={{ color: '#94a3b8', fontWeight: 'bold', fontSize: '12px', textTransform: 'uppercase', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}><CalendarDays size={14}/> Missing Deadline ({smartAlerts.noDeadline.length})</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '120px', overflowY: 'auto' }}>
                  {smartAlerts.noDeadline.map(c => (<div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', paddingBottom: '5px', borderBottom: '1px dashed rgba(255,255,255,0.05)' }}><span style={{ color: 'var(--text-main)', cursor: 'pointer' }} onClick={() => openModal(c)}>{c.clientName}</span><button onClick={() => openModal(c)} style={{ background: 'transparent', border: '1px solid #94a3b8', color: '#94a3b8', fontSize: '10px', borderRadius: '4px', cursor: 'pointer' }}>Set Date</button></div>))}
                </div>
              </div>
            )}
            {smartAlerts.unassigned.length > 0 && (
              <div style={{ width: '250px', background: 'rgba(167,139,250,0.05)', border: '1px solid rgba(167,139,250,0.2)', padding: '15px', borderRadius: '8px' }}>
                <div style={{ color: '#a78bfa', fontWeight: 'bold', fontSize: '12px', textTransform: 'uppercase', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}><User size={14}/> Needs Assignment ({smartAlerts.unassigned.length})</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '120px', overflowY: 'auto' }}>
                  {smartAlerts.unassigned.map(c => (<div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', paddingBottom: '5px', borderBottom: '1px dashed rgba(255,255,255,0.05)' }}><span style={{ color: 'var(--text-main)', cursor: 'pointer' }} onClick={() => openModal(c)}>{c.clientName}</span><button onClick={() => openModal(c)} style={{ background: 'transparent', border: '1px solid #a78bfa', color: '#a78bfa', fontSize: '10px', borderRadius: '4px', cursor: 'pointer' }}>Assign</button></div>))}
                </div>
              </div>
            )}
            {smartAlerts.payments.length > 0 && (
              <div style={{ width: '250px', background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)', padding: '15px', borderRadius: '8px' }}>
                <div style={{ color: '#3b82f6', fontWeight: 'bold', fontSize: '12px', textTransform: 'uppercase', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}><CreditCard size={14}/> Pending Dues ({smartAlerts.payments.length})</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '120px', overflowY: 'auto' }}>
                  {smartAlerts.payments.map(c => (<div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', paddingBottom: '5px', borderBottom: '1px dashed rgba(255,255,255,0.05)' }}><span style={{ color: 'var(--text-main)', cursor: 'pointer' }} onClick={() => openPaymentModal(c)}>{c.clientName}</span><span style={{ color: '#3b82f6', fontWeight: 'bold' }}>Due: {c.trackerFullyPaid ? 0 : c.netDue} ৳</span></div>))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div style={{ background: 'var(--bg-panel)', borderRadius: '12px', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
        <div style={{ padding: '20px', borderBottom: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {activeSubTab !== 'archive' && (
            <>
              <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
                <button style={{ background: 'transparent', border: 'none', color: activeSubTab === 'table' ? 'var(--brand-teal)' : 'var(--text-muted)', fontWeight: 'bold', cursor: 'pointer', paddingBottom: '5px', borderBottom: activeSubTab === 'table' ? '2px solid var(--brand-teal)' : '2px solid transparent', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => setActiveSubTab('table')}><FileSpreadsheet size={16}/> Data Table</button>
                <button style={{ background: 'transparent', border: 'none', color: activeSubTab === 'kanban' ? 'var(--brand-teal)' : 'var(--text-muted)', fontWeight: 'bold', cursor: 'pointer', paddingBottom: '5px', borderBottom: activeSubTab === 'kanban' ? '2px solid var(--brand-teal)' : '2px solid transparent', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => setActiveSubTab('kanban')}><LayoutDashboard size={16}/> Pipeline Kanban</button>
                <button style={{ background: 'transparent', border: 'none', color: activeSubTab === 'calendar' ? 'var(--brand-teal)' : 'var(--text-muted)', fontWeight: 'bold', cursor: 'pointer', paddingBottom: '5px', borderBottom: activeSubTab === 'calendar' ? '2px solid var(--brand-teal)' : '2px solid transparent', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => setActiveSubTab('calendar')}><CalendarDays size={16}/> Deadline Calendar</button>
                <button style={{ background: 'transparent', border: 'none', color: activeSubTab === 'analytics' ? 'var(--brand-teal)' : 'var(--text-muted)', fontWeight: 'bold', cursor: 'pointer', paddingBottom: '5px', borderBottom: activeSubTab === 'analytics' ? '2px solid var(--brand-teal)' : '2px solid transparent', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => setActiveSubTab('analytics')}><BarChart3 size={16}/> Analytics</button>
              </div>

              <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', width: '100%' }}>
                <div style={{ flex: '1 1 200px', position: 'relative' }}>
                  <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }}/>
                  <input type="text" className="crm-input" placeholder="Search active applicant name or ID..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} style={{ width: '100%', paddingLeft: '36px' }} />
                </div>
                <select className="crm-input" value={handlerFilter} onChange={(e) => setHandlerFilter(e.target.value)} style={{ flex: '1 1 200px' }}>
                  <option value="All Handlers">All Handlers</option>
                  {HANDLERS.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
                <select className="crm-input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ flex: '1 1 200px' }}>
                  <option value="All Statuses">All Progress Statuses</option>
                  {STAGES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </>
          )}
        </div>

        {activeSubTab === 'table' && (
          <div className="data-table-container">
            <table style={{ width: '100%', minWidth: '1300px', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                <tr>
                  <th style={{ padding: '15px', whiteSpace: 'nowrap' }}>#</th>
                  <th style={{ padding: '15px', whiteSpace: 'nowrap' }}>Applicant Name</th>
                  <th style={{ padding: '15px', whiteSpace: 'nowrap' }}>Deadline</th>
                  <th style={{ padding: '15px', whiteSpace: 'nowrap' }}>Case Handler</th>
                  <th style={{ padding: '15px', whiteSpace: 'nowrap' }}>Progress Status</th>
                  <th style={{ padding: '15px', whiteSpace: 'nowrap' }}>Notes</th>
                  <th style={{ padding: '15px', whiteSpace: 'nowrap' }}>Adv. Amount</th>
                  <th style={{ padding: '15px', whiteSpace: 'nowrap' }}>Due Amount</th>
                  <th style={{ padding: '15px', whiteSpace: 'nowrap' }}>Pay Status</th>
                  <th style={{ padding: '15px', textAlign: 'center', whiteSpace: 'nowrap' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan="10" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>Loading records...</td></tr>
                ) : filteredClients.length === 0 ? (
                  <tr><td colSpan="10" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>No records found for this month.</td></tr>
                ) : (
                  filteredClients.map((row, index) => {
                    const isAdvPaid = Number(row.advancePaid || 0) > 0 || row.trackerAdvPaid === true;
                    const isFullyPaid = (row.netDue !== undefined && Number(row.netDue) === 0 && Number(row.advancePaid || 0) > 0) || row.trackerFullyPaid === true;
                    let payStatusLabel = "✖ Pending"; let payStatusColor = "var(--text-muted)"; let payStatusBg = "rgba(255,255,255,0.05)";
                    if (isFullyPaid) { payStatusLabel = "✔ Cleared"; payStatusColor = "#10b981"; payStatusBg = "rgba(16,185,129,0.1)"; } else if (isAdvPaid) { payStatusLabel = "⏳ Partial"; payStatusColor = "#f59e0b"; payStatusBg = "rgba(245,158,11,0.1)"; }

                    let stageColor = '#3b82f6'; let stageBg = 'rgba(59,130,246,0.1)';
                    if (row.serviceStage === 'Complete') { stageColor = '#10b981'; stageBg = 'rgba(16,185,129,0.1)'; }
                    else if (row.serviceStage === 'Cancelled') { stageColor = '#ef4444'; stageBg = 'rgba(239,68,68,0.1)'; }
                    else if (row.serviceStage === 'Document Collection') { stageColor = '#f59e0b'; stageBg = 'rgba(245,158,11,0.1)'; }
                    else if (row.serviceStage === 'Docs Processing') { stageColor = 'var(--brand-teal)'; stageBg = 'rgba(20,184,166,0.1)'; }

                    return (
                      <tr key={row.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        <td style={{ padding: '15px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{index + 1}</td>
                        <td style={{ padding: '15px', fontWeight: 'bold', color: 'var(--text-main)', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {row.clientName}
                            {row.displayId && <span style={{ fontSize: '10px', background: 'rgba(20,184,166,0.2)', color: 'var(--brand-teal)', padding: '2px 6px', borderRadius: '4px' }}>{row.displayId}</span>}
                          </div>
                        </td>
                        <td style={{ padding: '15px', fontSize: '13px', whiteSpace: 'nowrap' }}>{row.deliveryDeadline ? row.deliveryDeadline.split('T')[0] : 'Not Set'}</td>
                        <td style={{ padding: '15px', whiteSpace: 'nowrap' }}><span style={{ padding: '4px 8px', borderRadius: '4px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px', width: 'max-content', background: (row.caseHandler || 'Unassigned') === 'Unassigned' ? 'rgba(255,255,255,0.05)' : 'rgba(139,92,246,0.1)', color: (row.caseHandler || 'Unassigned') === 'Unassigned' ? 'var(--text-muted)' : '#a78bfa' }}>{(row.caseHandler || 'Unassigned') === 'Unassigned' ? 'Unassigned' : <><User size={12}/> {row.caseHandler}</>}</span></td>
                        <td style={{ padding: '15px', whiteSpace: 'nowrap' }}><span style={{ padding: '4px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 'bold', background: stageBg, color: stageColor }}>{row.serviceStage || 'Lead / Initial Inquiry'}</span></td>
                        <td style={{ padding: '15px', fontSize: '12px', color: 'var(--text-muted)', maxWidth: '200px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={row.notes}>{row.notes || <span style={{opacity: 0.5}}>-</span>}</td>
                        <td style={{ padding: '15px', color: 'var(--text-main)', fontWeight: 'bold', fontSize: '13px', whiteSpace: 'nowrap' }}>{row.advancePaid || '0'} ৳</td>
                        <td style={{ padding: '15px', color: row.trackerFullyPaid ? '#10b981' : '#ef4444', fontWeight: 'bold', fontSize: '13px', whiteSpace: 'nowrap' }}>{row.trackerFullyPaid ? '0' : (row.netDue !== undefined ? row.netDue : '0')} ৳</td>
                        <td style={{ padding: '15px', whiteSpace: 'nowrap' }}><span style={{ padding: '4px 8px', borderRadius: '12px', fontSize: '11px', background: payStatusBg, color: payStatusColor, fontWeight: 'bold' }}>{payStatusLabel}</span></td>
                        <td style={{ padding: '15px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: '5px', justifyContent: 'center' }}>
                            <button className="icon-btn primary" onClick={() => openWaModal(row)} title="Notify Client"><MessageCircle size={18}/></button>
                            <button className="icon-btn primary" onClick={() => openModal(row)} title="Edit Application"><Edit size={18}/></button>
                            <button className="icon-btn primary" onClick={() => openPaymentModal(row)} title="Update Payments Manually"><CreditCard size={18}/></button>
                            {isAdmin && <button className="icon-btn danger" onClick={() => triggerConfirm('archive', row, `Move ${row.clientName} to the archive?`)} title="Archive File"><Archive size={18}/></button>}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeSubTab === 'kanban' && (
          <div className="kanban-scroll-container" style={{ minHeight: '650px', background: 'var(--bg-deep)', padding: '20px' }}>
            <div style={{ display: 'flex', gap: '15px', minWidth: 'max-content' }}>
              {STAGES.map(stage => {
                const stageClients = filteredClients.filter(c => (c.serviceStage || 'Lead / Initial Inquiry') === stage);
                let stageColor = '#3b82f6';
                if (stage === 'Complete') stageColor = '#10b981';
                else if (stage === 'Cancelled') stageColor = '#ef4444';
                else if (stage === 'Document Collection') stageColor = '#f59e0b';
                else if (stage === 'Docs Processing') stageColor = 'var(--brand-teal)';

                return (
                  <div key={stage} onDragOver={(e) => e.preventDefault()} onDrop={(e) => handleDrop(e, stage)} style={{ flex: '0 0 320px', width: '320px', background: 'var(--bg-panel)', borderRadius: '12px', display: 'flex', flexDirection: 'column', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '15px', borderBottom: '2px solid rgba(255,255,255,0.03)', borderTop: `4px solid ${stageColor}` }}>
                      <h3 style={{ margin: 0, fontSize: '14px', color: 'var(--text-main)', fontWeight: 'bold' }}>{stage}</h3>
                      <span style={{ background: 'rgba(255,255,255,0.1)', padding: '2px 8px', borderRadius: '12px', fontSize: '11px', color: 'var(--text-muted)' }}>{stageClients.length}</span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', flexGrow: 1, padding: '15px', overflowY: 'auto', maxHeight: '75vh' }}>
                      {stageClients.map(client => {
                        const isAdvPaid = Number(client.advancePaid || 0) > 0 || client.trackerAdvPaid === true;
                        return (
                          <div key={client.id} draggable onDragStart={(e) => handleDragStart(e, client.id)} style={{ background: 'var(--bg-deep)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border-color)', borderLeft: `4px solid ${stageColor}`, cursor: 'grab', boxShadow: '0 4px 6px rgba(0,0,0,0.1)', transition: 'transform 0.2s', '&:hover': { transform: 'translateY(-2px)' } }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                              <div style={{ fontWeight: 'bold', color: 'var(--text-main)', fontSize: '14px', textDecoration: stage === 'Complete' ? 'line-through' : 'none', wordBreak: 'break-word', flex: 1 }}>
                                {client.clientName}
                                {client.displayId && <div style={{ fontSize: '10px', color: 'var(--brand-teal)', marginTop: '2px' }}>{client.displayId}</div>}
                              </div>
                              {stage !== 'Complete' && stage !== 'Cancelled' && (<button onClick={() => changeStage(client.id, 'Complete')} style={{ fontSize: '10px', padding: '4px 8px', background: 'rgba(16,185,129,0.1)', color: '#10b981', border: '1px solid #10b981', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '4px' }}><Check size={12}/> Mark Done</button>)}
                              {(stage === 'Complete' || stage === 'Cancelled') && (<button onClick={() => changeStage(client.id, 'Docs Processing')} style={{ fontSize: '10px', padding: '4px 8px', background: 'rgba(245,158,11,0.1)', color: '#f59e0b', border: '1px solid #f59e0b', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '4px' }}><Undo2 size={12}/> Reopen</button>)}
                            </div>

                            <div style={{ margin: '12px 0', padding: '10px', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '6px', fontSize: '12px', color: 'var(--text-muted)', minHeight: '40px', wordBreak: 'break-word' }}>
                              {client.notes || <span style={{ fontStyle: 'italic', opacity: 0.5 }}>No internal notes added...</span>}
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px' }}>
                              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '10px', padding: '3px 6px', borderRadius: '4px', fontWeight: 'bold', background: isAdvPaid ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)', color: isAdvPaid ? '#10b981' : '#ef4444' }}>Adv: {isAdvPaid ? 'Paid' : 'Unpaid'}</span>
                                {client.deliveryDeadline && (<span style={{ fontSize: '10px', padding: '3px 6px', borderRadius: '4px', background: 'rgba(245,158,11,0.1)', color: '#f59e0b', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px' }}><CalendarDays size={10}/> {client.deliveryDeadline.split('T')[0]}</span>)}
                              </div>
                              <div style={{ display: 'flex', gap: '5px' }}>
                                <button className="icon-btn primary" onClick={() => openWaModal(client)} title="Notify Client"><MessageCircle size={16}/></button>
                                <button className="icon-btn primary" onClick={() => openModal(client)} title="Edit"><Edit size={16}/></button>
                                {isAdmin && <button className="icon-btn danger" onClick={() => triggerConfirm('archive', client, `Move ${client.clientName} to the archive?`)} title="Archive File"><Archive size={16}/></button>}
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {activeSubTab === 'calendar' && (
          <div style={{ padding: '20px', background: 'var(--bg-deep)', minHeight: '600px' }}>
            <div style={{ marginBottom: '25px' }}><h2 style={{ margin: '0 0 5px 0', color: 'var(--text-main)', fontSize: '18px' }}>Delivery Deadlines</h2><p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13px' }}>Sorted chronologically to identify upcoming expirations requiring action</p></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              {calendarClients.map((client, index) => {
                const dateObj = new Date(client.deliveryDeadline); const month = String(dateObj.getMonth() + 1).padStart(2, '0'); const day = String(dateObj.getDate()).padStart(2, '0');
                let stageColor = '#3b82f6'; let stageBg = 'rgba(59,130,246,0.1)';
                if (client.serviceStage === 'Complete') { stageColor = '#10b981'; stageBg = 'rgba(16,185,129,0.1)'; }
                else if (client.serviceStage === 'Cancelled') { stageColor = '#ef4444'; stageBg = 'rgba(239,68,68,0.1)'; }
                else if (client.serviceStage === 'Document Collection') { stageColor = '#f59e0b'; stageBg = 'rgba(245,158,11,0.1)'; }
                
                return (
                  <div key={client.id} style={{ display: 'flex', alignItems: 'center', background: 'var(--bg-panel)', padding: '15px 20px', borderRadius: '12px', border: '1px solid var(--border-color)', gap: '20px', flexWrap: 'wrap' }}>
                    <div style={{ background: 'rgba(245,158,11,0.1)', color: '#f59e0b', padding: '10px 15px', borderRadius: '8px', textAlign: 'center', minWidth: '70px', border: '1px solid rgba(245,158,11,0.2)' }}><div style={{ fontSize: '12px', fontWeight: 'bold' }}>{month}</div><div style={{ fontSize: '22px', fontWeight: '900', lineHeight: '1.2' }}>{day}</div></div>
                    <div style={{ flex: 1, minWidth: '200px' }}>
                      <div style={{ fontWeight: 'bold', fontSize: '16px', color: 'var(--text-main)', marginBottom: '5px' }}>
                        {client.clientName} 
                        {client.displayId && <span style={{ fontSize: '11px', background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: '4px', marginLeft: '10px', color: 'var(--text-muted)' }}>{client.displayId}</span>}
                      </div>
                      <div style={{ fontSize: '13px', color: 'var(--text-muted)', display: 'flex', gap: '15px', flexWrap: 'wrap' }}><span>Handler: <strong style={{ color: 'var(--text-main)' }}>{client.caseHandler || 'Unassigned'}</strong></span>{client.notes && <span>Notes: <em>{client.notes}</em></span>}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                      <span style={{ padding: '6px 12px', borderRadius: '12px', fontSize: '12px', fontWeight: 'bold', background: stageBg, color: stageColor }}>{client.serviceStage || 'Lead / Initial Inquiry'}</span>
                      <button className="btn btn-secondary" style={{ padding: '6px 16px', fontSize: '12px', background: 'transparent', color: 'var(--text-main)', border: '1px solid var(--border-color)', fontWeight: 'bold' }} onClick={() => openModal(client)}>Manage</button>
                    </div>
                  </div>
                );
              })}
              {calendarClients.length === 0 && (<div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-panel)', borderRadius: '12px', border: '1px dashed var(--border-color)' }}>No impending deadlines found for this selected month.</div>)}
            </div>
          </div>
        )}

        {activeSubTab === 'analytics' && (
          <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '25px', background: 'var(--bg-deep)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
              <div style={{ background: 'var(--bg-panel)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                <h3 style={{ margin: '0 0 20px 0', color: 'var(--text-main)', fontSize: '15px' }}>Pipeline Funnel</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {STAGES.map(stage => {
                    const count = stageCounts[stage]; const percentage = (count / maxStageCount) * 100;
                    return (
                      <div key={stage} style={{ display: 'flex', alignItems: 'center', gap: '15px' }}><div style={{ width: '130px', fontSize: '12px', color: 'var(--text-muted)', textAlign: 'right', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{stage}</div><div style={{ flex: 1, height: '24px', background: 'rgba(255,255,255,0.05)', borderRadius: '12px', overflow: 'hidden', display: 'flex' }}><div style={{ width: `${percentage}%`, background: 'var(--brand-teal)', height: '100%', transition: 'width 0.5s ease' }}></div></div><div style={{ width: '30px', fontSize: '13px', fontWeight: 'bold', color: 'var(--text-main)' }}>{count}</div></div>
                    );
                  })}
                </div>
              </div>
              <div style={{ background: 'var(--bg-panel)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <h3 style={{ margin: 0, color: 'var(--text-main)', fontSize: '15px' }}>Financial Overview</h3>
                <div style={{ background: 'rgba(16,185,129,0.1)', padding: '20px', borderRadius: '8px', border: '1px solid rgba(16,185,129,0.2)' }}><div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '5px' }}>Total Collected (CRM Invoiced)</div><div style={{ fontSize: '28px', fontWeight: 'bold', color: '#10b981' }}>{totalCollected.toLocaleString('en-IN')} ৳</div></div>
                <div style={{ background: 'rgba(239,68,68,0.1)', padding: '20px', borderRadius: '8px', border: '1px solid rgba(239,68,68,0.2)' }}><div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '5px' }}>Pending Dues (CRM Invoiced)</div><div style={{ fontSize: '28px', fontWeight: 'bold', color: '#ef4444' }}>{totalPending.toLocaleString('en-IN')} ৳</div></div>
              </div>
            </div>
          </div>
        )}

        {/* ARCHIVED CLIENTS TAB */}
        {activeSubTab === 'archive' && (
          <div className="data-table-container">
            <table style={{ width: '100%', minWidth: '1000px', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                <tr>
                  <th style={{ padding: '15px', whiteSpace: 'nowrap' }}>#</th>
                  <th style={{ padding: '15px', whiteSpace: 'nowrap' }}>Applicant Name</th>
                  <th style={{ padding: '15px', whiteSpace: 'nowrap' }}>Intake Month</th>
                  <th style={{ padding: '15px', whiteSpace: 'nowrap' }}>Archived Status</th>
                  <th style={{ padding: '15px', textAlign: 'center', whiteSpace: 'nowrap' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan="5" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>Loading records...</td></tr>
                ) : archivedClients.length === 0 ? (
                  <tr><td colSpan="5" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>No archived files found.</td></tr>
                ) : (
                  archivedClients.map((row, index) => {
                    return (
                      <tr key={row.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', opacity: 0.8 }}>
                        <td style={{ padding: '15px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{index + 1}</td>
                        <td style={{ padding: '15px', fontWeight: 'bold', color: 'var(--text-main)', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {row.clientName}
                            {row.displayId && <span style={{ fontSize: '10px', background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)', padding: '2px 6px', borderRadius: '4px' }}>{row.displayId}</span>}
                          </div>
                        </td>
                        <td style={{ padding: '15px', fontSize: '13px', whiteSpace: 'nowrap' }}>{row.intakeMonth || 'N/A'}</td>
                        <td style={{ padding: '15px', whiteSpace: 'nowrap' }}><span style={{ padding: '4px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 'bold', background: 'rgba(239,68,68,0.1)', color: '#ef4444' }}>Archived ({row.serviceStage})</span></td>
                        <td style={{ padding: '15px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: '5px', justifyContent: 'center' }}>
                            {isAdmin ? (
                              <>
                                <button className="icon-btn primary" onClick={() => triggerConfirm('restore', row, `Restore ${row.clientName} to the active tracker?`)} title="Restore to Active Tracker"><RefreshCcw size={18}/></button>
                                <button className="icon-btn danger" onClick={() => triggerConfirm('delete', row, `WARNING: Permanently delete ${row.clientName}? This destroys all their CRM records and cannot be undone.`)} title="PERMANENTLY DELETE"><Trash2 size={18}/></button>
                              </>
                            ) : (
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Admin Only</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 💡 Smart WhatsApp Message Center Modal (No Phone Input) */}
      {waModal.isOpen && (
        <div className="crm-modal-backdrop" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div className="animation-fade-in crm-modal-panel" style={{ background: 'var(--bg-panel)', width: '100%', maxWidth: '450px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 25px 50px rgba(0,0,0,0.5)', overflow: 'hidden' }}>
            <div style={{ padding: '20px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '16px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}><MessageCircle size={18}/> Send WhatsApp Message</h2>
              <button type="button" onClick={() => setWaModal({ isOpen: false, client: null, message: '', template: 'status' })} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={20}/></button>
            </div>
            
            <div style={{ padding: '25px' }}>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '15px' }}>Message will open in WhatsApp Desktop app. You can select your internal group to forward this message.</p>
              
              <div style={{ marginBottom: '15px' }}>
                <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-muted)', marginBottom: '5px', fontWeight: 'bold' }}>Message Template</label>
                <select className="crm-input" value={waModal.template} onChange={(e) => {
                  const newTemplate = e.target.value;
                  setWaModal(prev => ({
                    ...prev,
                    template: newTemplate,
                    message: generateWaMessage(prev.client, newTemplate)
                  }));
                }}>
                  <option value="status">📌 Status Update</option>
                  <option value="payment">💳 Payment Reminder</option>
                  <option value="docs">📑 Missing Documents</option>
                  <option value="custom">✏️ Custom Message</option>
                </select>
              </div>

              <div style={{ marginBottom: '10px' }}>
                <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-muted)', marginBottom: '5px', fontWeight: 'bold' }}>Message Preview (Editable)</label>
                <textarea className="crm-input" rows="7" value={waModal.message} onChange={e => setWaModal({...waModal, message: e.target.value})} style={{ resize: 'vertical', lineHeight: '1.5' }} />
              </div>
            </div>

            <div style={{ padding: '20px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: 'var(--bg-panel)' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setWaModal({ isOpen: false, client: null, message: '', template: 'status' })}>Cancel</button>
              <button type="button" className="btn" style={{ background: '#25D366', borderColor: '#25D366', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={sendWhatsAppReal}>
                <Send size={16}/> Select Group & Send
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom React Confirmation Modal */}
      {confirmDialog.isOpen && (
        <div className="crm-modal-backdrop" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999 }}>
          <div className="animation-fade-in crm-modal-panel" style={{ background: 'var(--bg-panel)', width: '100%', maxWidth: '400px', borderRadius: '16px', border: `1px solid ${confirmDialog.type === 'delete' ? '#ef4444' : 'var(--brand-teal)'}`, boxShadow: '0 25px 50px rgba(0,0,0,0.5)', overflow: 'hidden', textAlign: 'center', padding: '30px' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '20px', color: confirmDialog.type === 'delete' ? '#ef4444' : 'var(--brand-teal)' }}>
              {confirmDialog.type === 'delete' ? <AlertTriangle size={48}/> : <Archive size={48}/>}
            </div>
            <h2 style={{ margin: '0 0 10px 0', fontSize: '18px', color: 'var(--text-main)' }}>Confirm Action</h2>
            <p style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '30px', lineHeight: '1.5' }}>
              {confirmDialog.message}
            </p>
            <div style={{ display: 'flex', gap: '15px', justifyContent: 'center' }}>
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setConfirmDialog({ isOpen: false, type: '', client: null, message: '' })}>Cancel</button>
              <button className="btn" style={{ flex: 1, background: confirmDialog.type === 'delete' ? '#ef4444' : '#10b981', borderColor: confirmDialog.type === 'delete' ? '#ef4444' : '#10b981' }} onClick={handleConfirmAction}>
                {confirmDialog.type === 'delete' ? 'Delete Forever' : confirmDialog.type === 'restore' ? 'Restore' : 'Archive'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="crm-modal-backdrop" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div className="animation-fade-in crm-modal-panel" style={{ background: 'var(--bg-panel)', width: '100%', maxWidth: '500px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 25px 50px rgba(0,0,0,0.5)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '90vh' }}>
            <div style={{ padding: '20px 25px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--text-main)' }}>{editingClient ? 'Edit Client Application' : 'Add New Applicant'}</h2>
              <button onClick={() => setIsModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={20}/></button>
            </div>
            <div style={{ overflowY: 'auto', padding: '25px' }}>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 'bold' }}>Applicant Name *</label>
                <input type="text" className="crm-input" required value={formData.clientName} onChange={e => setFormData({...formData, clientName: e.target.value})} placeholder="e.g. Shahara" disabled={!!editingClient && !isAdmin} />
              </div>
              <div className="modal-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '20px' }}>
                <div><label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 'bold' }}>Deadline Date</label><input type="date" className="crm-input" value={formData.deliveryDeadline} onChange={e => setFormData({...formData, deliveryDeadline: e.target.value})} /></div>
                <div><label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 'bold' }}>Case Handler</label><select className="crm-input" value={formData.caseHandler} onChange={e => setFormData({...formData, caseHandler: e.target.value})}>{HANDLERS.map(h => <option key={h} value={h}>{h}</option>)}</select></div>
              </div>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 'bold' }}>Progressing Status</label>
                <select className="crm-input" value={formData.serviceStage} onChange={e => setFormData({...formData, serviceStage: e.target.value})}>{STAGES.map(s => <option key={s} value={s}>{s}</option>)}</select>
              </div>
              <div style={{ marginBottom: '25px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 'bold' }}>Internal Notes</label>
                <textarea className="crm-input" rows="3" value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})} placeholder="Additional details..." style={{ resize: 'vertical' }}></textarea>
              </div>

              {editingClient && editingClient.historyLog && editingClient.historyLog.length > 0 && (
                <div style={{ marginTop: '20px', paddingTop: '20px', borderTop: '1px dashed var(--border-color)' }}>
                  <label style={{ display: 'block', marginBottom: '10px', fontSize: '13px', color: 'var(--brand-teal)', fontWeight: 'bold' }}>Activity Audit Trail</label>
                  <div style={{ background: 'var(--bg-deep)', padding: '15px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', maxHeight: '150px', overflowY: 'auto', fontSize: '11px', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {[...editingClient.historyLog].reverse().map((log, index) => (<div key={index} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)', paddingBottom: '4px' }}>{log}</div>))}
                  </div>
                </div>
              )}
            </div>
            <div style={{ padding: '20px 25px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-panel)' }}>
              {editingClient && isAdmin ? (<button type="button" onClick={() => triggerConfirm('archive', editingClient, `Move ${formData.clientName} to the archive?`)} style={{ background: 'transparent', border: '1px solid #ef4444', color: '#ef4444', padding: '10px 15px', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '6px' }}><Archive size={14}/> Archive File</button>) : (<div></div>)}
              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="button" className="btn" style={{ background: '#4f46e5', borderColor: '#4f46e5' }} onClick={handleSave}>Save Changes</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {isPaymentModalOpen && (
        <div className="crm-modal-backdrop" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div className="animation-fade-in crm-modal-panel" style={{ background: 'var(--bg-panel)', width: '100%', maxWidth: '420px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 25px 50px rgba(0,0,0,0.5)', overflow: 'hidden' }}>
            <div style={{ padding: '20px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '16px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}><CreditCard size={18}/> Transaction Ledger</h2>
              <button type="button" onClick={() => setIsPaymentModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={20}/></button>
            </div>
            
            <div style={{ padding: '25px', maxHeight: '70vh', overflowY: 'auto' }}>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '20px' }}>Update financial amounts for <strong>{paymentClient?.clientName}</strong>. New payments will be recorded permanently.</p>
              <div style={{ marginBottom: '15px' }}><label style={{ display: 'block', fontSize: '13px', color: 'var(--text-muted)', marginBottom: '5px', fontWeight: 'bold' }}>Total Service Price (৳)</label><input type="number" className="crm-input" value={paymentData.finalPrice === 0 ? '' : paymentData.finalPrice} onChange={(e) => handlePaymentInputChange('finalPrice', e.target.value)} placeholder="0" /></div>
              <div style={{ marginBottom: '20px' }}><label style={{ display: 'block', fontSize: '13px', color: 'var(--text-muted)', marginBottom: '5px', fontWeight: 'bold' }}>Previously Paid / Advance (৳)</label><input type="number" className="crm-input" value={paymentData.advancePaid === 0 ? '' : paymentData.advancePaid} onChange={(e) => handlePaymentInputChange('advancePaid', e.target.value)} placeholder="0" /></div>
              <div style={{ marginBottom: '20px', padding: '15px', background: 'rgba(20,184,166,0.05)', borderRadius: '8px', border: '1px solid rgba(20,184,166,0.2)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--brand-teal)', marginBottom: '10px', fontWeight: 'bold' }}><Plus size={16}/> Receive New Payment (৳)</label>
                <input type="number" className="crm-input" style={{ borderColor: 'var(--brand-teal)', color: 'var(--text-main)', fontSize: '16px', fontWeight: 'bold', marginBottom: '10px' }} value={paymentData.duePayment === 0 ? '' : paymentData.duePayment} onChange={(e) => handlePaymentInputChange('duePayment', e.target.value)} placeholder="Enter amount being paid now..." />
                {Number(paymentData.duePayment) > 0 && (
                  <div className="animation-fade-in modal-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '10px' }}>
                    <div><label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>Method</label><select className="crm-input" style={{ fontSize: '12px', padding: '8px' }} value={paymentData.paymentMethod} onChange={(e) => handlePaymentInputChange('paymentMethod', e.target.value)}><option>Cash</option><option>Bank</option><option>Mobile Banking</option></select></div>
                    <div><label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>Reference (Opt)</label><input type="text" className="crm-input" style={{ fontSize: '12px', padding: '8px' }} placeholder="e.g. Bkash TrxID" value={paymentData.paymentReference} onChange={(e) => handlePaymentInputChange('paymentReference', e.target.value)} /></div>
                  </div>
                )}
              </div>
              {isAdjustingPayment && (
                <div className="animation-fade-in" style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', fontSize: '13px', color: '#ef4444', marginBottom: '5px', fontWeight: 'bold' }}>Reason for Adjustment / Refund *</label>
                  <input type="text" className="crm-input" style={{ borderColor: 'rgba(239,68,68,0.5)' }} placeholder="Why is the payment being reduced/refunded?" value={paymentData.adjustmentReason} onChange={(e) => handlePaymentInputChange('adjustmentReason', e.target.value)} />
                </div>
              )}
              <div style={{ padding: '15px', background: paymentData.netDue > 0 ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)', borderRadius: '8px', border: `1px solid ${paymentData.netDue > 0 ? 'rgba(239,68,68,0.2)' : 'rgba(16,185,129,0.2)'}` }}>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 'bold', textTransform: 'uppercase' }}>Net Due Balance</div>
                <div style={{ fontSize: '24px', fontWeight: 'bold', color: paymentData.netDue > 0 ? '#ef4444' : '#10b981' }}>{paymentData.netDue} ৳</div>
              </div>
            </div>
            <div style={{ padding: '20px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: 'var(--bg-panel)' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setIsPaymentModalOpen(false)}>Cancel</button>
              <button type="button" className="btn" style={{ background: '#10b981', borderColor: '#10b981' }} onClick={handlePaymentSave} disabled={isPaymentSaving}>{isPaymentSaving ? 'Saving...' : 'Save & Sync'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}