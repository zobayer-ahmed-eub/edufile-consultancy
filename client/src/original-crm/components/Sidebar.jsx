import React, { useEffect } from 'react';
import logo from '../assets/logo.jpg';

import {
  LayoutDashboard,
  Users,
  FileText,
  CheckSquare,
  FolderOpen,
  Settings,
  LogOut,
  Globe2,
  X
} from 'lucide-react';

export default function Sidebar({
  activeTab,
  setActiveTab,
  onLogout,
  isAdmin,
  isCollapsed = false,
  isMobileOpen = false,
  onMobileClose
}) {
  useEffect(() => {
    const handleTabSwitch = (e) => {
      if (e.detail) {
        setActiveTab(e.detail);
        if (window.innerWidth <= 900 && onMobileClose) onMobileClose();
      }
    };

    window.addEventListener('switch-tab', handleTabSwitch);
    return () => window.removeEventListener('switch-tab', handleTabSwitch);
  }, [setActiveTab, onMobileClose]);

  const chooseTab = (tab) => {
    setActiveTab(tab);
    if (window.innerWidth <= 900 && onMobileClose) onMobileClose();
  };

  const handleSecureLogout = () => {
    localStorage.clear();
    sessionStorage.clear();

    if (onLogout) onLogout();
    else console.warn('onLogout prop is missing in Sidebar!');
  };

  const showLabels = !isCollapsed || isMobileOpen;

  const iconStyle = {
    margin: showLabels ? '0' : '0 auto',
    flexShrink: 0
  };

  return (
    <aside
      className={`sidebar ${isCollapsed ? 'collapsed' : ''} ${isMobileOpen ? 'mobile-open' : ''}`}
      id="app-sidebar"
      aria-label="CRM navigation"
    >

      <button
        type="button"
        className="sidebar-mobile-close"
        onClick={onMobileClose}
        aria-label="Close menu"
      >
        <X size={20} />
      </button>

      <div className="brand-area sidebar-brand">
        <img src={logo} alt="EduFile Consultancy" />
      </div>

      {isCollapsed && (
        <div className="sidebar-mini-brand">
          <h2>EF</h2>
        </div>
      )}

      <div className="menu-container">
        <button type="button" className={`menu-item ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => chooseTab('dashboard')} title="Dashboard">
          <LayoutDashboard size={20} style={iconStyle} />
          {showLabels && <span className="menu-text">Dashboard</span>}
        </button>

        <button type="button" className={`menu-item ${activeTab === 'crm' ? 'active' : ''}`} onClick={() => chooseTab('crm')} title="Smart CRM">
          <Users size={20} style={iconStyle} />
          {showLabels && <span className="menu-text">Smart CRM</span>}
        </button>

        <button type="button" id="nav-invoice" className={`menu-item ${activeTab === 'invoice' ? 'active' : ''}`} onClick={() => chooseTab('invoice')} title="Invoice Generator">
          <FileText size={20} style={iconStyle} />
          {showLabels && <span className="menu-text">Invoice Gen</span>}
        </button>

        <button type="button" className={`menu-item ${activeTab === 'checklist' ? 'active' : ''}`} onClick={() => chooseTab('checklist')} title="Document Checklist">
          <CheckSquare size={20} style={iconStyle} />
          {showLabels && <span className="menu-text">Doc Checklist</span>}
        </button>

        <button type="button" className={`menu-item ${activeTab === 'docs' ? 'active' : ''}`} onClick={() => chooseTab('docs')} title="Docs Tracker">
          <FolderOpen size={20} style={iconStyle} />
          {showLabels && <span className="menu-text">Docs Tracker</span>}
        </button>

        <button type="button" className="menu-item" onClick={() => { window.location.assign('/'); }} title="Open Website">
          <Globe2 size={20} style={iconStyle} />
          {showLabels && <span className="menu-text">Public Website</span>}
        </button>

        {isAdmin && (
          <button type="button" className={`menu-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => chooseTab('settings')} title="Admin Settings">
            <Settings size={20} style={iconStyle} />
            {showLabels && <span className="menu-text">Admin Settings</span>}
          </button>
        )}

        <button type="button" className="menu-item logout-btn" onClick={handleSecureLogout} title="Secure Logout">
          <LogOut size={20} style={iconStyle} />
          {showLabels && <span className="menu-text">Secure Logout</span>}
        </button>
      </div>
    </aside>
  );
}
