import React, { useState } from 'react'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { collection, query, where, getDocs } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { ArrowLeft, LockKeyhole } from 'lucide-react'

export default function Login() {
  const [notification, setNotification] = useState({ msg: '', type: '' })
  const [isLoading, setIsLoading] = useState(false)
  const [identifier, setIdentifier] = useState('')
  const [loginPassword, setLoginPassword] = useState('')

  const showNotify = (msg, type = 'success') => {
    setNotification({ msg, type })
    if (type !== 'loading') setTimeout(() => setNotification({ msg: '', type: '' }), 4000)
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setIsLoading(true)
    showNotify('Verifying credentials...', 'loading')
    try {
      let finalEmail = identifier.trim()
      if (!finalEmail.includes('@')) {
        const q = query(collection(db, 'employees'), where('phone', '==', finalEmail))
        const querySnapshot = await getDocs(q)
        if (querySnapshot.empty) throw new Error('No employee found with this phone number.')
        finalEmail = querySnapshot.docs[0].data().email
      }
      await signInWithEmailAndPassword(auth, finalEmail, loginPassword)
      showNotify('Login successful! Redirecting...', 'success')
    } catch (error) {
      showNotify(error.message, 'error')
      setIsLoading(false)
    }
  }

  return (
    <div className="crm-login-page" style={{ display:'flex', minHeight:'100vh', width:'100vw', alignItems:'center', justifyContent:'center', backgroundColor:'var(--bg-deep)', padding:'24px' }}>
      <div className="crm-login-card" style={{ background:'var(--bg-panel)', width:'100%', maxWidth:'460px', padding:'40px', borderRadius:'16px', border:'1px solid var(--border-color)', boxShadow:'0 15px 35px rgba(0,0,0,0.5)' }}>
        <a href="/" style={{ display:'inline-flex', alignItems:'center', gap:'7px', color:'var(--text-muted)', textDecoration:'none', fontSize:'13px', marginBottom:'24px' }}><ArrowLeft size={15}/> Back to website</a>
        <div style={{ textAlign:'center', marginBottom:'30px' }}>
          <div style={{ width:'52px', height:'52px', margin:'0 auto 14px', borderRadius:'15px', display:'grid', placeItems:'center', background:'rgba(20,184,166,.12)', border:'1px solid rgba(20,184,166,.35)', color:'var(--brand-teal)' }}><LockKeyhole size={26}/></div>
          <h2 style={{ margin:0, fontSize:'24px', color:'var(--brand-teal)' }}>EduFile CRM Pro</h2>
          <p style={{ margin:'7px 0 0', color:'var(--text-muted)', fontSize:'14px' }}>Original V3.0 secure employee portal — web edition</p>
        </div>

        {notification.msg && <div style={{ padding:'12px', borderRadius:'8px', marginBottom:'20px', fontWeight:'bold', textAlign:'center', fontSize:'.9rem', background:notification.type==='loading'?'rgba(234,179,8,.1)':notification.type==='success'?'rgba(20,184,166,.1)':'rgba(239,68,68,.1)', color:notification.type==='loading'?'#eab308':notification.type==='success'?'var(--brand-teal)':'#ef4444', border:`1px solid ${notification.type==='loading'?'#eab308':notification.type==='success'?'var(--brand-teal)':'#ef4444'}` }}>{notification.msg}</div>}

        <form onSubmit={handleLogin}>
          <div style={{ marginBottom:'20px' }}>
            <label style={{ display:'block', fontWeight:600, marginBottom:'8px', color:'var(--text-muted)', fontSize:'.9rem' }}>Email or Phone Number</label>
            <input type="text" required placeholder="Work email or phone" value={identifier} onChange={e=>setIdentifier(e.target.value)} style={{ width:'100%', padding:'14px 16px', borderRadius:'8px', border:'1px solid var(--border-color)', background:'var(--bg-deep)', color:'var(--text-main)', outline:'none' }}/>
          </div>
          <div style={{ marginBottom:'20px' }}>
            <label style={{ display:'block', fontWeight:600, marginBottom:'8px', color:'var(--text-muted)', fontSize:'.9rem' }}>Password</label>
            <input type="password" required placeholder="••••••••" value={loginPassword} onChange={e=>setLoginPassword(e.target.value)} style={{ width:'100%', padding:'14px 16px', borderRadius:'8px', border:'1px solid var(--border-color)', background:'var(--bg-deep)', color:'var(--text-main)', outline:'none' }}/>
          </div>
          <button type="submit" className="btn" style={{ width:'100%', padding:'16px', fontSize:'1.05rem', justifyContent:'center' }} disabled={isLoading}>{isLoading?'Authenticating...':'Sign In to CRM'}</button>
        </form>
        <p style={{ margin:'18px 0 0', textAlign:'center', color:'var(--text-muted)', fontSize:'12px', lineHeight:1.5 }}>Uses the same Firebase employee accounts as the desktop EduFile CRM. Web self-registration is disabled for security.</p>
      </div>
    </div>
  )
}
