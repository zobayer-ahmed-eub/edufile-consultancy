import React, { useState, useEffect } from 'react';
import { collection, doc, setDoc, updateDoc, onSnapshot } from 'firebase/firestore'; // 💡 onSnapshot added
import { db } from '../firebase';
import { Settings, Users, Briefcase, Landmark, Save, Plus, Trash2, ShieldCheck, User, Building2 } from 'lucide-react';

export default function AdminSettings({ isAdmin }) {
  const [activeTab, setActiveTab] = useState('employees');
  const [notification, setNotification] = useState({ msg: '', type: '' });
  const [isSaving, setIsSaving] = useState(false);

  const [employees, setEmployees] = useState([]);
  const [services, setServices] = useState([]);
  const [banks, setBanks] = useState([]);

  const defaultServices = [
    { name: "CA", raw: 4500, asking: 7000 },
    { name: "FA", raw: 2000, asking: 5000 },
    { name: "BA", raw: 5000, asking: 7000 },
    { name: "Partnership", raw: 1000, asking: 2000 },
    { name: "Source of Fund", raw: 2000, asking: 4000 },
    { name: "Deed Summary", raw: 300, asking: 500 },
    { name: "ITR-2 Years", raw: 7000, asking: 10000 },
    { name: "Rental", raw: 350, asking: 700 },
    { name: "Warehouse", raw: 1000, asking: 1500 },
    { name: "Pond Lease", raw: 1000, asking: 1500 },
    { name: "Agri Income", raw: 1000, asking: 1500 },
    { name: "TL Translate", raw: 150, asking: 200 },
    { name: "NID Translate", raw: 150, asking: 200 }
  ];

  const defaultBankProfiles = [
    { 
      label: "Abroad: Zobayer's BRAC", 
      accName: "ZOBAYER AHMED", 
      accNum: "1056350030001", 
      bank: "BRAC Bank PLC", 
      branch: "MIRPUR SECTION-1 BRANCH", 
      routing: "060261997", 
      swift: "BRAKBDDH" 
    },
    { 
      label: "Abroad: Hridoy's BRAC", 
      accName: "HRIDOY POLLAB DAS", 
      accNum: "1075507050001", 
      bank: "BRAC Bank PLC", 
      branch: "UTTARA JASHIM UDDIN AV BR", 
      routing: "060260385", 
      swift: "BRAKBDDH" 
    },
    { 
      label: "Bangladesh: City Bank", 
      accName: "EDUFILE CONSULTANCY", 
      accNum: "1325163480001", 
      bank: "City Bank", 
      branch: "UTTARA SUB BRANCH (DHAKA)", 
      routing: "225264634", 
      swift: "" 
    }
  ];

  const showNotify = (msg, type = 'success') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification({ msg: '', type: '' }), 4000);
  };

  // 💡 FIXED: Now uses Real-time listeners to sync across all tabs instantly!
  useEffect(() => {
    if (!isAdmin) return;

    const unsubEmp = onSnapshot(collection(db, 'employees'), (snap) => {
      const empData = [];
      snap.forEach(docSnap => empData.push({ id: docSnap.id, ...docSnap.data() }));
      setEmployees(empData);
    });

    const unsubSettings = onSnapshot(doc(db, 'settings', 'general'), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setServices(data.services && data.services.length > 0 ? data.services : defaultServices);
        setBanks(data.banks && data.banks.length > 0 ? data.banks : defaultBankProfiles);
      } else {
        setServices(defaultServices);
        setBanks(defaultBankProfiles);
      }
    });

    return () => {
      unsubEmp();
      unsubSettings();
    };
  }, [isAdmin]);

  const handleRoleChange = async (empId, newRole) => {
    try {
      await updateDoc(doc(db, "employees", empId), { role: newRole });
      showNotify(`Employee role updated to ${newRole === 'admin' ? 'Administrator' : 'Handler'}.`);
    } catch (e) {
      showNotify("Failed to update role.", "error");
    }
  };

  const handleSaveSettings = async () => {
    setIsSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'general'), { services, banks }, { merge: true });
      showNotify("Global settings saved and synchronized successfully!");
    } catch (e) {
      showNotify("Failed to save settings.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  if (!isAdmin) {
    return (
      <div style={{ padding: '50px', textAlign: 'center', color: '#ef4444' }}>
        <h2>Access Denied</h2>
        <p>You do not have Administrator privileges.</p>
      </div>
    );
  }

  return (
    <div className="animation-fade-in admin-settings-page" style={{ padding: '20px', width: '100%', boxSizing: 'border-box' }}>
      {notification.msg && (
        <div className={`app-notify notify-${notification.type}`} style={{ display: 'block' }}>{notification.msg}</div>
      )}

      <div className="admin-settings-hero" style={{ background: 'var(--bg-panel)', padding: '25px', borderRadius: '12px', border: '1px solid var(--border-color)', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '15px' }}>
        <div style={{ background: 'rgba(59,130,246,0.1)', color: '#3b82f6', padding: '15px', borderRadius: '10px' }}>
          <Settings size={28} />
        </div>
        <div>
          <h1 style={{ margin: '0 0 5px 0', fontSize: '22px', color: 'var(--text-main)' }}>Global Admin Settings</h1>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '14px' }}>
            Manage employee roles, pricing definitions, and banking profiles in real-time.
          </p>
        </div>
      </div>

      <div className="admin-settings-tabs" style={{ display: 'flex', gap: '15px', marginBottom: '25px', flexWrap: 'wrap' }}>
        <button 
          style={{ 
            padding: '12px 20px', borderRadius: '8px', border: 'none', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', 
            background: activeTab === 'employees' ? 'var(--brand-teal)' : 'rgba(255,255,255,0.05)', 
            color: activeTab === 'employees' ? '#fff' : 'var(--text-muted)' 
          }} 
          onClick={() => setActiveTab('employees')}
        >
          <Users size={18}/> Employees & Roles
          <span style={{ background: activeTab === 'employees' ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.1)', padding: '2px 8px', borderRadius: '12px', fontSize: '12px' }}>
            {employees.length}
          </span>
        </button>

        <button 
          style={{ 
            padding: '12px 20px', borderRadius: '8px', border: 'none', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', 
            background: activeTab === 'services' ? 'var(--brand-teal)' : 'rgba(255,255,255,0.05)', 
            color: activeTab === 'services' ? '#fff' : 'var(--text-muted)' 
          }} 
          onClick={() => setActiveTab('services')}
        >
          <Briefcase size={18}/> Pricing & Services
          <span style={{ background: activeTab === 'services' ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.1)', padding: '2px 8px', borderRadius: '12px', fontSize: '12px' }}>
            {services.length}
          </span>
        </button>

        <button 
          style={{ 
            padding: '12px 20px', borderRadius: '8px', border: 'none', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', 
            background: activeTab === 'banks' ? 'var(--brand-teal)' : 'rgba(255,255,255,0.05)', 
            color: activeTab === 'banks' ? '#fff' : 'var(--text-muted)' 
          }} 
          onClick={() => setActiveTab('banks')}
        >
          <Landmark size={18}/> Bank Profiles
          <span style={{ background: activeTab === 'banks' ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.1)', padding: '2px 8px', borderRadius: '12px', fontSize: '12px' }}>
            {banks.length}
          </span>
        </button>
      </div>

      <div style={{ background: 'var(--bg-panel)', borderRadius: '12px', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
        
        {activeTab === 'employees' && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: '800px', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead style={{ fontSize: '12px', textTransform: 'uppercase', color: 'var(--text-muted)', background: 'rgba(0,0,0,0.2)' }}>
                <tr>
                  <th style={{ padding: '15px' }}>Employee Name</th>
                  <th style={{ padding: '15px' }}>Designation</th>
                  <th style={{ padding: '15px' }}>Contact Info</th>
                  <th style={{ padding: '15px' }}>System Role</th>
                </tr>
              </thead>
              <tbody>
                {employees.map(emp => (
                  <tr key={emp.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <td style={{ padding: '15px', fontWeight: 'bold', color: 'var(--text-main)' }}>{emp.fullName}</td>
                    <td style={{ padding: '15px', color: 'var(--text-muted)' }}>{emp.designation}</td>
                    <td style={{ padding: '15px', fontSize: '13px' }}>
                      <div style={{ color: 'var(--text-main)' }}>{emp.email}</div>
                      <div style={{ color: 'var(--text-muted)' }}>{emp.phone}</div>
                    </td>
                    <td style={{ padding: '15px' }}>
                      <select 
                        value={emp.role} 
                        onChange={(e) => handleRoleChange(emp.id, e.target.value)}
                        style={{ 
                          width: '160px', 
                          padding: '10px 12px',
                          borderRadius: '8px',
                          background: emp.role === 'admin' ? 'rgba(16,185,129,0.15)' : 'rgba(15,23,42,0.8)', 
                          color: emp.role === 'admin' ? '#10b981' : '#ffffff', 
                          border: emp.role === 'admin' ? '1px solid rgba(16,185,129,0.4)' : '1px solid var(--border-color)', 
                          fontWeight: 'bold',
                          cursor: 'pointer',
                          outline: 'none'
                        }}
                      >
                        <option value="handler" style={{ backgroundColor: '#0f172a', color: '#ffffff', padding: '8px' }}>
                          👤 Handler
                        </option>
                        <option value="admin" style={{ backgroundColor: '#0f172a', color: '#10b981', fontWeight: 'bold', padding: '8px' }}>
                          🛡️ Administrator
                        </option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'services' && (
          <div style={{ padding: '25px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
              <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                Define core services and pricing. Changes here update across the CRM and Invoice Generator.
              </p>
              <div style={{ background: 'rgba(20,184,166,0.1)', color: 'var(--brand-teal)', padding: '6px 14px', borderRadius: '8px', fontSize: '13px', fontWeight: 'bold' }}>
                Total Services: {services.length}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
              {services.map((srv, idx) => (
                <div key={idx} className="admin-service-row" style={{ display: 'flex', gap: '15px', alignItems: 'center', background: 'var(--bg-deep)', padding: '12px 15px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                  <input type="text" className="crm-input" style={{ flex: 2 }} placeholder="Service Name" value={srv.name} onChange={e => { const n = [...services]; n[idx].name = e.target.value; setServices(n); }} />
                  <input type="number" className="crm-input" style={{ flex: 1 }} placeholder="Raw Cost" value={srv.raw} onChange={e => { const n = [...services]; n[idx].raw = Number(e.target.value); setServices(n); }} />
                  <input type="number" className="crm-input" style={{ flex: 1 }} placeholder="Asking Price" value={srv.asking} onChange={e => { const n = [...services]; n[idx].asking = Number(e.target.value); setServices(n); }} />
                  <button className="btn btn-danger" style={{ padding: '10px 14px' }} onClick={() => setServices(services.filter((_, i) => i !== idx))} title="Delete Service">
                    <Trash2 size={16}/>
                  </button>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <button className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => setServices([...services, { name: '', raw: 0, asking: 0 }])}>
                <Plus size={16}/> Add New Service
              </button>
              <button className="btn" style={{ background: '#10b981', borderColor: '#10b981', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={handleSaveSettings} disabled={isSaving}>
                <Save size={16}/> {isSaving ? 'Saving...' : 'Save Service Changes'}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'banks' && (
          <div style={{ padding: '25px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(20, 184, 166, 0.05)', padding: '15px 20px', borderRadius: '10px', border: '1px solid rgba(20, 184, 166, 0.2)', marginBottom: '25px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ margin: '0 0 4px 0', fontSize: '16px', color: 'var(--brand-teal)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Building2 size={18}/> Configured Bank Profiles
                </h3>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
                  These accounts appear in the Invoice Generator's "Quick Fill" dropdown for fast billing.
                </p>
              </div>
              <div style={{ fontSize: '20px', fontWeight: 'bold', color: 'var(--brand-teal)' }}>
                {banks.length} <span style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 'normal' }}>Profiles Active</span>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px', marginBottom: '25px' }}>
              {banks.map((bank, idx) => (
                <div key={idx} style={{ padding: '20px', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', background: 'var(--bg-deep)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', flexWrap: 'wrap', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '250px' }}>
                      <span style={{ background: 'var(--brand-teal)', color: '#0f172a', fontWeight: 'bold', fontSize: '12px', padding: '4px 8px', borderRadius: '6px' }}>
                        #{idx + 1}
                      </span>
                      <input 
                        type="text" 
                        className="crm-input" 
                        style={{ fontWeight: 'bold', color: 'var(--brand-teal)', borderColor: 'var(--brand-teal)', width: '100%', maxWidth: '320px' }} 
                        placeholder="Label (e.g. Bangladesh: City Bank)" 
                        value={bank.label} 
                        onChange={e => { const n = [...banks]; n[idx].label = e.target.value; setBanks(n); }} 
                      />
                    </div>
                    <button className="btn btn-danger" style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px' }} onClick={() => setBanks(banks.filter((_, i) => i !== idx))}>
                      <Trash2 size={14}/> Remove Profile
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '15px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 'bold' }}>Account Name</label>
                      <input type="text" className="crm-input" value={bank.accName} onChange={e => { const n = [...banks]; n[idx].accName = e.target.value; setBanks(n); }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 'bold' }}>Account Number</label>
                      <input type="text" className="crm-input" value={bank.accNum} onChange={e => { const n = [...banks]; n[idx].accNum = e.target.value; setBanks(n); }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 'bold' }}>Bank Name</label>
                      <input type="text" className="crm-input" value={bank.bank} onChange={e => { const n = [...banks]; n[idx].bank = e.target.value; setBanks(n); }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 'bold' }}>Branch Name</label>
                      <input type="text" className="crm-input" value={bank.branch} onChange={e => { const n = [...banks]; n[idx].branch = e.target.value; setBanks(n); }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 'bold' }}>Routing Number</label>
                      <input type="text" className="crm-input" value={bank.routing} onChange={e => { const n = [...banks]; n[idx].routing = e.target.value; setBanks(n); }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 'bold' }}>SWIFT Code</label>
                      <input type="text" className="crm-input" value={bank.swift} onChange={e => { const n = [...banks]; n[idx].swift = e.target.value; setBanks(n); }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <button 
                className="btn btn-secondary" 
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                onClick={() => setBanks([...banks, { label: 'New Bank Profile', accName: '', accNum: '', bank: '', branch: '', routing: '', swift: '' }])}
              >
                <Plus size={16}/> Add New Bank Profile
              </button>
              <button 
                className="btn" 
                style={{ background: '#10b981', borderColor: '#10b981', display: 'flex', alignItems: 'center', gap: '6px' }} 
                onClick={handleSaveSettings} 
                disabled={isSaving}
              >
                <Save size={16}/> {isSaving ? 'Saving...' : 'Save Bank Profiles'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}