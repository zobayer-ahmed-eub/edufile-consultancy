import React, { useState, useEffect, useMemo } from 'react';
import Flatpickr from 'react-flatpickr';
import 'flatpickr/dist/themes/dark.css';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase'; 
import { ShieldCheck, User, Plus, FolderOpen, Receipt, CheckSquare, BarChart3, CalendarDays, Pin, ExternalLink, FileSpreadsheet, X } from 'lucide-react';

export default function Dashboard({ activeTab, setActiveTab, userProfile, isAdmin }) {
  const [allClients, setAllClients] = useState([]);
  
  const currentMonthStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const [dashMonth, setDashMonth] = useState(currentMonthStr);

  const [selectedDeadlineDate, setSelectedDeadlineDate] = useState(null);
  const [selectedDeadlineClients, setSelectedDeadlineClients] = useState([]);
  
  const [isSheetModalOpen, setIsSheetModalOpen] = useState(false);

  useEffect(() => {
    if (activeTab === 'dashboard') {
      const unsubscribeData = onSnapshot(collection(db, "clients"), (querySnapshot) => {
        const fetched = [];
        querySnapshot.forEach(docSnap => {
          fetched.push({ id: docSnap.id, ...docSnap.data() });
        });
        setAllClients(fetched);
      });
      return () => unsubscribeData();
    }
  }, [activeTab]);

  const { kpis, deadlineCounts, deadlineData } = useMemo(() => {
    let activeCount = 0; let pendingCount = 0; let actionCount = 0; let totalProfit = 0;
    const counts = {}; const details = {};
    const today = new Date(); today.setHours(0, 0, 0, 0);

    allClients.forEach(data => {
      const clientMonth = data.intakeMonth ? data.intakeMonth.substring(0, 7) : null;
      if (clientMonth === dashMonth && data.serviceStage === 'Complete' && data.actualProfit) {
        totalProfit += Number(data.actualProfit);
      }
      if (data.isArchived) return;
      const isComplete = data.serviceStage === 'Complete';
      const isCancelled = data.serviceStage === 'Cancelled';
      const isActive = !isComplete && !isCancelled;

      if (isActive) activeCount++;
      if (data.netDue && Number(data.netDue) > 0) pendingCount++;

      if (data.deliveryDeadline) {
        const dateStr = data.deliveryDeadline.split('T')[0];
        counts[dateStr] = (counts[dateStr] || 0) + 1;
        if (!details[dateStr]) details[dateStr] = [];
        details[dateStr].push({ name: data.clientName, displayId: data.displayId || '' });

        if (isActive) {
          const dDate = new Date(dateStr); dDate.setHours(0, 0, 0, 0);
          const diffDays = (dDate - today) / (1000 * 60 * 60 * 24);
          if (diffDays <= 3) actionCount++; 
        }
      }
    });

    return {
      kpis: {
        activeClients: activeCount.toString(),
        pendingInvoices: pendingCount.toString(),
        actionItems: actionCount.toString(),
        monthlyProfit: `${totalProfit.toLocaleString('en-IN')} ৳`
      },
      deadlineCounts: counts,
      deadlineData: details
    };
  }, [allClients, dashMonth]);

  const handleDateChange = (selectedDates, dateStr) => {
    setSelectedDeadlineDate(dateStr);
    setSelectedDeadlineClients(deadlineData[dateStr] || []);
  };

  const defaultAvatar = `https://ui-avatars.com/api/?name=${userProfile?.fullName || 'User'}&background=14b8a6&color=fff&size=128`;
  const firstName = userProfile?.fullName?.split(' ')[0] || 'Team Member';

  return (
    <div className="animation-fade-in dashboard-page">
      <div className="dashboard-welcome" style={{ marginBottom: '30px', display: 'flex', alignItems: 'center', gap: '15px' }}>
        <img src={userProfile?.photoURL || defaultAvatar} alt="Profile" style={{ width: '50px', height: '50px', borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--brand-teal)', boxShadow: '0 4px 10px rgba(0,0,0,0.3)' }} />
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h1 style={{ margin: '0 0 5px 0', fontSize: '28px' }}>Welcome back, {firstName}.</h1>
            <span style={{ padding: '4px 12px', borderRadius: '12px', fontSize: '12px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px', background: isAdmin ? 'rgba(16,185,129,0.2)' : 'rgba(59,130,246,0.2)', color: isAdmin ? '#10b981' : '#3b82f6' }}>
              {isAdmin ? <ShieldCheck size={14} /> : <User size={14} />} {isAdmin ? 'Admin' : 'Handler'}
            </span>
          </div>
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>EduFile Consultancy Command Center is ready.</p>
        </div>
      </div>

      <div className="dashboard-quick-actions" style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', marginBottom: '10px' }}>
        <button className="btn" style={{ display: 'flex', alignItems: 'center', gap: '8px' }} onClick={() => setActiveTab('crm')}><Plus size={18}/> New Client File</button>
        <button className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }} onClick={() => setActiveTab('docs')}><FolderOpen size={18}/> Docs Tracker</button>
        <button className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }} onClick={() => setActiveTab('invoice')}><Receipt size={18}/> Generate Invoice</button>
        <button className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }} onClick={() => setActiveTab('checklist')}><CheckSquare size={18}/> Run Checklist</button>
      </div>
      
      <div className="dashboard-section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '30px', marginBottom: '15px', flexWrap: 'wrap', gap: '15px' }}>
        <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}><BarChart3 size={20} color="var(--brand-teal)"/> Performance Overview</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 'bold' }}>FILTER BY MONTH:</span>
          <input type="month" className="crm-input" value={dashMonth} onChange={e => setDashMonth(e.target.value)} style={{ width: 'auto', padding: '8px 12px', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal)', fontWeight: 'bold' }} />
        </div>
      </div>

      <div className="finance-grid">
        <div className="profit-display"><span>Active Clients</span><div className="profit-amount">{kpis.activeClients}</div><div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '5px' }}>Excludes archived/completed</div></div>
        <div className="profit-display"><span>Pending Invoices</span><div className="profit-amount">{kpis.pendingInvoices}</div><div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '5px' }}>Total un-cleared active payments</div></div>
        <div className="profit-display"><span>Action Items</span><div className="profit-amount" style={{ color: Number(kpis.actionItems) > 0 ? '#f59e0b' : 'inherit' }}>{kpis.actionItems}</div><div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '5px' }}>Active deadlines within 3 days</div></div>
        {isAdmin && (
          <div className="profit-display" style={{ borderColor: 'rgba(20,184,166,0.3)', background: 'rgba(20,184,166,0.05)' }}>
            <span style={{ color: 'var(--brand-teal)' }}>Monthly Net Profit</span>
            <div className="profit-amount" style={{ color: 'var(--brand-teal)' }}>{kpis.monthlyProfit}</div>
            <div style={{ fontSize: '11px', color: 'var(--brand-teal)', marginTop: '5px', opacity: 0.8 }}>For <strong>{dashMonth}</strong> completed intakes</div>
          </div>
        )}
      </div>
      
      <div className="crm-grid-2" style={{ marginTop: '30px' }}>
        <div className="crm-card dashboard-cal-container">
          <div className="crm-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><CalendarDays size={20}/> Delivery Calendar</div>
          <Flatpickr 
            options={{ 
              inline: true, 
              onDayCreate: (dObj, dStr, fp, dayElem) => { 
                const y = dayElem.dateObj.getFullYear(); const m = String(dayElem.dateObj.getMonth() + 1).padStart(2, '0'); const d = String(dayElem.dateObj.getDate()).padStart(2, '0'); 
                const dateString = `${y}-${m}-${d}`; const count = deadlineCounts[dateString]; 
                if (count === 1) dayElem.classList.add("slot-green"); else if (count === 2) dayElem.classList.add("slot-yellow"); else if (count >= 3) dayElem.classList.add("slot-red"); 
              } 
            }} onChange={handleDateChange} 
          />
        </div>
        <div className="crm-card">
          <div className="crm-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Pin size={20}/> Deadline Tracker</div>
          <div style={{ padding: '20px', background: 'var(--bg-deep)', borderRadius: '8px', minHeight: '300px' }}>
            {selectedDeadlineDate ? (
              selectedDeadlineClients.length > 0 ? (
                <>
                  <h4 style={{ color: 'var(--brand-teal)', marginTop: 0, textAlign: 'center', marginBottom: '15px' }}>Deadlines for {selectedDeadlineDate}</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '350px', overflowY: 'auto' }}>
                    {selectedDeadlineClients.map((client, idx) => (
                      <div key={idx} style={{ padding: '12px 15px', background: 'rgba(255,255,255,0.05)', borderRadius: '6px', borderLeft: '3px solid var(--brand-teal)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ color: 'var(--text-main)', fontWeight: 'bold', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}><User size={14} color="var(--brand-teal)"/> {client.name}</div>
                        {client.displayId && (<div style={{ color: 'var(--text-muted)', fontSize: '11px', paddingLeft: '20px' }}>ID: {client.displayId}</div>)}
                      </div>
                    ))}
                  </div>
                </>
              ) : (<div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '50px' }}>No active deadlines recorded for {selectedDeadlineDate}.</div>)
            ) : (<div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '50px' }}>Select a date on the calendar to view active clients.</div>)}
          </div>
        </div>
      </div>

      <div className="crm-card" style={{ marginTop: '40px', background: 'linear-gradient(135deg, #0f172a, #1e293b)', border: '1px dashed var(--brand-teal)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px' }}>
        <div>
          <h1 style={{ margin: 0, color: 'var(--brand-teal)', fontSize: '22px', display: 'flex', alignItems: 'center', gap: '8px' }}><FileSpreadsheet size={24}/> CLIENT DOCUMENT STATUS</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: '5px 0 0 0' }}>Log into your Office Gmail to access the live Google Sheet tracker.</p>
        </div>
        <button className="btn" style={{ padding: '15px 25px', fontSize: '1.1rem', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '8px' }} onClick={() => setIsSheetModalOpen(true)}>
          <ExternalLink size={20}/> Open Live Sheet
        </button>
      </div>

      {isSheetModalOpen && (
        <div className="animation-fade-in dashboard-sheet-modal" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'var(--bg-deep)', zIndex: 9999, display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '15px 25px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-panel)', borderBottom: '1px solid var(--border-color)', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
            <h2 style={{ margin: 0, color: 'var(--brand-teal)', fontSize: '18px', display: 'flex', alignItems: 'center', gap: '10px' }}><FileSpreadsheet size={20}/> Client Document Status Tracker</h2>
            <button onClick={() => setIsSheetModalOpen(false)} style={{ background: '#ef4444', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '14px', transition: '0.2s', boxShadow: '0 2px 4px rgba(239,68,68,0.3)', display: 'flex', alignItems: 'center', gap: '6px' }} onMouseOver={(e) => e.target.style.background = '#dc2626'} onMouseOut={(e) => e.target.style.background = '#ef4444'}>
              <X size={16}/> Close Sheet
            </button>
          </div>
          <div style={{ flex: 1, width: '100%', background: 'white' }}>
            <iframe title="Edufile Google Sheet" src="https://docs.google.com/spreadsheets/d/1zwKBQ7UKZSfc9-Dgs1DDnwW8YUQRAldH/edit?gid=1481033095&rm=minimal" style={{ width: '100%', height: '100%', border: 'none', display: 'block' }} allow="clipboard-read; clipboard-write" />
          </div>
        </div>
      )}
    </div>
  );
}