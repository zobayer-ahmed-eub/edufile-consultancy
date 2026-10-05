import React, { useEffect } from 'react';
import logo from '../assets/logo.jpg';

// 💡 IMPORTING LUCIDE ICONS FOR SIDEBAR
import { LayoutDashboard, Users, FileText, CheckSquare, FolderOpen, Settings, LogOut, ChevronLeft, Menu, Globe2 } from 'lucide-react';

export default function Sidebar({ activeTab, setActiveTab, onLogout, isAdmin, isCollapsed = false, onToggle, onNavigate }) {

  useEffect(() => {
    const handleTabSwitch = (e) => {
      if (e.detail) {
        setActiveTab(e.detail);
        if (window.innerWidth <= 900) onNavigate?.();
      }
    };
    window.addEventListener('switch-tab', handleTabSwitch);
    return () => window.removeEventListener('switch-tab', handleTabSwitch);
  }, [setActiveTab, onNavigate]);

  const handleSecureLogout = () => {
    localStorage.clear();
    sessionStorage.clear();
    if (onLogout) {
      onLogout();
    } else {
      console.warn("onLogout prop is missing in Sidebar!");
    }
  };

  return (
    <div 
      className={`sidebar ${isCollapsed ? 'collapsed' : ''}`} 
      id="app-sidebar"
      style={{ 
        position: 'relative', 
        transition: 'width 0.3s ease',
        width: isCollapsed ? '80px' : '260px' 
      }}
    >
      
      {/* Toggle Button */}
      <button 
        onClick={() => onToggle?.()}
        style={{ 
          position: 'absolute', top: '25px', right: '-15px', zIndex: 100, 
          background: 'var(--brand-teal)', color: '#fff', border: 'none', 
          borderRadius: '50%', width: '30px', height: '30px', cursor: 'pointer', 
          display: 'flex', alignItems: 'center', justifyContent: 'center', 
          boxShadow: '0 2px 5px rgba(0,0,0,0.3)', transition: 'background 0.2s'
        }}
      >
        {isCollapsed ? <Menu size={16} /> : <ChevronLeft size={16} />}
      </button>

      {/* BRANDING AREA */}
      <div className="brand-area" style={{ 
        width: '100%', height: isCollapsed ? '0' : '160px', padding: '0', 
        borderBottom: '1px solid var(--border-color)', marginBottom: '20px',
        display: isCollapsed ? 'none' : 'block', overflow: 'hidden', backgroundColor: '#fff' 
      }}>
        <img src={logo} alt="EduFile Consultancy" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center' }} />
      </div>

      {isCollapsed && (
        <div style={{ textAlign: 'center', padding: '15px 0', borderBottom: '1px solid var(--border-color)', marginBottom: '20px' }}>
           <h2 style={{ margin: 0, color: 'var(--brand-teal)', fontSize: '1.2rem', fontWeight: '900' }}>EF</h2>
        </div>
      )}
      
      <div className="menu-container" style={{ padding: isCollapsed ? '0 10px' : '0 15px', flexGrow: 1, display: 'flex', flexDirection: 'column', gap: '5px' }}>
        
        <div className={`menu-item ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => { setActiveTab('dashboard'); onNavigate?.(); }} title="Dashboard">
          <LayoutDashboard size={20} style={{ margin: isCollapsed ? '0 auto' : '0' }} />
          {!isCollapsed && <span className="menu-text">Dashboard</span>}
        </div>
        
        <div className={`menu-item ${activeTab === 'crm' ? 'active' : ''}`} onClick={() => { setActiveTab('crm'); onNavigate?.(); }} title="Smart CRM">
          <Users size={20} style={{ margin: isCollapsed ? '0 auto' : '0' }} />
          {!isCollapsed && <span className="menu-text">Smart CRM</span>}
        </div>
        
        <div id="nav-invoice" className={`menu-item ${activeTab === 'invoice' ? 'active' : ''}`} onClick={() => { setActiveTab('invoice'); onNavigate?.(); }} title="Invoice Gen">
          <FileText size={20} style={{ margin: isCollapsed ? '0 auto' : '0' }} />
          {!isCollapsed && <span className="menu-text">Invoice Gen</span>}
        </div>
        
        <div className={`menu-item ${activeTab === 'checklist' ? 'active' : ''}`} onClick={() => { setActiveTab('checklist'); onNavigate?.(); }} title="Doc Checklist">
          <CheckSquare size={20} style={{ margin: isCollapsed ? '0 auto' : '0' }} />
          {!isCollapsed && <span className="menu-text">Doc Checklist</span>}
        </div>

        <div className={`menu-item ${activeTab === 'docs' ? 'active' : ''}`} onClick={() => { setActiveTab('docs'); onNavigate?.(); }} title="Docs Tracker">
          <FolderOpen size={20} style={{ margin: isCollapsed ? '0 auto' : '0' }} />
          {!isCollapsed && <span className="menu-text">Docs Tracker</span>}
        </div>
        
        <div className="menu-item" onClick={() => { window.location.href = '/' }} title="Open Website">
          <Globe2 size={20} style={{ margin: isCollapsed ? '0 auto' : '0' }} />
          {!isCollapsed && <span className="menu-text">Public Website</span>}
        </div>

        {/* 💡 NEW: Admin Settings Tab (Only visible to Admins) */}
        {isAdmin && (
          <div className={`menu-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => { setActiveTab('settings'); onNavigate?.(); }} title="Admin Settings">
            <Settings size={20} style={{ margin: isCollapsed ? '0 auto' : '0' }} />
            {!isCollapsed && <span className="menu-text">Admin Settings</span>}
          </div>
        )}
        
        <div className="menu-item logout-btn" onClick={handleSecureLogout} style={{ marginTop: 'auto', marginBottom: '20px' }} title="Secure Logout">
          <LogOut size={20} style={{ margin: isCollapsed ? '0 auto' : '0' }} />
          {!isCollapsed && <span className="menu-text">Secure Logout</span>}
        </div>

      </div>
    </div>
  );
}