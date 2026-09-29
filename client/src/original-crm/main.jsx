import React from 'react'
import ReactDOM from 'react-dom/client'
import './browserBridge.js'
import './assets/main.css'
import App from './App.jsx'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
