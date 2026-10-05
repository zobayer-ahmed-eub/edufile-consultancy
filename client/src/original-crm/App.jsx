import React, { useState, useEffect, useRef } from 'react'
import { onAuthStateChanged, signOut, updateProfile } from 'firebase/auth' 
import { collection, getDocs, doc, getDoc, setDoc } from 'firebase/firestore'
import { auth, db } from './firebase'

import Sidebar from './components/Sidebar'
import Dashboard from './components/Dashboard'
import CrmView from './components/CrmView'
import InvoiceView from './components/InvoiceView'
import Checklist from './components/Checklist'
import Login from './components/Login'
import DocsTracker from './components/DocsTracker'
import AdminSettings from './components/AdminSettings'
import './assets/main.css'
import './assets/responsive.css'

import { Menu, Search, X } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [user, setUser] = useState(null)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true)
  
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [isSearching, setIsSearching] = useState(false)
  
  const searchTimeoutRef = useRef(null); 

  const [networkStatus, setNetworkStatus] = useState(navigator.onLine ? 'online' : 'offline');

  useEffect(() => () => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
  }, []);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 900) setIsMobileSidebarOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsMobileSidebarOpen(false);
    };

    if (isMobileSidebarOpen) {
      document.body.classList.add('crm-mobile-menu-open');
      window.addEventListener('keydown', handleKeyDown);
    } else {
      document.body.classList.remove('crm-mobile-menu-open');
    }

    return () => {
      document.body.classList.remove('crm-mobile-menu-open');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileSidebarOpen]);

  useEffect(() => {
    if (window.innerWidth <= 900) setIsMobileSidebarOpen(false);
  }, [activeTab]);

  useEffect(() => {
    const main = document.querySelector('.main-content');
    if (main) main.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [activeTab]);

  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    fullName: '', designation: '', phone: '', email: '', role: '', photoURL: ''
  });
  
  const fileInputRef = useRef(null);

  useEffect(() => {
    const handleOnline = () => {
      setNetworkStatus('reconnecting');
      setTimeout(() => setNetworkStatus('online'), 2500); 
    };
    const handleOffline = () => {
      setNetworkStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      
      if (currentUser) {
        try {
          const userDoc = await getDoc(doc(db, "employees", currentUser.uid));
          if (userDoc.exists()) {
            const data = userDoc.data();
            setProfileForm({
              fullName: data.fullName || currentUser.displayName || '',
              designation: data.designation || '',
              phone: data.phone || '',
              email: data.email || currentUser.email || '',
              role: data.role || 'handler',
              photoURL: data.photoURL || '' 
            });
          } else {
            setProfileForm(prev => ({ ...prev, fullName: currentUser.displayName, email: currentUser.email, role: 'handler' }));
          }
        } catch (error) {
          console.error("Error fetching profile:", error);
        }
      }
      setIsCheckingAuth(false);
    })
    return () => unsubscribe()
  }, [])

  const handleLogout = async () => {
    try { await signOut(auth); } catch (error) { console.error("Error logging out:", error); }
  };

  const handleGlobalSearch = (queryText) => {
    setSearchQuery(queryText);
    
    if (queryText.trim().length < 2) { 
      setSearchResults([]); 
      setIsSearching(false);
      return; 
    }
    
    setIsSearching(true);

    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const clientsSnap = await getDocs(collection(db, 'clients'));
        const checklistsSnap = await getDocs(collection(db, 'checklists'));
        const uniqueClients = new Map();
        const q = queryText.toLowerCase();

        clientsSnap.forEach(doc => {
          const data = doc.data();
          const nameMatch = data.clientName?.toLowerCase().includes(q);
          const phoneMatch = data.contactNumber?.includes(queryText);
          const idMatch = data.displayId?.toLowerCase().includes(q);

          if (nameMatch || phoneMatch || idMatch) {
            uniqueClients.set(doc.id, { 
              id: doc.id,
              displayId: data.displayId || '',
              name: data.clientName, 
              phone: data.contactNumber || 'CRM Record', 
              inCrm: true, 
              inDocs: false 
            });
          }
        });

        checklistsSnap.forEach(doc => {
          const data = doc.data();
          if (data.clientName?.toLowerCase().includes(q)) {
            let foundKey = null;
            uniqueClients.forEach((val, key) => {
              if (val.name.toLowerCase() === data.clientName.toLowerCase()) foundKey = key;
            });

            if (foundKey) {
              const existing = uniqueClients.get(foundKey); 
              existing.inDocs = true; 
              uniqueClients.set(foundKey, existing);
            } else {
              uniqueClients.set(doc.id, { 
                id: doc.id,
                displayId: '',
                name: data.clientName, 
                phone: 'Docs Tracker Record', 
                inCrm: false, 
                inDocs: true 
              });
            }
          }
        });
        setSearchResults(Array.from(uniqueClients.values()));
      } catch (error) { 
        console.error("Search failed:", error); 
      } finally { 
        setIsSearching(false); 
      }
    }, 400); 
  }

  const handleSearchResultClick = (clientData, targetTab) => {
    setSearchQuery('');
    setSearchResults([]);
    setActiveTab(targetTab);

    const payload = targetTab === 'crm' ? clientData.id : clientData.name;
    localStorage.setItem('autoLoadClient', payload);

    // Components stay mounted while tabs change, so dispatch on the next frame
    // after the target view becomes active. Keep the payload briefly for any
    // async listener, then clean it up without monkey-patching Storage APIs.
    window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('client-search-triggered'));
      window.setTimeout(() => localStorage.removeItem('autoLoadClient'), 1200);
    });
  }

  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 150; const MAX_HEIGHT = 150;
          let width = img.width; let height = img.height;

          if (width > height) { if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH; } } 
          else { if (height > MAX_HEIGHT) { width *= MAX_HEIGHT / height; height = MAX_HEIGHT; } }

          canvas.width = width; canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const compressedBase64 = canvas.toDataURL('image/jpeg', 0.5);
          setProfileForm({ ...profileForm, photoURL: compressedBase64 });
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setIsSavingProfile(true);
    try {
      await setDoc(doc(db, "employees", user.uid), {
        fullName: profileForm.fullName.trim(),
        designation: profileForm.designation.trim(),
        phone: profileForm.phone.trim(),
        photoURL: profileForm.photoURL 
      }, { merge: true });

      await updateProfile(user, { displayName: profileForm.fullName.trim() });
      setIsProfileModalOpen(false);
    } catch (err) {
      console.error("Profile save failed:", err);
      alert("Failed to update profile settings.");
    } finally {
      setIsSavingProfile(false);
    }
  };

  if (isCheckingAuth) return <div style={{ height: '100vh', width: '100vw', backgroundColor: 'var(--bg-deep)' }}></div>
  if (!user) return <Login />

  const defaultAvatar = `https://ui-avatars.com/api/?name=${profileForm.fullName || user.displayName || 'User'}&background=14b8a6&color=fff&size=128`;
  const isAdmin = profileForm.role === 'admin';

  return (
    <div className="app-container">
      
      <style>
        {`
          @keyframes pulse {
            0% { transform: scale(0.95); opacity: 0.8; }
            50% { transform: scale(1.1); opacity: 1; }
            100% { transform: scale(0.95); opacity: 0.8; }
          }
        `}
      </style>

      <Sidebar 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
        isCollapsed={isSidebarCollapsed}
        isMobileOpen={isMobileSidebarOpen}
        onMobileClose={() => setIsMobileSidebarOpen(false)}
        onLogout={handleLogout} 
        isAdmin={isAdmin} 
      />

      {isMobileSidebarOpen && (
        <button
          type="button"
          className="mobile-sidebar-backdrop"
          aria-label="Close navigation menu"
          aria-hidden="true"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}
      
      <div className="main-layout">
        <div className="top-header">
          <div className="top-header-main" style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            <button
              type="button"
              aria-label={isMobileSidebarOpen ? 'Close CRM navigation' : 'Open CRM navigation'}
              aria-expanded={isMobileSidebarOpen}
              aria-controls="app-sidebar"
              onClick={() => {
                if (window.innerWidth <= 900) {
                  setIsMobileSidebarOpen((open) => !open);
                } else {
                  setIsSidebarCollapsed(!isSidebarCollapsed);
                }
              }}
              className={`crm-menu-trigger ${isMobileSidebarOpen ? 'menu-open' : ''}`}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '5px', borderRadius: '4px', transition: '0.2s', display: 'flex', alignItems: 'center' }}
            >
              {isMobileSidebarOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
            
            <div className="search-bar">
              <span className="search-icon" style={{ display: 'flex', alignItems: 'center' }}>
                <Search size={16} />
              </span>
              <input 
                type="text" 
                placeholder="Global Search: Clients, Numbers, IDs..." 
                value={searchQuery}
                onChange={(e) => handleGlobalSearch(e.target.value)}
              />
              
              {searchQuery.length >= 2 && (
                <div id="searchResultsDropdown" style={{ display: 'block', maxHeight: '400px', overflowY: 'auto' }}>
                  {isSearching ? (
                    <div style={{ padding: '12px', color: 'var(--text-muted)', textAlign: 'center' }}>Searching Database...</div>
                  ) : searchResults.length > 0 ? (
                    searchResults.map((item, idx) => (
                      <div 
                        key={idx} 
                        className="search-result-item" 
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 15px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}
                        onMouseOver={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
                        onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
                      >
                        <div 
                          className="search-result-main"
                          style={{ flex: 1, cursor: 'pointer' }}
                          onClick={() => handleSearchResultClick(item, item.inCrm ? 'crm' : 'checklist')}
                        >
                          <div style={{ fontWeight: 'bold', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {item.name}
                            {item.displayId && <span style={{ fontSize: '10px', background: 'rgba(20,184,166,0.2)', color: 'var(--brand-teal)', padding: '2px 6px', borderRadius: '4px' }}>{item.displayId}</span>}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{item.phone}</div>
                        </div>
                        
                        <div className="search-result-actions" style={{ display: 'flex', gap: '8px' }}>
                          {item.inCrm && (
                            <>
                              <button onClick={(e) => { e.stopPropagation(); handleSearchResultClick(item, 'crm'); }} style={{ fontSize: '11px', padding: '6px 12px', background: 'rgba(20,184,166,0.1)', color: 'var(--brand-teal)', border: '1px solid var(--brand-teal)', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }} title="Open in Smart CRM">CRM</button>
                              <button onClick={(e) => { e.stopPropagation(); handleSearchResultClick(item, 'docs'); }} style={{ fontSize: '11px', padding: '6px 12px', background: 'rgba(245,158,11,0.1)', color: '#f59e0b', border: '1px solid #f59e0b', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }} title="Open in Pipeline Tracker">Tracker</button>
                            </>
                          )}
                          {item.inDocs && (
                            <button onClick={(e) => { e.stopPropagation(); handleSearchResultClick(item, 'checklist'); }} style={{ fontSize: '11px', padding: '6px 12px', background: 'rgba(59,130,246,0.1)', color: '#3b82f6', border: '1px solid #3b82f6', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }} title="Open in Document Tracker">Docs</button>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ padding: '12px', color: 'var(--text-muted)', textAlign: 'center' }}>No matches found.</div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="header-controls">
            
            <div 
              className="network-badge"
              style={{
                display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 14px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold', transition: 'all 0.3s ease',
                background: networkStatus === 'online' ? 'rgba(16,185,129,0.1)' : networkStatus === 'offline' ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.1)',
                color: networkStatus === 'online' ? '#10b981' : networkStatus === 'offline' ? '#ef4444' : '#f59e0b',
                border: `1px solid ${networkStatus === 'online' ? 'rgba(16,185,129,0.3)' : networkStatus === 'offline' ? 'rgba(239,68,68,0.3)' : 'rgba(245,158,11,0.3)'}`
              }}
            >
              <div 
                style={{
                  width: '8px', height: '8px', borderRadius: '50%',
                  background: networkStatus === 'online' ? '#10b981' : networkStatus === 'offline' ? '#ef4444' : '#f59e0b',
                  boxShadow: `0 0 8px ${networkStatus === 'online' ? '#10b981' : networkStatus === 'offline' ? '#ef4444' : '#f59e0b'}`,
                  animation: networkStatus === 'reconnecting' ? 'pulse 1s infinite' : 'none'
                }}
              ></div>
              {networkStatus === 'online' ? 'System Online' : networkStatus === 'offline' ? 'System Offline' : 'Reconnecting...'}
            </div>
            
            <div 
              className="user-profile" 
              onClick={() => setIsProfileModalOpen(true)} 
              style={{ cursor: 'pointer', transition: 'opacity 0.2s', padding: '5px', borderRadius: '8px' }}
              onMouseOver={(e) => e.currentTarget.style.opacity = '0.8'}
              onMouseOut={(e) => e.currentTarget.style.opacity = '1'}
              title="Profile Settings"
            >
              <img src={profileForm.photoURL || defaultAvatar} alt="Avatar" style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--brand-teal)' }} />
              <span style={{ fontWeight: 'bold' }}>{profileForm.fullName || user.displayName || 'Team Member'}</span>
            </div>
          </div>
        </div>

        <div className="main-content">
          <div className={`app-view ${activeTab === 'dashboard' ? 'active-view' : ''}`} aria-hidden={activeTab !== 'dashboard'}>
            <Dashboard activeTab={activeTab} setActiveTab={setActiveTab} userProfile={profileForm} isAdmin={isAdmin} />
          </div>
          <div className={`app-view ${activeTab === 'crm' ? 'active-view' : ''}`} aria-hidden={activeTab !== 'crm'}>
            <CrmView />
          </div>
          
          {/* 💡 CRITICAL FIX FOR PDF EXPORT: Changed height to auto and minHeight to 100% */}
          <div className={`app-view ${activeTab === 'invoice' ? 'active-view' : ''}`} aria-hidden={activeTab !== 'invoice'}>
            <InvoiceView />
          </div>
          
          <div className={`app-view ${activeTab === 'checklist' ? 'active-view' : ''}`} aria-hidden={activeTab !== 'checklist'}>
            <Checklist />
          </div>
          <div className={`app-view ${activeTab === 'docs' ? 'active-view' : ''}`} aria-hidden={activeTab !== 'docs'}>
            <DocsTracker />
          </div>
          <div className={`app-view ${activeTab === 'settings' ? 'active-view' : ''}`} aria-hidden={activeTab !== 'settings'}>
            <AdminSettings isAdmin={isAdmin} />
          </div>
        </div>
      </div>

      {isProfileModalOpen && (
        <div className="crm-modal-backdrop" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999 }}>
          <div className="animation-fade-in crm-modal-panel profile-modal-panel" style={{ background: 'var(--bg-panel)', width: '100%', maxWidth: '450px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 25px 50px rgba(0,0,0,0.5)', overflow: 'hidden' }}>
            <div style={{ padding: '20px 25px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--text-main)' }}>Profile Settings</h2>
              <button onClick={() => setIsProfileModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}><X size={20}/></button>
            </div>
            
            <form className="profile-form" onSubmit={saveProfile} style={{ padding: '25px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '25px' }}>
                <div style={{ position: 'relative', width: '90px', height: '90px', borderRadius: '50%', cursor: 'pointer', overflow: 'hidden', border: '2px dashed var(--brand-teal)' }} onClick={() => fileInputRef.current.click()} title="Click to upload new photo">
                  <img src={profileForm.photoURL || defaultAvatar} alt="Upload" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'rgba(0,0,0,0.6)', color: 'white', fontSize: '10px', textAlign: 'center', padding: '4px 0' }}>Edit</div>
                </div>
                <input type="file" accept="image/jpeg, image/png, image/webp" ref={fileInputRef} style={{ display: 'none' }} onChange={handlePhotoUpload} />
              </div>

              <div style={{ marginBottom: '15px' }}>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '12px', color: 'var(--text-muted)', fontWeight: 'bold' }}>Full Name</label>
                <input type="text" className="crm-input" required value={profileForm.fullName} onChange={e => setProfileForm({...profileForm, fullName: e.target.value})} />
              </div>

              <div className="profile-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '15px' }}>
                <div><label style={{ display: 'block', marginBottom: '5px', fontSize: '12px', color: 'var(--text-muted)', fontWeight: 'bold' }}>Phone Number</label><input type="tel" className="crm-input" value={profileForm.phone} onChange={e => setProfileForm({...profileForm, phone: e.target.value})} /></div>
                <div><label style={{ display: 'block', marginBottom: '5px', fontSize: '12px', color: 'var(--text-muted)', fontWeight: 'bold' }}>Designation</label><input type="text" className="crm-input" value={profileForm.designation} onChange={e => setProfileForm({...profileForm, designation: e.target.value})} /></div>
              </div>

              <div style={{ marginBottom: '15px' }}>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '12px', color: 'var(--text-muted)', fontWeight: 'bold' }}>Email Address <span style={{fontSize: '10px', fontWeight: 'normal'}}>(Locked)</span></label>
                <input type="email" className="crm-input" disabled value={profileForm.email} style={{ background: 'rgba(255,255,255,0.02)', color: 'var(--text-muted)' }} />
              </div>

              <div style={{ marginBottom: '25px' }}>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '12px', color: 'var(--text-muted)', fontWeight: 'bold' }}>System Role <span style={{fontSize: '10px', fontWeight: 'normal'}}>(Locked)</span></label>
                <input type="text" className="crm-input" disabled value={isAdmin ? '🛡️ Administrator' : '👤 Standard Handler'} style={{ background: 'rgba(255,255,255,0.02)', color: 'var(--text-muted)', fontWeight: 'bold' }} />
              </div>

              <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setIsProfileModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn" disabled={isSavingProfile} style={{ background: '#10b981', borderColor: '#10b981' }}>{isSavingProfile ? 'Saving...' : 'Save Profile'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  )
}