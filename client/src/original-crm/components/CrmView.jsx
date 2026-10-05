import React, { useState, useEffect } from 'react';
import { doc, getDoc, setDoc, addDoc, serverTimestamp, collection, onSnapshot, arrayUnion, query, where, getDocs, runTransaction } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { GoogleGenAI } from '@google/genai';
import Flatpickr from 'react-flatpickr';
import 'flatpickr/dist/themes/dark.css';

import { Users, ShieldCheck, User, Sparkles, FileText, CalendarDays, Search, Briefcase, ClipboardList, BarChart3, Receipt, MessageCircle, Send, CreditCard, Download, Plus, X, Trash2 } from 'lucide-react';

const CRM_STAGES = [
  'Lead / Initial Inquiry', 'Document Collection', 'Docs Processing', 
  'Draft Received', 'Final Docs Received', 'Quality Check',
  'Fixing Errors', 'Awaiting Payment', 'Complete', 'Cancelled'
];

export default function CrmView() {
  const [notification, setNotification] = useState({ msg: '', type: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [deadlineCounts, setDeadlineCounts] = useState({});
  const [isAdmin, setIsAdmin] = useState(false);

  const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || "";

  const showNotify = (msg, type = 'success') => {
    setNotification({ msg, type });
    if (type !== 'loading') setTimeout(() => setNotification({ msg: '', type: '' }), 4000);
  };

  const [activeClientId, setActiveClientId] = useState(''); 
  const [displayId, setDisplayId] = useState(''); 

  const [clientName, setClientName] = useState('');
  const [intakeMonth, setIntakeMonth] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [applicants, setApplicants] = useState(1);
  const [serviceStage, setServiceStage] = useState('Lead / Initial Inquiry');
  const [clientNotes, setClientNotes] = useState('');
  const [deliveryDeadline, setDeliveryDeadline] = useState('');

  const [visaCategories, setVisaCategories] = useState(['Not Applicable']);
  const visaOptions = ['Not Applicable', 'Visa extension', 'Subsequent entrant', "Parents' tourist", 'Study abroad', 'Skill migration'];

  const [numSponsors, setNumSponsors] = useState(1);
  const [sponsors, setSponsors] = useState([{ name: '', relation: '', profession: '', jobType: 'Business', income: '', asset: '', bankSupport: 'Own Fund' }]);

  const [pdfFile, setPdfFile] = useState(null);
  const [missingDocs, setMissingDocs] = useState('');

  const [selectedServices, setSelectedServices] = useState([]);
  const [customName, setCustomName] = useState('');
  const [customQty, setCustomQty] = useState(1);
  const [customRaw, setCustomRaw] = useState('');
  const [customAsking, setCustomAsking] = useState('');
  const [customRemarks, setCustomRemarks] = useState('');

  const [negotiatedPrice, setNegotiatedPrice] = useState('');
  const [advancePaid, setAdvancePaid] = useState('');

  const [trackerAdvPaid, setTrackerAdvPaid] = useState(false);
  const [trackerFullyPaid, setTrackerFullyPaid] = useState(false);
  
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentData, setPaymentData] = useState({ 
    finalPrice: 0, originalAdvance: 0, advancePaid: 0, duePayment: 0, netDue: 0,
    paymentMethod: 'Cash', paymentReference: '', adjustmentReason: ''
  });
  const [isPaymentSaving, setIsPaymentSaving] = useState(false);

  // 💡 NEW: Unified WhatsApp State for CRM
  const [waModal, setWaModal] = useState({ isOpen: false, message: '', template: 'status' });
  const [coreServicesDef, setCoreServicesDef] = useState([]);

  useEffect(() => {
    const fetchServices = async () => {
      try {
        const snap = await getDoc(doc(db, 'settings', 'general'));
        if (snap.exists() && snap.data().services) {
          setCoreServicesDef(snap.data().services);
        } else {
          setCoreServicesDef([
            { name: "CA", raw: 4500, asking: 7000 }, { name: "FA", raw: 2000, asking: 5000 }, { name: "BA", raw: 5000, asking: 7000 },
            { name: "Partnership", raw: 1000, asking: 2000 }, { name: "Source of Fund", raw: 2000, asking: 4000 }, { name: "Deed Summary", raw: 300, asking: 500 },
            { name: "ITR-2 Years", raw: 7000, asking: 10000 }, { name: "Rental", raw: 350, asking: 700 }, { name: "Warehouse", raw: 1000, asking: 1500 },
            { name: "Pond Lease", raw: 1000, asking: 1500 }, { name: "Agri Income", raw: 1000, asking: 1500 }, { name: "TL Translate", raw: 150, asking: 200 }, { name: "NID Translate", raw: 150, asking: 200 }
          ]);
        }
      } catch (err) {}
    };
    fetchServices();
  }, []);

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

    const handleGlobalSearchLoad = () => {
      const pendingClient = localStorage.getItem('autoLoadClient');
      if (pendingClient) {
        setClientName(pendingClient); 
        loadClient(pendingClient);
        localStorage.removeItem('autoLoadClient');
      }
    };
    window.addEventListener('client-search-triggered', handleGlobalSearchLoad);
    return () => {
      unsubscribeAuth();
      window.removeEventListener('client-search-triggered', handleGlobalSearchLoad);
    };
  }, []);

  useEffect(() => {
    if (!activeClientId) return undefined;
    const unsubscribe = onSnapshot(doc(db, "clients", activeClientId), (docSnap) => {
      if (!docSnap.exists()) return;
      const data = docSnap.data();
      const fullyPaid = data.trackerFullyPaid === true;
      setTrackerAdvPaid(fullyPaid || data.trackerAdvPaid === true);
      setTrackerFullyPaid(fullyPaid);
    });
    return () => unsubscribe();
  }, [activeClientId]);

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "clients"), (querySnapshot) => {
      const counts = {};
      querySnapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (data.deliveryDeadline) {
          counts[data.deliveryDeadline] = (counts[data.deliveryDeadline] || 0) + 1;
        }
      });
      setDeadlineCounts(counts);
    });
    return () => unsubscribe();
  }, []);

  const totalRaw = selectedServices.reduce((sum, srv) => sum + (Number(srv.raw) * Number(srv.qty)), 0);
  const totalGiven = selectedServices.reduce((sum, srv) => sum + (Number(srv.asking) * Number(srv.qty)), 0);
  const finalBill = negotiatedPrice !== '' ? Number(negotiatedPrice) : totalGiven;
  const netDue = trackerFullyPaid ? 0 : (finalBill - (Number(advancePaid) || 0));
  const actualProfit = serviceStage === 'Complete' ? (finalBill - totalRaw) : 0;

  const toggleVisaCategory = (cat) => {
    if (cat === 'Not Applicable') { setVisaCategories(['Not Applicable']); return; }
    let updated = visaCategories.filter(c => c !== 'Not Applicable');
    if (updated.includes(cat)) updated = updated.filter(c => c !== cat); else updated.push(cat);
    setVisaCategories(updated.length ? updated : ['Not Applicable']);
  };

  const handleNumSponsorsChange = (e) => {
    const val = e.target.value;
    if (val === '') { setNumSponsors(''); return; }
    const count = parseInt(val);
    if (isNaN(count) || count < 1) return;
    setNumSponsors(count);
    setSponsors(prev => {
      const newSponsors = [...prev];
      while (newSponsors.length < count) newSponsors.push({ name: '', relation: '', profession: '', jobType: 'Business', income: '', asset: '', bankSupport: 'Own Fund' });
      return newSponsors.slice(0, count);
    });
  };

  const handleNumSponsorsBlur = () => {
    if (numSponsors === '' || numSponsors < 1) { setNumSponsors(1); setSponsors(prev => prev.slice(0, 1)); }
  };

  const resetForm = () => {
    setActiveClientId(''); setDisplayId(''); setClientName(''); setIntakeMonth(''); setContactNumber(''); setApplicants(1);
    setServiceStage('Lead / Initial Inquiry'); setVisaCategories(['Not Applicable']); setDeliveryDeadline('');
    setClientNotes(''); setNumSponsors(1); setSponsors([{ name: '', relation: '', profession: '', jobType: 'Business', income: '', asset: '', bankSupport: 'Own Fund' }]);
    setPdfFile(null); setMissingDocs(''); setSelectedServices([]); setCustomName(''); setCustomQty(1); setCustomRaw(''); setCustomAsking(''); setCustomRemarks('');
    setNegotiatedPrice(''); setAdvancePaid(''); setTrackerAdvPaid(false); setTrackerFullyPaid(false); 
  };

  const updateSponsor = (index, field, value) => {
    const updated = [...sponsors];
    updated[index][field] = value;
    setSponsors(updated);
  };

  const toggleService = (srv) => {
    const exists = selectedServices.find(s => s.name === srv.name);
    if (exists) setSelectedServices(selectedServices.filter(s => s.name !== srv.name)); else setSelectedServices([...selectedServices, { ...srv, qty: 1, remarks: '' }]);
  };

  const updateServiceField = (name, field, value) => setSelectedServices(selectedServices.map(s => s.name === name ? { ...s, [field]: value } : s));

  const addCustomService = () => {
    if (!customName.trim()) return alert("Enter a service name.");
    setSelectedServices([...selectedServices, { name: customName, raw: customRaw || 0, asking: customAsking || 0, qty: customQty, remarks: customRemarks }]);
    setCustomName(''); setCustomQty(1); setCustomRaw(''); setCustomAsking(''); setCustomRemarks('');
  };

  const handleAiExtraction = async () => {
    if (!pdfFile) return showNotify("Please select or drop a document/PDF file first.", "error");
    if (!GEMINI_API_KEY) return showNotify("Please configure your Gemini API Key.", "error");

    setIsExtracting(true);
    showNotify("Extracting client data & auditing checklist with Gemini 3.6 Flash...", "loading");

    const reader = new FileReader();
    reader.readAsDataURL(pdfFile);

    reader.onload = async () => {
      try {
        const base64Data = reader.result.split(',')[1];
        const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
        const promptText = `Analyze this document/PDF for a visa and documentation consultancy client. Extract the following fields in strict JSON format: {"clientName": "", "contactNumber": "", "applicants": 1, "visaCategories": ["Study abroad", "Visa extension"], "sponsorName": "", "sponsorRelation": "", "sponsorProfession": "", "jobType": "", "income": "", "asset": "", "missingDocs": "Provide a clean, bulleted list of missing documents or incomplete papers required for this visa type."} Return ONLY valid JSON without markdown code fences. If a field is missing, leave it blank. Note: visaCategories must be an array of strings.`;

        const response = await ai.models.generateContent({
          model: 'gemini-3.6-flash',
          contents: [{ inlineData: { data: base64Data, mimeType: pdfFile.type || "application/pdf" } }, { text: promptText }]
        });

        const responseText = response.text;
        const jsonString = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
        const extracted = JSON.parse(jsonString);

        if (extracted.clientName) setClientName(extracted.clientName);
        if (extracted.contactNumber) setContactNumber(extracted.contactNumber);
        if (extracted.applicants) setApplicants(Number(extracted.applicants));
        if (extracted.visaCategories && Array.isArray(extracted.visaCategories) && extracted.visaCategories.length > 0) setVisaCategories(extracted.visaCategories);
        if (extracted.missingDocs) setMissingDocs(extracted.missingDocs);

        if (extracted.sponsorName) {
          let validJobType = 'Business';
          const extractedJob = (extracted.jobType || '').toLowerCase();
          if (extractedJob.includes('job') || extractedJob.includes('service')) validJobType = 'Job';
          else if (extractedJob.includes('both')) validJobType = 'Both';
          else if (extractedJob.includes('other')) validJobType = 'Other';

          setSponsors([{ name: extracted.sponsorName || '', relation: extracted.sponsorRelation || '', profession: extracted.sponsorProfession || '', jobType: validJobType, income: extracted.income || '', asset: extracted.asset || '', bankSupport: 'Own Fund' }]);
        }
        showNotify("AI Extraction & Checklist analysis successful!", "success");
        setIsExtracting(false);
      } catch (innerError) {
        showNotify("AI Extraction failed. Please verify API model availability or file format.", "error");
        setIsExtracting(false);
      }
    };
    reader.onerror = (error) => { showNotify("Failed to read file.", "error"); setIsExtracting(false); };
  };

  const getSafeArray = (val) => Array.isArray(val) ? val : (val || "").toString().split(", ");

  const loadClient = async (overrideSearchTerm, silent = false) => {
    const term = typeof overrideSearchTerm === 'string' ? overrideSearchTerm.trim() : clientName.trim();
    if (!term && !silent) return showNotify("Enter Name, Phone, or ID to search.", "error");
    if (!silent) { setIsLoading(true); showNotify("Searching Database...", "loading"); }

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

      if (foundDoc) {
        const d = foundDoc.data();
        setActiveClientId(foundDoc.id); 
        setDisplayId(d.displayId || '');
        setClientName(d.clientName || term);
        setIntakeMonth(d.intakeMonth || ''); setContactNumber(d.contactNumber || ''); setApplicants(d.applicants || 1);
        setServiceStage(d.serviceStage || 'Lead / Initial Inquiry');

        let loadedCategories = d.visaCategories || [];
        if (loadedCategories.length === 0 && d.visaCategory) loadedCategories = [d.visaCategory];
        setVisaCategories(loadedCategories.length ? loadedCategories : ['Not Applicable']);

        setDeliveryDeadline(d.deliveryDeadline || ''); setClientNotes(d.clientNotes || ''); setMissingDocs(d.missingDocs || ''); 
        setSelectedServices(Array.isArray(d.services) ? d.services : []);
        setNegotiatedPrice(d.negotiatedPrice || ''); setAdvancePaid(d.advancePaid || '');
        setTrackerAdvPaid(d.trackerFullyPaid === true || d.trackerAdvPaid === true); setTrackerFullyPaid(d.trackerFullyPaid === true);

        const count = d.numSponsors || 1; setNumSponsors(count);
        const spN = getSafeArray(d.sponsorNames); const spRel = getSafeArray(d.sponsorRelations);
        const spP = getSafeArray(d.sponsorProfessions); const spJ = getSafeArray(d.jobType);
        const spInc = getSafeArray(d.sponsorIncomes); const spAss = getSafeArray(d.sponsorAssets);
        const spB = getSafeArray(d.bankSupport);

        const loadedSponsors = Array.from({ length: count }).map((_, i) => ({
          name: spN[i] || '', relation: spRel[i] || '', profession: spP[i] || '', jobType: spJ[i] || 'Business',
          income: spInc[i] || '', asset: spAss[i] || '', bankSupport: spB[i] || 'Own Fund'
        }));
        setSponsors(loadedSponsors);
        if (!silent) showNotify(`Client Profile loaded successfully!`, "success");
      } else {
        if (!silent) {
           setActiveClientId(''); setDisplayId(''); showNotify("Client not found. Fill form to create new.", "error");
        }
      }
    } catch (error) {
      if (!silent) showNotify("Database search failed.", "error");
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  const saveClient = async () => {
    if (!clientName.trim() || !contactNumber.trim()) return showNotify("Name and Number required.", "error");
    if (selectedServices.length === 0) return showNotify("Select at least one service.", "error");
    setIsLoading(true); showNotify("Verifying records...", "loading");

    try {
      const clientsRef = collection(db, "clients");
      const cleanName = clientName.trim();
      const cleanPhone = contactNumber.trim();

      if (!activeClientId) {
        const nameQuery = query(clientsRef, where("clientNameLowercase", "==", cleanName.toLowerCase()));
        const phoneQuery = query(clientsRef, where("contactNumber", "==", cleanPhone));
        const [nameSnap, phoneSnap] = await Promise.all([getDocs(nameQuery), getDocs(phoneQuery)]);

        if (!nameSnap.empty || !phoneSnap.empty) {
          const proceed = window.confirm(`⚠️ A client with the name "${cleanName}" or phone "${cleanPhone}" already exists.\n\nAre you sure you want to create a duplicate file?`);
          if (!proceed) { setIsLoading(false); showNotify("Creation cancelled to prevent duplicate.", "error"); return; }
        }

        showNotify("Generating Permanent ID and deploying...", "loading");
        const newDisplayId = `EFC-${Date.now().toString().slice(-5)}`; 
        
        const payload = {
          displayId: newDisplayId, clientName: cleanName, clientNameLowercase: cleanName.toLowerCase(),
          intakeMonth, contactNumber: cleanPhone, applicants, serviceStage, visaCategories, deliveryDeadline,
          clientNotes, numSponsors, missingDocs, services: selectedServices, 
          finalPrice: totalGiven, negotiatedPrice, advancePaid, finalRaw: totalRaw, actualProfit, netDue, 
          createdAt: serverTimestamp(), lastUpdated: serverTimestamp(), trackerAdvPaid, trackerFullyPaid,
          sponsorNames: sponsors.map(s => s.name).join(", "), sponsorRelations: sponsors.map(s => s.relation).join(", "),
          sponsorProfessions: sponsors.map(s => s.profession).join(", "), jobType: sponsors.map(s => s.jobType).join(", "),
          sponsorIncomes: sponsors.map(s => s.income).join(", "), sponsorAssets: sponsors.map(s => s.asset).join(", "),
          bankSupport: sponsors.map(s => s.bankSupport).join(", "),
          historyLog: [getLogString(`File created and assigned ID: ${newDisplayId}`)]
        };

        const newDocRef = await addDoc(clientsRef, payload);
        setActiveClientId(newDocRef.id); setDisplayId(newDisplayId);
        showNotify("New profile successfully deployed! 🚀", "success");
      } 
      else {
        showNotify("Deploying updates to database...", "loading");
        const payload = {
          clientName: cleanName, clientNameLowercase: cleanName.toLowerCase(),
          intakeMonth, contactNumber: cleanPhone, applicants, serviceStage, visaCategories, deliveryDeadline,
          clientNotes, numSponsors, missingDocs, services: selectedServices, 
          finalPrice: totalGiven, negotiatedPrice, advancePaid, finalRaw: totalRaw, actualProfit, netDue, 
          lastUpdated: serverTimestamp(), trackerAdvPaid, trackerFullyPaid,
          sponsorNames: sponsors.map(s => s.name).join(", "), sponsorRelations: sponsors.map(s => s.relation).join(", "),
          sponsorProfessions: sponsors.map(s => s.profession).join(", "), jobType: sponsors.map(s => s.jobType).join(", "),
          sponsorIncomes: sponsors.map(s => s.income).join(", "), sponsorAssets: sponsors.map(s => s.asset).join(", "),
          bankSupport: sponsors.map(s => s.bankSupport).join(", "),
          historyLog: arrayUnion(getLogString(`Updated profile details. Stage: ${serviceStage}`))
        };
        await setDoc(doc(db, "clients", activeClientId), payload, { merge: true });
        showNotify("Profile successfully updated! 🚀", "success");
      }
    } catch (error) { showNotify("Save failed.", "error"); } finally { setIsLoading(false); }
  };

  const generateWaMsg = (template) => {
    let msg = '';
    if (template === 'status') {
      msg = `Hi ${clientName},\n\nThis is an update regarding your file at EduFile Consultancy. Your current status is: *${serviceStage}*.\n\nThank you,\nEduFile Consultancy`;
    } else if (template === 'payment') {
      msg = `Hi ${clientName},\n\nThis is a gentle reminder from EduFile Consultancy regarding a pending payment.\n\n💳 Pending Balance: ${netDue} ৳.\n\nPlease clear the dues at your earliest convenience to avoid any delays in processing.\n\nThank you!`;
    } else if (template === 'docs') {
      msg = `Hi ${clientName},\n\nThis is EduFile Consultancy. We are currently missing some important documents to proceed with your file.\n\n⚠️ Pending Documents:\n${missingDocs || '- Please contact us for details.'}\n\nPlease submit these as soon as possible.\n\nThank you!`;
    } else {
      msg = `Hi ${clientName},\n\n`;
    }
    return msg;
  };

  const openWaModal = () => {
    if (!clientName.trim()) return showNotify("Please load a client first.", "error");
    setWaModal({ isOpen: true, template: 'status', message: generateWaMsg('status') });
  };

  const sendWhatsAppReal = async () => {
    if (window.openEdufileWhatsApp) window.openEdufileWhatsApp(waModal.message);
    else window.open(`https://wa.me/?text=${encodeURIComponent(waModal.message)}`, '_blank', 'noopener,noreferrer');
    
    if (activeClientId) {
      try {
        await setDoc(doc(db, "clients", activeClientId), {
          historyLog: arrayUnion(getLogString(`Sent WhatsApp Message (${waModal.template} template).`))
        }, { merge: true });
      } catch(e) {}
    }
    setWaModal({ isOpen: false, message: '', template: 'status' });
  };

  const openPaymentModal = () => {
    if (!activeClientId) return showNotify("Please Load or Deploy the client first.", "error");
    const total = finalBill; const advanced = Number(advancePaid) || 0; const due = trackerFullyPaid ? 0 : (total - advanced);
    setPaymentData({ finalPrice: total, originalAdvance: advanced, advancePaid: advanced, duePayment: 0, netDue: due, paymentMethod: 'Cash', paymentReference: '', adjustmentReason: '' });
    setIsPaymentModalOpen(true);
  };

  const handlePaymentInputChange = (field, value) => {
    setPaymentData(prev => {
      const updated = { ...prev, [field]: value };
      const finalP = Number(updated.finalPrice) || 0; const adv = Number(updated.advancePaid) || 0; const newPay = Number(updated.duePayment) || 0;
      updated.netDue = finalP - adv - newPay;
      return updated;
    });
  };

  const handlePaymentSave = async () => {
    if (!activeClientId) return;
    const newPaymentAmount = Number(paymentData.duePayment) || 0;
    const baseAdvance = Number(paymentData.advancePaid) || 0;
    const isAdjusting = baseAdvance !== paymentData.originalAdvance || newPaymentAmount < 0;
    if (isAdjusting && !paymentData.adjustmentReason.trim()) return showNotify("A Reason for Adjustment/Refund is required.", "error");

    setIsPaymentSaving(true);
    try {
      await runTransaction(db, async (transaction) => {
        const clientRef = doc(db, "clients", activeClientId);
        const clientSnap = await transaction.get(clientRef);
        if (!clientSnap.exists()) throw new Error("Client record missing!");

        const newFinalPrice = Number(paymentData.finalPrice) || 0;
        const updatedTotalPaid = baseAdvance + newPaymentAmount;
        const newNetDue = newFinalPrice - updatedTotalPaid;
        const fullyPaid = newFinalPrice > 0 && newNetDue <= 0;

        let logMsg = `Financial override: Total ${newFinalPrice}৳, Adv ${updatedTotalPaid}৳, Due ${newNetDue}৳.`;
        if (isAdjusting) logMsg += ` Reason: ${paymentData.adjustmentReason}`;

        if (newPaymentAmount > 0) {
           const newPaymentRef = doc(collection(db, `clients/${activeClientId}/payments`));
           transaction.set(newPaymentRef, { amount: newPaymentAmount, date: serverTimestamp(), method: paymentData.paymentMethod || 'Cash', reference: paymentData.paymentReference || '', receivedBy: auth.currentUser?.displayName?.split(' ')[0] || 'Unknown' });
           logMsg = `Payment Collected: ${newPaymentAmount}৳ (${paymentData.paymentMethod}). Total Paid: ${updatedTotalPaid}৳. Due: ${newNetDue}৳.`;
        } else if (newPaymentAmount < 0) {
           const newPaymentRef = doc(collection(db, `clients/${activeClientId}/payments`));
           transaction.set(newPaymentRef, { amount: newPaymentAmount, date: serverTimestamp(), method: 'Refund / Adjustment', reference: paymentData.adjustmentReason, receivedBy: auth.currentUser?.displayName?.split(' ')[0] || 'Unknown' });
        }

        transaction.update(clientRef, { negotiatedPrice: newFinalPrice, finalPrice: newFinalPrice, advancePaid: updatedTotalPaid, netDue: newNetDue, trackerAdvPaid: updatedTotalPaid > 0, trackerFullyPaid: fullyPaid, lastUpdated: serverTimestamp(), historyLog: arrayUnion(getLogString(logMsg)) });
      });
      
      setNegotiatedPrice(paymentData.finalPrice); setAdvancePaid(paymentData.advancePaid + newPaymentAmount); setIsPaymentModalOpen(false);
      showNotify("Payment recorded and ledger synced securely.", "success");
    } catch (error) { showNotify("Failed to sync payment. Please try again.", "error"); } finally { setIsPaymentSaving(false); }
  };

  const pushToInvoice = () => {
    if (!clientName.trim() || selectedServices.length === 0) return showNotify("Name and at least one service required to invoice.", "error");
    localStorage.setItem('pendingInvoice', JSON.stringify({ clientName: clientName.trim(), deadline: deliveryDeadline, services: selectedServices, negotiatedPrice, advancePaid }));
    window.dispatchEvent(new Event('invoice-data-pushed'));
    window.dispatchEvent(new CustomEvent('switch-tab', { detail: 'invoice' }));
    showNotify("Data successfully pushed to Invoice Generator.", "success");
  };

  const handleExportPDF = async () => {
    if (!clientName.trim()) return showNotify("Please load or enter a Client Name first.", "error");
    const btn = document.getElementById('exportCrmPdfBtn');
    if (btn) btn.innerText = "Generating PDF...";
    try {
      const filename = `Forwarding_Form_${clientName.trim()}.pdf`;
      const res = await window.electronAPI.saveInvoicePDF(filename);
      if (res.status === 'success') showNotify("PDF Forwarding Form generated and opened!", "success");
      else alert("PDF generation failed: " + res.message);
    } catch (err) { alert("Export error occurred. Check DevTools."); } finally { if (btn) btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 8px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg> Export & Print PDF'; }
  };

  const renderServiceRow = (srv, isCustom = false) => {
    const isSelected = selectedServices.find(s => s.name === srv.name);
    return (
      <div className="srv-row" key={srv.name} style={{ background: isSelected ? 'rgba(20, 184, 166, 0.1)' : 'transparent', borderLeft: isSelected ? '4px solid var(--brand-teal)' : 'none' }}>
        <label className="srv-item"><input type="checkbox" className="no-print" checked={!!isSelected} onChange={() => toggleService(srv)} /> <span style={{ marginLeft: '8px' }}>{srv.name}</span></label>
        <input type="number" className="crm-input srv-input srv-qty" disabled={!isSelected} value={isSelected?.qty || (isCustom ? srv.qty : '')} onChange={e => updateServiceField(srv.name, 'qty', e.target.value)} />
        {isAdmin ? (<input type="number" className="crm-input srv-input srv-raw hide-on-print" disabled={!isSelected} value={isSelected?.raw !== undefined ? isSelected.raw : (isCustom ? srv.raw : '')} onChange={e => updateServiceField(srv.name, 'raw', e.target.value)} />) : (<div className="crm-input srv-input srv-raw hide-on-print" style={{background: 'rgba(255,255,255,0.05)', color: 'transparent', userSelect: 'none'}}>***</div>)}
        <input type="number" className="crm-input srv-input srv-given hide-on-print" disabled={!isSelected} value={isSelected?.asking !== undefined ? isSelected.asking : (isCustom ? srv.asking : '')} onChange={e => updateServiceField(srv.name, 'asking', e.target.value)} />
        <input type="text" className="crm-input srv-input srv-remarks" disabled={!isSelected} placeholder="Remarks..." value={isSelected?.remarks || (isCustom ? srv.remarks : '')} onChange={e => updateServiceField(srv.name, 'remarks', e.target.value)} />
        {isCustom && (
          <button type="button" className="btn btn-danger no-print" style={{ padding: '6px 10px', marginLeft: '10px' }} onClick={() => setSelectedServices(selectedServices.filter(s => s.name !== srv.name))} title="Remove Custom Service">
            <Trash2 size={16}/>
          </button>
        )}
      </div>
    );
  };

  const customServices = selectedServices.filter(s => !coreServicesDef.find(c => c.name === s.name));

  return (
    <div className="animation-fade-in crm-page" id="printable-crm">
      <style>
        {`
          @media screen { #crm-print-section { display: none !important; } }
          @page { size: A4; margin: 15mm !important; }
          @media print {
            .no-print, .no-print * { display: none !important; height: 0 !important; overflow: hidden !important; opacity: 0 !important; }
            html, body, #root, .app-container, .main-layout, .main-content { background-color: white !important; color: black !important; margin: 0 !important; padding: 0 !important; height: auto !important; overflow: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            #printable-crm { padding: 0 !important; }
            #crm-print-section { display: block !important; width: 100%; font-family: 'Inter', sans-serif !important; color: black !important; padding: 10px; }
            .chk-print-table { width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 20px; }
            .chk-print-table th, .chk-print-table td { border: 1px solid #cbd5e1 !important; padding: 10px 12px; text-align: left; font-size: 13px; color: #0f172a !important; word-break: break-word; }
            .chk-print-table th { background-color: #f1f5f9 !important; font-weight: bold; color: #1e293b !important; text-transform: uppercase; font-size: 12px; letter-spacing: 0.5px; }
          }
        `}
      </style>

      <div className="no-print">
        <div className="crm-page-header" style={{ marginBottom: '30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="crm-page-heading" style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            <div>
              <h1 style={{ margin: 0, color: 'var(--brand-teal)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Users size={28} /> Smart CRM
                {displayId && <span style={{ background: 'rgba(255,255,255,0.1)', padding: '4px 10px', borderRadius: '6px', fontSize: '14px', color: '#a9c2d9', fontWeight: 'normal' }}>{displayId}</span>}
              </h1>
              <p style={{ color: 'var(--text-muted)', margin: 0 }}>Intelligent Client Management</p>
            </div>
            <span style={{ padding: '6px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '6px', background: isAdmin ? 'rgba(16,185,129,0.2)' : 'rgba(59,130,246,0.2)', color: isAdmin ? '#10b981' : '#3b82f6' }}>
              {isAdmin ? <ShieldCheck size={16} /> : <User size={16} />} {isAdmin ? 'Admin' : 'Handler'}
            </span>
          </div>
          <div className="crm-page-actions" style={{ display: 'flex', gap: '10px' }}>
            <button id="exportCrmPdfBtn" className="btn btn-secondary" style={{ background: '#3b82f6', color: 'white', borderColor: '#3b82f6', display: 'flex', alignItems: 'center', gap: '8px' }} onClick={handleExportPDF}>
              <Download size={18} /> Export & Print PDF
            </button>
            <button className="btn btn-danger" onClick={resetForm}>Reset Form</button>
          </div>
        </div>

        {notification.msg && ( <div className={`app-notify notify-${notification.type === 'loading' ? 'loading' : notification.type === 'success' ? 'success' : 'error'}`} style={{ display: 'block' }}>{notification.msg}</div> )}

        <div className="crm-card" style={{ background: 'linear-gradient(135deg, #1e293b, #0f172a)', border: '1px dashed var(--brand-teal)' }}>
          <div className="crm-title" style={{ color: 'var(--brand-teal)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={20} /> Gemini 3.6 Flash Document Extractor & Checklist Checker
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '15px' }}>Upload a client document, bank statement, or application copy to auto-fill client details and identify missing documents using Gemini 3.6 Flash.</p>
          <div className="crm-inline-actions" style={{ display: 'flex', gap: '15px', alignItems: 'center', flexWrap: 'wrap' }}>
            <input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" className="crm-input" style={{ flex: 1, minWidth: '220px', padding: '10px' }} onChange={e => setPdfFile(e.target.files[0])} />
            <button type="button" className="btn" onClick={handleAiExtraction} disabled={isExtracting} style={{ minWidth: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
              {isExtracting ? "Analyzing File..." : <><Sparkles size={18} /> Extract & Check</>}
            </button>
          </div>
        </div>

        <div className="crm-card">
          <div className="crm-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><FileText size={20} /> Notes & Missing Documents</div>
          <div className="crm-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
            <div className="crm-group"><label>Client & Case Notes</label><textarea className="crm-input" rows="4" value={clientNotes} onChange={e => setClientNotes(e.target.value)} placeholder="Important remarks, instructions, or embassy reminders..." style={{ resize: 'vertical' }} /></div>
            <div className="crm-group"><label>Missing Documents Checklist</label><textarea className="crm-input" rows="4" value={missingDocs} onChange={e => setMissingDocs(e.target.value)} placeholder="List any pending papers or certificates..." style={{ resize: 'vertical' }} /></div>
          </div>
        </div>

        <div className="crm-card">
          <div className="crm-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><User size={20} /> Client & Case Details</div>
          <div className="crm-group" style={{ paddingBottom: '20px', borderBottom: '1px dashed var(--border-color)' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><CalendarDays size={16} /> Client Intake Date</label>
            <Flatpickr className="crm-input" value={intakeMonth} onChange={(dates, dateStr) => setIntakeMonth(dateStr)} options={{ dateFormat: "Y-m-d" }} placeholder="Select intake date..." />
          </div>
          <div className="crm-group">
            <label>Client Full Name</label>
            <div className="crm-find-row" style={{ display: 'flex', gap: '10px' }}>
              <input type="text" className="crm-input" placeholder="Search by Name, Phone or ID (EFC-...)" value={clientName} onChange={e => setClientName(e.target.value)} required />
              <button type="button" className="btn" onClick={() => loadClient()} disabled={isLoading} style={{ minWidth: '100px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}><Search size={16}/> Find</button>
            </div>
          </div>
          <div className="crm-group"><label>Visa Categories (Select Multiple)</label><div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '10px', padding: '15px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>{visaOptions.map(cat => (<label key={cat} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem', cursor: 'pointer' }}><input type="checkbox" checked={visaCategories.includes(cat)} onChange={() => toggleVisaCategory(cat)} style={{ width: '16px', height: '16px' }}/> {cat}</label>))}</div></div>
          <div className="crm-grid-3">
            <div className="crm-group"><label>Contact Number</label><input type="tel" className="crm-input" value={contactNumber} onChange={e => setContactNumber(e.target.value)} required /></div>
            <div className="crm-group"><label>Total Applicants</label><input type="number" className="crm-input" min="1" value={applicants} onChange={e => setApplicants(e.target.value)} required /></div>
            <div className="crm-group">
              <label>Service Stage</label>
              <select className="crm-input" value={serviceStage} onChange={e => setServiceStage(e.target.value)}>
                {CRM_STAGES.map(stage => <option key={stage} value={stage}>{stage}</option>)}
              </select>
            </div>
            <div className="crm-group"><label>Delivery Deadline</label><Flatpickr className="crm-input" value={deliveryDeadline} onChange={(dates, dateStr) => setDeliveryDeadline(dateStr)} options={{ dateFormat: "Y-m-d", onDayCreate: (dObj, dStr, fp, dayElem) => { const y = dayElem.dateObj.getFullYear(); const m = String(dayElem.dateObj.getMonth() + 1).padStart(2, '0'); const d = String(dayElem.dateObj.getDate()).padStart(2, '0'); const count = deadlineCounts[`${y}-${m}-${d}`]; if (count === 1) dayElem.classList.add("slot-green"); else if (count === 2) dayElem.classList.add("slot-yellow"); else if (count >= 3) dayElem.classList.add("slot-red"); } }} placeholder="Select deadline..." /></div>
          </div>
        </div>

        <div className="crm-card">
          <div className="crm-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Briefcase size={20} /> Sponsor & Financial Backer Details</div>
          <div className="crm-group" style={{ maxWidth: '250px', marginBottom: '20px' }}><label>Number of Sponsors</label><input type="number" className="crm-input" min="1" value={numSponsors} onChange={handleNumSponsorsChange} onBlur={handleNumSponsorsBlur} /></div>
          {sponsors.map((sp, idx) => (
            <div key={idx} style={{ background: 'rgba(255,255,255,0.02)', padding: '20px', borderRadius: '12px', marginBottom: '15px', border: '1px solid var(--border-color)' }}>
              <h4 style={{ margin: '0 0 15px 0', color: 'var(--brand-teal)' }}>Sponsor #{idx + 1}</h4>
              <div className="crm-grid-3">
                <div className="crm-group"><label>Sponsor Name</label><input type="text" className="crm-input" value={sp.name} onChange={e => updateSponsor(idx, 'name', e.target.value)} placeholder="Full Name" /></div>
                <div className="crm-group"><label>Relation to Applicant</label><input type="text" className="crm-input" value={sp.relation} onChange={e => updateSponsor(idx, 'relation', e.target.value)} placeholder="e.g. Father" /></div>
                <div className="crm-group"><label>Profession / Title</label><input type="text" className="crm-input" value={sp.profession} onChange={e => updateSponsor(idx, 'profession', e.target.value)} placeholder="e.g. Businessman" /></div>
                <div className="crm-group"><label>Job Type</label><select className="crm-input" value={sp.jobType} onChange={e => updateSponsor(idx, 'jobType', e.target.value)}><option>Job</option><option>Business</option><option>Both</option><option>Other</option></select></div>
                <div className="crm-group"><label>Annual Income (AUD)</label><input type="text" className="crm-input" value={sp.income} onChange={e => updateSponsor(idx, 'income', e.target.value)} placeholder="e.g. 50,000" /></div>
                <div className="crm-group"><label>Asset Valuation (BDT)</label><input type="text" className="crm-input" value={sp.asset} onChange={e => updateSponsor(idx, 'asset', e.target.value)} placeholder="e.g. 5,000,000" /></div>
                <div className="crm-group"><label>Bank Support / Loan</label><select className="crm-input" value={sp.bankSupport} onChange={e => updateSponsor(idx, 'bankSupport', e.target.value)}><option>Own Fund</option><option>Support Required</option></select></div>
              </div>
            </div>
          ))}
        </div>

        <div className="crm-card">
          <div className="crm-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ClipboardList size={20} /> Services Forwarding Form 
            <span id="crmServiceBadge" style={{ background: 'rgba(20,184,166,0.2)', color: 'var(--brand-teal)', padding: '4px 12px', borderRadius: '20px', fontSize: '0.85rem' }}>{selectedServices.length} Selected</span>
          </div>
          <div className="srv-row-header">
            <div>Service Name</div><div style={{ textAlign: 'center' }}>Qty</div><div>Unit Raw (৳)</div><div>Unit Given (৳)</div><div>Remarks</div>
          </div>
          <div id="crmServicesContainer">
            <h4 style={{ color: 'var(--brand-teal)', margin: '10px 0 15px 0' }}>Configured Services</h4>
            {coreServicesDef.map(srv => renderServiceRow(srv))}
          </div>
          <div id="crmCustomServicesList">{customServices.map(srv => renderServiceRow(srv, true))}</div>
          <div className="srv-row" style={{ marginTop: '20px', borderTop: '2px dashed var(--border-color)', background: 'transparent' }}>
            <input type="text" placeholder="Custom Service..." className="crm-input" value={customName} onChange={e => setCustomName(e.target.value)} />
            <input type="number" placeholder="Qty" className="crm-input srv-qty" value={customQty} onChange={e => setCustomQty(e.target.value)} />
            {isAdmin ? <input type="number" placeholder="Raw (৳)" className="crm-input srv-input" value={customRaw} onChange={e => setCustomRaw(e.target.value)} /> : <div className="crm-input srv-input" style={{background: 'rgba(255,255,255,0.05)', color: 'transparent', userSelect: 'none'}}>***</div>}
            <input type="number" placeholder="Given (৳)" className="crm-input srv-input" value={customAsking} onChange={e => setCustomAsking(e.target.value)} />
            <input type="text" placeholder="Remarks..." className="crm-input srv-remarks" value={customRemarks} onChange={e => setCustomRemarks(e.target.value)} />
          </div>
          <button className="btn btn-secondary" style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={addCustomService}><Plus size={16}/> Add custom service</button>
        </div>

        <div className="crm-card" style={{ background: 'linear-gradient(135deg, #0f172a, #0d1b2a)', borderColor: 'rgba(20,184,166,0.5)' }}>
          <div className="crm-title" style={{ borderBottomColor: 'rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', gap: '8px' }}><BarChart3 size={20}/> Live Financial Dashboard</div>
          <div className="finance-grid">
            <div className="profit-display"><span>Services Count</span><div className="profit-amount" id="crmServiceCount">{selectedServices.length}</div></div>
            {isAdmin && <div className="profit-display"><span>Total Raw Cost</span><div className="profit-amount" id="crmFinalRaw">{totalRaw} ৳</div></div>}
            <div className="profit-display"><span>Calculated Given</span><div className="profit-amount" id="crmFinalGiven">{totalGiven} ৳</div></div>
            <div className="profit-display"><span>Negotiated Final (Opt)</span><input type="number" className="finance-input" id="crmNegotiatedPrice" placeholder="Custom ৳" value={negotiatedPrice} onChange={e => setNegotiatedPrice(e.target.value)} /></div>
            <div className="profit-display" style={{ borderColor: 'rgba(245, 158, 11, 0.5)' }}><span style={{ color: '#f59e0b' }}>Advance Paid (৳)</span><input type="number" className="finance-input" id="crmAdvancePaid" style={{ color: '#f59e0b', borderColor: '#f59e0b', background: 'rgba(245, 158, 11, 0.1)' }} placeholder="0" value={advancePaid} onChange={e => setAdvancePaid(e.target.value)} /></div>
            <div className="profit-display" style={{ borderColor: trackerFullyPaid ? 'rgba(16, 185, 129, 0.5)' : 'rgba(239, 68, 68, 0.5)' }}>
              <span style={{ color: trackerFullyPaid ? '#10b981' : '#ef4444', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px' }}>
                Net Due Balance
                <button type="button" onClick={openPaymentModal} style={{background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', color: 'inherit'}} title="Manual Payment Override"><CreditCard size={16}/></button>
                {trackerFullyPaid && <span style={{fontSize: '10px', background: '#10b981', color: 'white', padding: '2px 6px', borderRadius: '10px'}}>CLEARED MANUALLY</span>}
                {trackerAdvPaid && !trackerFullyPaid && <span style={{fontSize: '10px', background: '#f59e0b', color: 'white', padding: '2px 6px', borderRadius: '10px'}}>ADVANCE MARKED</span>}
              </span>
              <div className="profit-amount" id="crmNetDue" style={{ color: trackerFullyPaid ? '#10b981' : '#ef4444' }}>{netDue} ৳</div>
            </div>
            {isAdmin && (
              <div className="profit-display" style={{ borderColor: 'rgba(20,184,166,0.3)' }}>
                <span style={{ color: 'var(--brand-teal)' }}>Actual Net Profit</span>
                <div className="profit-amount" style={{ color: (serviceStage !== 'Complete' && serviceStage !== 'Completed') ? 'var(--text-muted)' : (actualProfit < 0 ? '#ef4444' : 'var(--brand-teal)'), fontSize: (serviceStage !== 'Complete' && serviceStage !== 'Completed') ? '1.2rem' : 'inherit' }}>
                  {(serviceStage === 'Complete' || serviceStage === 'Completed') ? `${actualProfit} ৳` : 'Pending Completion'}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="crm-primary-actions" style={{ display: 'flex', gap: '15px', marginTop: '20px', flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" style={{ flex: 1, minWidth: '200px', padding: '18px', fontSize: '1.1rem', textTransform: 'uppercase', background: '#3b82f6', color: 'white', borderColor: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }} onClick={pushToInvoice}><Receipt size={20}/> Push to Invoice</button>
          <button type="button" className="btn btn-secondary" style={{ flex: 1, minWidth: '200px', padding: '18px', fontSize: '1.1rem', textTransform: 'uppercase', background: '#22c55e', color: 'white', borderColor: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }} onClick={openWaModal}><MessageCircle size={20}/> Notify Internal Group</button>
          <button className="btn" id="crmSubmitBtn" style={{ flex: 2, minWidth: '250px', padding: '18px', fontSize: '1.1rem', textTransform: 'uppercase', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }} onClick={saveClient} disabled={isLoading}><Send size={20}/> Deploy to Database</button>
        </div>

        {/* 💡 Smart WhatsApp Message Center Modal (No Phone Input) */}
        {waModal.isOpen && (
          <div className="crm-modal-backdrop" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
            <div className="animation-fade-in crm-modal-panel" style={{ background: 'var(--bg-panel)', width: '100%', maxWidth: '450px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 25px 50px rgba(0,0,0,0.5)', overflow: 'hidden' }}>
              <div style={{ padding: '20px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: '16px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}><MessageCircle size={18}/> Send WhatsApp Message</h2>
                <button type="button" onClick={() => setWaModal({ isOpen: false, message: '', template: 'status' })} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={20}/></button>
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
                      message: generateWaMsg(newTemplate)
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

              <div className="modal-actions" style={{ padding: '20px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: 'var(--bg-panel)' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setWaModal({ isOpen: false, message: '', template: 'status' })}>Cancel</button>
                <button type="button" className="btn" style={{ background: '#25D366', borderColor: '#25D366', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={sendWhatsAppReal}>
                  <Send size={16}/> Select Group & Send
                </button>
              </div>
            </div>
          </div>
        )}

        {isPaymentModalOpen && (
          <div className="crm-modal-backdrop" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
            <div className="animation-fade-in crm-modal-panel" style={{ background: 'var(--bg-panel)', width: '100%', maxWidth: '420px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 25px 50px rgba(0,0,0,0.5)', overflow: 'hidden' }}>
              <div style={{ padding: '20px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: '16px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}><CreditCard size={18}/> Transaction Ledger</h2>
                <button type="button" onClick={() => setIsPaymentModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={20}/></button>
              </div>
              <div style={{ padding: '25px', maxHeight: '70vh', overflowY: 'auto' }}>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '20px' }}>Update financial amounts for <strong>{clientName || 'this client'}</strong>. New payments will be recorded permanently.</p>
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
                {(Number(paymentData.advancePaid) !== Number(paymentData.originalAdvance) || Number(paymentData.duePayment) < 0) && (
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
              <div className="modal-actions" style={{ padding: '20px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: 'var(--bg-panel)' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setIsPaymentModalOpen(false)}>Cancel</button>
                <button type="button" className="btn" style={{ background: '#10b981', borderColor: '#10b981' }} onClick={handlePaymentSave} disabled={isPaymentSaving}>{isPaymentSaving ? 'Saving...' : 'Save & Sync'}</button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div id="crm-print-section">
         <div style={{ textAlign: 'center', marginBottom: '30px' }}>
          <img src="https://i.postimg.cc/Wb8PDWWz/Stylized-Open-Book-Logo-for-Edu-File-(1).png" alt="EduFile Consultancy" style={{ width: '220px', marginBottom: '10px' }} />
          <h2 style={{ margin: 0, color: '#15304b', textTransform: 'uppercase', letterSpacing: '1px', fontSize: '20px' }}>Client Forwarding Form</h2>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '15px', fontSize: '14px', borderBottom: '2px solid #15304b', paddingBottom: '10px', color: '#0f172a' }}>
          <div><strong style={{ color: '#15304b' }}>Client Name:</strong> {clientName || 'N/A'}</div>
          <div><strong style={{ color: '#15304b' }}>Intake Month:</strong> {intakeMonth || 'N/A'}</div>
          <div><strong style={{ color: '#15304b' }}>Date Printed:</strong> {new Date().toLocaleDateString()}</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '30px', fontSize: '13px', color: '#0f172a', background: '#f1f5f9', padding: '15px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
          <div><strong style={{ color: '#15304b' }}>Visa Categories:</strong> {visaCategories.join(', ')}</div>
          <div><strong style={{ color: '#15304b' }}>Applicants:</strong> {applicants}</div>
          <div><strong style={{ color: '#15304b' }}>Delivery Deadline:</strong> {deliveryDeadline || 'Not Set'}</div>
        </div>
        {clientNotes && clientNotes.trim() !== '' && (
          <div style={{ marginBottom: '30px' }}>
            <h3 style={{ fontSize: '15px', color: '#15304b', borderBottom: '2px solid #e2e8f0', paddingBottom: '5px', marginBottom: '10px' }}>Client & Case Notes</h3>
            <div style={{ fontSize: '13px', color: '#475569', whiteSpace: 'pre-wrap', fontStyle: clientNotes ? 'normal' : 'italic', background: '#f8fafc', padding: '15px', border: '1px solid #e2e8f0', borderRadius: '8px' }}>{clientNotes}</div>
          </div>
        )}
        {sponsors && sponsors.length > 0 && sponsors[0].name.trim() !== '' && (
          <div style={{ marginBottom: '30px' }}>
            <h3 style={{ fontSize: '15px', color: '#15304b', borderBottom: '2px solid #e2e8f0', paddingBottom: '5px', marginBottom: '10px' }}>Sponsor & Financial Backer Details</h3>
            <table className="chk-print-table">
              <thead><tr><th style={{ width: '5%', textAlign: 'center' }}>No.</th><th style={{ width: '25%' }}>Sponsor Name</th><th style={{ width: '15%' }}>Relation</th><th style={{ width: '15%' }}>Profession</th><th style={{ width: '15%' }}>Job Type</th><th style={{ width: '12%' }}>Income</th><th style={{ width: '13%' }}>Asset</th></tr></thead>
              <tbody>{sponsors.map((sp, idx) => (<tr key={idx}><td style={{ textAlign: 'center' }}>{String(idx + 1).padStart(2, '0')}</td><td style={{ fontWeight: 'bold' }}>{sp.name || '-'}</td><td>{sp.relation || '-'}</td><td>{sp.profession || '-'}</td><td>{sp.jobType || '-'}</td><td>{sp.income ? sp.income + ' AUD' : '-'}</td><td>{sp.asset ? sp.asset + ' BDT' : '-'}</td></tr>))}</tbody>
            </table>
          </div>
        )}
        {selectedServices && selectedServices.length > 0 && (
          <div style={{ marginBottom: '30px' }}>
            <h3 style={{ fontSize: '15px', color: '#15304b', borderBottom: '2px solid #e2e8f0', paddingBottom: '5px', marginBottom: '10px' }}>Requested Services</h3>
            <table className="chk-print-table">
              <thead><tr><th style={{ width: '8%', textAlign: 'center' }}>No.</th><th style={{ width: '42%' }}>Service Name</th><th style={{ width: '10%', textAlign: 'center' }}>Qty</th><th style={{ width: '40%' }}>Remarks / Instructions</th></tr></thead>
              <tbody>{selectedServices.map((srv, idx) => (<tr key={idx}><td style={{ textAlign: 'center', verticalAlign: 'top' }}>{String(idx + 1).padStart(2, '0')}</td><td style={{ fontWeight: 'bold', verticalAlign: 'top' }}>{srv.name}</td><td style={{ textAlign: 'center', verticalAlign: 'top' }}>{srv.qty}</td><td style={{ color: '#475569', fontStyle: srv.remarks ? 'normal' : 'italic', whiteSpace: 'pre-wrap', verticalAlign: 'top' }}>{srv.remarks || 'None'}</td></tr>))}</tbody>
            </table>
          </div>
        )}
        <div style={{ marginTop: '50px', fontSize: '12px', color: '#64748b', textAlign: 'center', borderTop: '1px solid #cbd5e1', paddingTop: '15px' }}><strong style={{ color: '#15304b' }}>EduFile Consultancy</strong> • Professional Educational Documentation<br/>+8801738-851260 • edufile.consultancy@gmail.com</div>
      </div>
    </div>
  );
}