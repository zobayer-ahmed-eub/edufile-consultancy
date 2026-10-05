import React, { useState, useEffect } from 'react';
import Flatpickr from 'react-flatpickr';
import 'flatpickr/dist/themes/dark.css';
import { doc, getDoc, setDoc, collection, query, orderBy, limit, getDocs, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { Receipt, Archive, Trash2, Download, MessageCircle, Printer } from 'lucide-react';

const openWhatsAppChat = (message) => {
  const url = `whatsapp://send?text=${encodeURIComponent(message)}`;
  const a = document.createElement('a');
  a.href = url;
  a.click();
};


// Prints a complete invoice HTML document without opening a new browser tab.
// A hidden iframe is created only for the duration of the print operation.
const printHtmlInHiddenFrame = (html) => new Promise((resolve, reject) => {
  const oldFrame = document.getElementById('edufile-invoice-print-frame');
  if (oldFrame) oldFrame.remove();

  const frame = document.createElement('iframe');
  frame.id = 'edufile-invoice-print-frame';
  frame.setAttribute('title', 'EduFile Invoice Print');
  frame.style.position = 'fixed';
  frame.style.right = '0';
  frame.style.bottom = '0';
  frame.style.width = '1px';
  frame.style.height = '1px';
  frame.style.opacity = '0';
  frame.style.border = '0';
  frame.style.pointerEvents = 'none';

  const cleanup = () => setTimeout(() => {
    if (frame.parentNode) frame.remove();
  }, 1500);

  const waitForImages = (doc) => {
    const images = Array.from(doc.images || []);
    if (!images.length) return Promise.resolve();

    return Promise.all(images.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((done) => {
        const finish = () => done();
        img.addEventListener('load', finish, { once: true });
        img.addEventListener('error', finish, { once: true });
        setTimeout(finish, 3000);
      });
    }));
  };

  frame.onload = async () => {
    try {
      const printWindow = frame.contentWindow;
      const printDocument = frame.contentDocument || printWindow?.document;
      if (!printWindow || !printDocument) throw new Error('Print frame could not be prepared.');

      await waitForImages(printDocument);
      await new Promise(done => setTimeout(done, 150));

      printWindow.focus();
      printWindow.print();
      resolve();
      cleanup();
    } catch (err) {
      cleanup();
      reject(err);
    }
  };

  document.body.appendChild(frame);

  try {
    // srcdoc keeps the print document inside the current page, so there is no about:blank tab.
    frame.srcdoc = html;
  } catch (err) {
    cleanup();
    reject(err);
  }
});

export default function InvoiceView() {
  const [notification, setNotification] = useState({ msg: '', type: '' });

  const showNotify = (msg, type = 'success') => {
    setNotification({ msg, type });
    if (type !== 'loading') setTimeout(() => setNotification({ msg: '', type: '' }), 4000);
  };

  const generateInvoiceNumber = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const randomDigits = Math.floor(1000 + Math.random() * 9000); 
    return `EFC-${year}${month}-${randomDigits}`;
  };

  const [coverName, setCoverName] = useState('');
  const [refBy, setRefBy] = useState('');
  
  const [invDate, setInvDate] = useState(() => {
    const today = new Date();
    const d = String(today.getDate()).padStart(2, '0');
    const m = today.toLocaleString('default', { month: 'short' });
    const y = today.getFullYear();
    return `${d} ${m} ${y}`;
  });
  
  const [invRef, setInvRef] = useState('');
  const [invNum, setInvNum] = useState(() => generateInvoiceNumber());
  const [dueDate, setDueDate] = useState('');
  const [invStatus, setInvStatus] = useState('Issued');
  const STATUS_OPTIONS = ['Draft', 'Issued', 'Partially Paid', 'Paid', 'Cancelled'];

  const [items, setItems] = useState([{ id: Date.now(), desc: '', qty: 1, price: 0 }]);
  const [discountAmount, setDiscountAmount] = useState(0); 
  const [advPaid, setAdvPaid] = useState(0);

  const [payMethod, setPayMethod] = useState('Bank');
  const [bankDetails, setBankDetails] = useState({ accNum: '', accName: '', bank: '', branch: '', routing: '', swift: '' });
  const [bkashPhone, setBkashPhone] = useState('');
  const [bkashTrx, setBkashTrx] = useState('');

  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [invoiceHistory, setInvoiceHistory] = useState([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [savedBanks, setSavedBanks] = useState([]);

  const subTotal = items.reduce((sum, item) => sum + ((Number(item.qty) || 0) * (Number(item.price) || 0)), 0);
  const discountedTotal = subTotal - (Number(discountAmount) || 0);
  const netTotal = discountedTotal - (Number(advPaid) || 0);

  useEffect(() => {
    const fetchBanks = async () => {
      try {
        const snap = await getDoc(doc(db, 'settings', 'general'));
        if (snap.exists() && snap.data().banks) {
          setSavedBanks(snap.data().banks);
        }
      } catch (err) {}
    };
    fetchBanks();
  }, []);

  const loadCrmData = () => {
    const data = localStorage.getItem('pendingInvoice');
    if (!data) return;
    try {
      const parsed = JSON.parse(data);
      if (parsed.clientName) setCoverName(parsed.clientName);
      if (parsed.deadline) {
        const dateObj = new Date(parsed.deadline);
        if (!isNaN(dateObj.getTime())) {
          const d = String(dateObj.getDate()).padStart(2, '0');
          const m = dateObj.toLocaleString('default', { month: 'short' });
          const y = dateObj.getFullYear();
          setDueDate(`${d} ${m} ${y}`);
        }
      }

      const newItems = [];
      let runningTotal = 0;

      if (parsed.services && parsed.services.length > 0) {
        parsed.services.forEach((srv, index) => {
          if (srv.name === "Negotiated Discount / Adjustment" || srv.desc === "Negotiated Discount / Adjustment") return;
          const safePrice = Number(srv.asking) || 0; 
          const safeQty = Number(srv.qty) || 1;
          newItems.push({ id: Date.now() + index, desc: srv.name || 'Service', qty: safeQty, price: safePrice });
          runningTotal += (safeQty * safePrice);
        });
      }

      if (parsed.negotiatedPrice !== undefined && parsed.negotiatedPrice !== '' && !isNaN(parsed.negotiatedPrice)) {
        const targetPrice = Number(parsed.negotiatedPrice);
        if (targetPrice < runningTotal) {
          setDiscountAmount(runningTotal - targetPrice);
        }
      }

      if (parsed.advancePaid && Number(parsed.advancePaid) > 0) setAdvPaid(Number(parsed.advancePaid));
      else setAdvPaid(0);

      setItems(newItems.length > 0 ? newItems : [{ id: Date.now(), desc: '', qty: 1, price: 0 }]);
      localStorage.removeItem('pendingInvoice');
      showNotify("Data successfully pulled from CRM!", "success");
    } catch (err) {}
  };

  useEffect(() => {
    const handlePushEvent = () => loadCrmData();
    window.addEventListener('invoice-data-pushed', handlePushEvent);
    loadCrmData(); 
    return () => window.removeEventListener('invoice-data-pushed', handlePushEvent);
  }, []);

  const handleItemChange = (id, field, value) => setItems(items.map(item => item.id === id ? { ...item, [field]: value } : item));
  const addItemRow = () => setItems([...items, { id: Date.now(), desc: '', qty: 1, price: 0 }]);
  const removeItemRow = (id) => setItems(items.filter(item => item.id !== id));

  const handleBankQuickFill = (e) => {
    const selectedIndex = e.target.value;
    if (selectedIndex === "") {
      setBankDetails({ accNum: '', accName: '', bank: '', branch: '', routing: '', swift: '' });
    } else {
      const bank = savedBanks[selectedIndex];
      setBankDetails({ accName: bank.accName || '', accNum: bank.accNum || '', bank: bank.bank || '', branch: bank.branch || '', routing: bank.routing || '', swift: bank.swift || '' });
    }
  };

  const handleBankDetailChange = (field, value) => setBankDetails(prev => ({ ...prev, [field]: value }));

  const buildInvoiceHtml = () => {
    let itemsHtml = '';
    items.forEach((item, index) => {
      const rowTotal = (Number(item.qty) || 0) * (Number(item.price) || 0);
      itemsHtml += `
        <tr>
          <td style="border-bottom: 1px solid rgba(255,255,255,0.2); padding: 10px; text-align: center; font-size: 12px; color: #ffffff;">${String(index + 1).padStart(2, '0')}</td>
          <td style="border-bottom: 1px solid rgba(255,255,255,0.2); padding: 10px; text-align: left; font-size: 12px; color: #ffffff; font-weight: bold;">${item.desc}</td>
          <td style="border-bottom: 1px solid rgba(255,255,255,0.2); padding: 10px; text-align: center; font-size: 12px; color: #ffffff;">${item.qty}</td>
          <td style="border-bottom: 1px solid rgba(255,255,255,0.2); padding: 10px; text-align: center; font-size: 12px; color: ${Number(item.price) < 0 ? '#ffcccc' : '#ffffff'};">${item.price}</td>
          <td style="border-bottom: 1px solid rgba(255,255,255,0.2); padding: 10px; text-align: right; font-size: 12px; color: ${rowTotal < 0 ? '#ffcccc' : '#ffffff'};">${rowTotal.toFixed(2)}</td>
        </tr>
      `;
    });

    let totalsHtml = `
      <tr>
        <td colspan="2" style="border: none;"></td>
        <td colspan="2" style="border-bottom: 1px solid rgba(255,255,255,0.3); padding: 12px 15px; text-align: right; color: #ffffff; font-weight: bold; font-size: 11px; white-space: nowrap; letter-spacing: 1px;">TOTAL AMOUNT</td>
        <td style="border-bottom: 1px solid rgba(255,255,255,0.3); padding: 12px 10px; text-align: right; font-size: 13px; font-weight: bold; color: #ffffff;">${subTotal.toFixed(2)}</td>
      </tr>
    `;
    if (Number(discountAmount) > 0) {
      totalsHtml += `
      <tr>
        <td colspan="2" style="border: none;"></td>
        <td colspan="2" style="border-bottom: 1px solid rgba(255,255,255,0.3); padding: 12px 15px; text-align: right; color: #ffcccc; font-weight: bold; font-size: 11px; white-space: nowrap; letter-spacing: 1px;">DISCOUNT</td>
        <td style="border-bottom: 1px solid rgba(255,255,255,0.3); padding: 12px 10px; text-align: right; font-size: 13px; font-weight: bold; color: #ffcccc;">- ${Number(discountAmount).toFixed(2)}</td>
      </tr>
      <tr>
        <td colspan="2" style="border: none;"></td>
        <td colspan="2" style="border-bottom: 1px solid rgba(255,255,255,0.3); padding: 12px 15px; text-align: right; color: #d4af37; font-weight: bold; font-size: 11px; white-space: nowrap; letter-spacing: 1px;">DISCOUNTED GRAND TOTAL</td>
        <td style="border-bottom: 1px solid rgba(255,255,255,0.3); padding: 12px 10px; text-align: right; font-size: 13px; font-weight: bold; color: #d4af37;">${discountedTotal.toFixed(2)}</td>
      </tr>
      `;
    }
    if (Number(advPaid) > 0) {
      totalsHtml += `
      <tr>
        <td colspan="2" style="border: none;"></td>
        <td colspan="2" style="border-bottom: 1px solid rgba(255,255,255,0.3); padding: 12px 15px; text-align: right; color: #ffcccc; font-weight: bold; font-size: 11px; white-space: nowrap; letter-spacing: 1px;">ADVANCE PAID</td>
        <td style="border-bottom: 1px solid rgba(255,255,255,0.3); padding: 12px 10px; text-align: right; font-size: 13px; font-weight: bold; color: #ffcccc;">- ${Number(advPaid).toFixed(2)}</td>
      </tr>
      `;
    }
    totalsHtml += `
      <tr>
        <td colspan="2" style="border: none;"></td>
        <td colspan="2" style="border-bottom: 2px solid #ffffff; padding: 15px 15px; text-align: right; color: #d4af37; font-weight: bold; font-size: 13px; white-space: nowrap; letter-spacing: 1px;">NET DUE</td>
        <td style="border-bottom: 2px solid #ffffff; padding: 15px 10px; text-align: right; font-size: 16px; font-weight: bold; color: #d4af37;">${netTotal.toFixed(2)}</td>
      </tr>
    `;

    let paymentHtml = '';
    if (payMethod === 'Bank') {
      paymentHtml = `
        <tr><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; width: 120px; color: #a9c2d9; white-space: nowrap;">ACCOUNT NUMBER:</td><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; font-weight: bold; color: #ffffff; word-break: break-all;">${bankDetails.accNum || 'N/A'}</td></tr>
        <tr><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; width: 120px; color: #a9c2d9; white-space: nowrap;">ACCOUNT NAME:</td><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; font-weight: bold; color: #ffffff; word-break: break-word;">${bankDetails.accName || 'N/A'}</td></tr>
        <tr><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; width: 120px; color: #a9c2d9; white-space: nowrap;">BANK NAME:</td><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; font-weight: bold; color: #ffffff; word-break: break-word;">${bankDetails.bank || 'N/A'}</td></tr>
        <tr><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; width: 120px; color: #a9c2d9; white-space: nowrap;">BRANCH NAME:</td><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; font-weight: bold; color: #ffffff; word-break: break-word;">${bankDetails.branch || 'N/A'}</td></tr>
        <tr><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; width: 120px; color: #a9c2d9; white-space: nowrap;">ROUTING NUMBER:</td><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; font-weight: bold; color: #ffffff; word-break: break-all;">${bankDetails.routing || 'N/A'}</td></tr>
        <tr><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; width: 120px; color: #a9c2d9; white-space: nowrap;">SWIFT CODE:</td><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; font-weight: bold; color: #ffffff; word-break: break-all;">${bankDetails.swift || 'N/A'}</td></tr>
      `;
    } else if (payMethod === 'bKash') {
      paymentHtml = `
        <tr><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; width: 120px; color: #a9c2d9; white-space: nowrap;">bKash NUMBER:</td><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; font-weight: bold; color: #ffffff; word-break: break-all;">${bkashPhone || 'N/A'}</td></tr>
        <tr><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; width: 120px; color: #a9c2d9; white-space: nowrap;">TRANSACTION ID:</td><td style="text-align: left; padding: 4px 0; border: none; font-size: 11px; font-weight: bold; color: #ffffff; word-break: break-all;">${bkashTrx || 'N/A'}</td></tr>
      `;
    } else {
      paymentHtml = `<tr><td style="text-align: left; padding: 4px 0; border: none; font-size: 14px; font-weight: bold; color: #ffffff;">CASH PAYMENT</td></tr>`;
    }

    // 💡 FIXED HTML STRING: Removed "margin-top: auto" and "min-height: 296.5mm" so it perfectly flows exactly after the table on any page!
    const finalHtmlString = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          @page { size: A4 portrait; margin: 0; padding: 0; }
          body, html { 
              margin: 0; 
              padding: 0; 
              background-color: #15304b !important; /* Forces the entire background to be blue */
              font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; 
              -webkit-print-color-adjust: exact; 
              print-color-adjust: exact; 
              min-height: 100vh;
          }
          
          /* Cover Page - Strict 1 page */
          .cover-page { 
              width: 210mm; 
              height: 296.5mm; 
              position: relative; 
              overflow: hidden; 
              page-break-after: always; 
              background-color: #ffffff !important; 
              box-sizing: border-box; 
          }
          .cover-bg-img { position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover; z-index: 0; }
          .cover-content { position: relative; z-index: 10; padding: 50px; display: flex; flex-direction: column; height: 100%; box-sizing: border-box; }
          
          /* Details Page */
          .details-page { 
              width: 210mm; 
              padding: 50px; 
              box-sizing: border-box; 
              color: white; 
              background-color: #15304b; 
          }
          
          .service-table { width: 100%; border-collapse: collapse; margin-top: 15px; page-break-inside: auto; }
          .service-table tr { page-break-inside: avoid; page-break-after: auto; }
          .service-table th { border-top: 1px solid #fff; border-bottom: 1px solid #fff; padding: 10px; color: #d4af37; text-align: center; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; }
          
          /* The entire Footer block - Flows naturally under the table now */
          .footer-section { 
              padding-top: 30px; 
              page-break-inside: avoid;
          }
        </style>
      </head>
      <body>
        <!-- PAGE 1: COVER PAGE -->
        <div class="cover-page">
          <img src="https://i.postimg.cc/vZCf5zDm/image1.jpg" class="cover-bg-img" />
          <div class="cover-content">
            <div style="display: flex; justify-content: space-between; align-items: flex-start;">
               <div>
                   <h1 style="font-size: 32px; color: #ffffff; font-weight: normal; margin: 0; margin-top: 30px;">EDUFILE CONSULTANCY</h1>
                   <div style="margin-top: 50px; color: #ffffff;">
                      <div style="font-size: 26px; font-weight: bold;">Service Bill</div>
                      <div style="font-size: 16px; margin-top: 5px;">Professional Educational Documentation</div>
                      <div style="width: 320px; height: 3px; background-color: #d4af37; margin-top: 8px;"></div>
                      <div style="width: 250px; height: 1px; background-color: #d4af37; margin-top: 4px;"></div>
                   </div>
               </div>
               <img src="https://i.postimg.cc/Wb8PDWWz/Stylized-Open-Book-Logo-for-Edu-File-(1).png" style="position: absolute; top: 20px; right: 50px; width: 280px; z-index: 20; object-fit: contain;" />
            </div>
            <div style="text-align: center; margin-top: 130px; color: #ffffff; flex-grow: 1;">
                <div style="font-size: 22px; font-weight: bold; letter-spacing: 1px;">PREPARED - FOR</div>
                <div style="font-size: 28px; margin-top: 15px; color: #d4af37; font-weight: bold; text-transform: uppercase;">${coverName || "CLIENT NAME"}</div>
                ${refBy && refBy.trim() !== "" ? `
                <div style="margin-top: 30px;">
                    <div style="font-size: 14px; font-weight: bold; letter-spacing: 1px; color: #a9c2d9;">REFERRED BY</div>
                    <div style="font-size: 20px; margin-top: 5px; color: #ffffff; font-weight: bold;">${refBy}</div>
                </div>` : ''}
            </div>
            <div style="position: absolute; bottom: 80px; left: 50px; color: #ffffff;">
                <div style="font-weight: bold; font-size: 16px; margin-bottom: 10px;">DATE</div>
                <div style="font-size: 18px;">${invDate}</div>
            </div>
            <div style="position: absolute; bottom: 80px; right: 50px; color: #ffffff; text-align: right;">
                <div style="font-weight: bold; font-size: 16px; margin-bottom: 10px; color: #ffffff;">CONTACT US</div> 
                <div style="font-size: 14px; margin-bottom: 5px;">+8801738-851260</div> 
                <div style="font-size: 14px;">edufile.consultancy@gmail.com</div> 
            </div>
          </div>
        </div>

        <!-- PAGE 2: DETAILS PAGE (Auto Expands) -->
        <div class="details-page">
            <div class="main-content">
                <div style="text-align: right; border-bottom: 2px solid #ffffff; padding-bottom: 10px; font-size: 12px; font-weight: bold; letter-spacing: 1px; color: #ffffff;">
                    EFC | EDUFILE CONSULTANCY
                </div>
                <div style="margin-top: 30px; margin-bottom: 20px;">
                    <div style="font-size: 12px; margin-bottom: 5px; text-transform: uppercase; color: #ffffff;">INVOICE NUMBER</div>
                    <div style="font-size: 14px; color: #ffffff;">${invNum}</div>
                </div>
                <div style="border-bottom: 1px solid #ffffff; margin-bottom: 30px;"></div>
                
                <table style="width: 100%; border: none; margin-bottom: 20px; color: #ffffff;">
                  <tbody>
                    <tr>
                        <td style="width: 33%; vertical-align: top; text-align: left; padding: 0;">
                          <div style="font-size: 16px; margin-bottom: 15px; color: #ffffff;">&#10148; BILL TO</div>
                          <div style="font-size: 14px; text-transform: uppercase; font-weight: bold;">${coverName}</div>
                          <div style="font-size: 12px; margin-top: 5px;">Valued Client</div>
                        </td>
                        <td style="width: 33%; vertical-align: top; border-left: 2px solid #ffffff; padding-left: 20px; text-align: left;">
                          <div style="font-size: 12px; margin-bottom: 5px; color: #a9c2d9;">INVOICE DATE</div>
                          <div style="font-size: 13px; margin-bottom: 20px; font-weight: bold;">${invDate}</div>
                          <div style="font-size: 12px; margin-bottom: 5px; color: #a9c2d9;">REFERENCE</div>
                          <div style="font-size: 13px; font-weight: bold;">${invRef || 'N/A'}</div>
                        </td>
                        <td style="width: 33%; vertical-align: top; border-left: 2px solid #ffffff; padding-left: 20px; text-align: left;">
                          <div style="font-size: 12px; margin-bottom: 5px; color: #a9c2d9;">DUE DATE</div>
                          <div style="font-size: 13px; margin-bottom: 20px; font-weight: bold;">${dueDate}</div>
                          <div style="font-size: 12px; margin-bottom: 5px; color: #a9c2d9;">STATUS</div>
                          <div style="font-size: 13px; text-transform: uppercase; color: ${invStatus === 'Paid' ? '#10b981' : invStatus === 'Cancelled' ? '#ef4444' : '#ffffff'}; font-weight: bold;">${invStatus}</div>
                        </td>
                    </tr>
                  </tbody>
                </table>

                <div style="font-size: 18px; margin-bottom: 15px; text-transform: uppercase; letter-spacing: 1px; color: #d4af37;">
                    SERVICE DETAILS
                </div>
                
                <table class="service-table">
                    <thead>
                      <tr>
                        <th style="width: 10%;">NO</th>
                        <th style="width: 40%; text-align: left;">DESCRIPTION</th>
                        <th style="width: 15%;">QTY</th>
                        <th style="width: 15%;">UNIT PRICE</th>
                        <th style="width: 20%; text-align: right;">TOTAL</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${itemsHtml}
                    </tbody>
                    <tbody>
                      ${totalsHtml}
                    </tbody>
                </table>
            </div>
            
            <!-- 💡 FOOTER BLOCK - Flows directly under the table -->
            <div class="footer-section">
              <div style="display: flex; gap: 40px;">
                <div style="flex: 1;">
                  <div style="font-size: 14px; text-transform: uppercase; letter-spacing: 1px; color: #d4af37; margin-bottom: 10px; font-weight: bold;">TERMS & CONDITIONS</div>
                  <div style="font-size: 11px; color: #a9c2d9; line-height: 1.6; text-align: justify;">
                      Payment is due within 14 days from the invoice date. Late payments may incur additional charges. Please make all payments to the designated bank account or mobile wallet provided. For any queries regarding this invoice, please contact our support team.
                  </div>
                </div>
                <div style="flex: 1;">
                  <div style="font-size: 14px; text-transform: uppercase; letter-spacing: 1px; color: #d4af37; margin-bottom: 10px; font-weight: bold;">
                    ${payMethod === 'Bank' ? 'BANK DETAILS' : payMethod === 'bKash' ? 'bKash DETAILS' : 'PAYMENT INFO'}
                  </div>
                  <table style="width: 100%; border: none;">
                    <tbody>
                      ${paymentHtml}
                    </tbody>
                  </table>
                </div>
              </div>

              <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 40px; margin-bottom: 20px;">
                  <div style="width: 180px; text-align: center;">
                      <div style="height: 60px; margin-bottom: 5px; display: flex; justify-content: center; align-items: flex-end;">
                        <img src="https://i.postimg.cc/7LkVYWgV/signature.png" style="max-height: 100%; max-width: 100%; object-fit: contain;" />
                      </div>
                      <div style="border-top: 1px solid rgba(255,255,255,0.5); padding-top: 8px; text-align: center; font-size: 11px; color: #ffffff; text-transform: uppercase; letter-spacing: 1px; font-weight: bold;">Authorized Signature</div>
                  </div>
                  <div style="text-align: right;">
                      <div style="font-size: 14px; font-style: italic; color: #d4af37; letter-spacing: 1px;">"Excellence in Professional Documentation"</div>
                  </div>
              </div>
              
              <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(255,255,255,0.2); padding-top: 20px;">
                  <div style="display: flex; align-items: center; gap: 12px;">
                      <img src="https://i.postimg.cc/W38M5pqP/Stylized-Open-Book-Logo-for-Edu-File1.png" style="height: 40px; object-fit: contain;" />
                      <div style="font-size: 16px; font-weight: 900; color: #ffffff; letter-spacing: 1px; line-height: 1.1;">EduFile<br/>Consultancy</div>
                  </div>
                  <div style="text-align: right;">
                    <div style="font-size: 13px; font-weight: bold; color: #ffffff; letter-spacing: 1px;">+8801738-851260</div>
                    <div style="font-size: 12px; color: #a9c2d9; margin-top: 3px;">edufile.consultancy@gmail.com</div>
                  </div>
              </div>
            </div>
        </div>
      </body>
      </html>
    `;
    return finalHtmlString;
  };

  const handlePrintInvoice = async () => {
    if (!coverName.trim()) return showNotify("Customer Name is required.", "error");
    if (!invNum.trim()) return showNotify("Invoice Number is required.", "error");

    showNotify("Preparing print preview...", "loading");

    try {
      const finalHtmlString = buildInvoiceHtml();
      await printHtmlInHiddenFrame(finalHtmlString);
      showNotify("Print dialog opened. Choose your printer or Save as PDF.", "success");
    } catch (err) {
      console.error('Invoice print error:', err);
      showNotify("Could not open the print dialog. Check DevTools.", "error");
    }
  };

  const handleExportPDF = async (e) => {
    e.preventDefault();
    if (!coverName.trim()) return showNotify("Customer Name is required.", "error");
    if (!invNum.trim()) return showNotify("Invoice Number is required.", "error");
    
    showNotify("Generating PDF Document...", "loading");

    try {
      const safeInvNum = invNum.trim();
      const invRefDoc = doc(db, "invoices", safeInvNum);
      
      const payload = {
        invoiceNumber: safeInvNum, clientName: coverName.trim(), referredBy: refBy.trim(), invoiceDate: invDate, dueDate: dueDate,
        reference: invRef.trim(), status: invStatus, items: items, grandTotal: subTotal, discountAmount: Number(discountAmount) || 0,
        discountedTotal: discountedTotal, advancePaid: Number(advPaid) || 0, netDue: netTotal, paymentMethod: payMethod, 
        bankDetails: payMethod === 'Bank' ? bankDetails : null, bkashDetails: payMethod === 'bKash' ? { phone: bkashPhone, trx: bkashTrx } : null,
        updatedAt: serverTimestamp()
      };

      const invSnap = await getDoc(invRefDoc);
      if (!invSnap.exists()) {
        payload.createdAt = serverTimestamp();
        payload.createdBy = auth.currentUser?.displayName?.split(' ')[0] || 'Unknown';
      }

      await setDoc(invRefDoc, payload, { merge: true });

      const finalHtmlString = buildInvoiceHtml();

      const filename = `Invoice_${safeInvNum}_${coverName.trim()}.pdf`;

      // Desktop/Electron build: keep the existing direct-PDF workflow.
      // Web/Hostinger build: Electron APIs do not exist, so use the native print dialog
      // instead of opening a blank tab. The user can choose "Save as PDF" there.
      if (window.electronAPI?.saveInvoicePDF) {
        const res = await window.electronAPI.saveInvoicePDF(filename, finalHtmlString);
        if (res.status === 'success') showNotify("Invoice saved successfully!", "success");
        else showNotify("PDF generation failed: " + res.message, "error");
      } else {
        await printHtmlInHiddenFrame(finalHtmlString);
        showNotify("Print dialog opened. Choose Save as PDF if you want a PDF file.", "success");
      }
    } catch (err) { 
      showNotify("Export error occurred. Check DevTools.", "error"); 
    }
  };

  const sendInvoiceWhatsApp = () => {
    if (!coverName.trim()) return showNotify("Customer Name is required to send a message.", "error");
    const msg = `📌 *Invoice Update: ${coverName.trim()}*\n\n🧾 Invoice No: ${invNum}\n💰 Total Amount: ${subTotal} ৳\n🎁 Discount: ${discountAmount} ৳\n💎 Grand Total: ${discountedTotal} ৳\n✅ Advance Paid: ${advPaid} ৳\n⚠️ Net Due: ${netTotal} ৳\n\nStatus: *${invStatus}*`;
    openWhatsAppChat(msg);
  };

  const fetchInvoiceHistory = async () => {
    setIsHistoryModalOpen(true); setIsHistoryLoading(true);
    try {
      const q = query(collection(db, 'invoices'), orderBy('updatedAt', 'desc'), limit(30));
      const snap = await getDocs(q);
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setInvoiceHistory(data);
    } catch (e) { showNotify("Failed to fetch invoice history.", "error"); } finally { setIsHistoryLoading(false); }
  };

  const loadPastInvoice = (inv) => {
    setCoverName(inv.clientName || ''); setRefBy(inv.referredBy || ''); setInvDate(inv.invoiceDate || ''); setDueDate(inv.dueDate || '');
    setInvRef(inv.reference || ''); setInvNum(inv.invoiceNumber || ''); setInvStatus(inv.status || 'Issued');
    
    const cleanItems = (inv.items || []).filter(item => item.desc !== "Negotiated Discount / Adjustment");
    setItems(cleanItems.length > 0 ? cleanItems : [{ id: Date.now(), desc: '', qty: 1, price: 0 }]); 
    
    setDiscountAmount(inv.discountAmount || 0);
    setAdvPaid(inv.advancePaid || 0); setPayMethod(inv.paymentMethod || 'Bank');
    if (inv.paymentMethod === 'Bank' && inv.bankDetails) setBankDetails(inv.bankDetails);
    else if (inv.paymentMethod === 'bKash' && inv.bkashDetails) { setBkashPhone(inv.bkashDetails.phone || ''); setBkashTrx(inv.bkashDetails.trx || ''); }
    setIsHistoryModalOpen(false); showNotify("Invoice loaded successfully!", "success");
  };

  const resetForm = () => {
    setCoverName(''); setRefBy(''); setInvRef(''); setDueDate(''); setInvNum(generateInvoiceNumber()); setInvStatus('Issued');
    setItems([{ id: Date.now(), desc: '', qty: 1, price: 0 }]); setDiscountAmount(0); setAdvPaid(0); setPayMethod('Bank'); 
    setBankDetails({ accNum: '', accName: '', bank: '', branch: '', routing: '', swift: '' }); setBkashPhone(''); setBkashTrx('');
  };

  return (
    <div className="animation-fade-in" style={{ padding: '20px', width: '100%', boxSizing: 'border-box' }}>
      <style>
        {`
          .horizontal-scroll-container { overflow-x: auto; width: 100%; -webkit-overflow-scrolling: touch; padding-bottom: 10px; }
          .horizontal-scroll-container::-webkit-scrollbar { height: 12px; }
          .horizontal-scroll-container::-webkit-scrollbar-track { background: rgba(0, 0, 0, 0.2); border-radius: 8px; }
          .horizontal-scroll-container::-webkit-scrollbar-thumb { background: var(--brand-teal); border-radius: 8px; border: 2px solid var(--bg-panel); }
          .header-actions { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; flex-wrap: wrap; gap: 15px; }
          @media (max-width: 900px) { .crm-grid-2, .crm-grid-3 { display: flex !important; flex-direction: column !important; gap: 15px !important; } }
        `}
      </style>

      <div className="header-actions">
        <div>
          <h1 style={{ margin: 0, color: 'var(--brand-teal)', display: 'flex', alignItems: 'center', gap: '8px' }}><Receipt size={28}/> Invoice Generator</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>Create, save, and reprint professional client invoices</p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button type="button" className="btn btn-secondary" onClick={fetchInvoiceHistory} style={{ background: '#3b82f6', color: 'white', borderColor: '#3b82f6', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Archive size={16}/> Invoice History
          </button>
          <button type="button" className="btn btn-danger" onClick={resetForm}>Reset Form</button>
        </div>
      </div>

      {notification.msg && (
        <div className={`app-notify notify-${notification.type === 'loading' ? 'loading' : notification.type === 'success' ? 'success' : 'error'}`} style={{ display: 'block', zIndex: 999999 }}>{notification.msg}</div>
      )}

      <form onSubmit={handleExportPDF}>
        <div className="crm-card crm-grid-2">
          <div>
            <div className="crm-group"><label>Customer Name *</label><input type="text" className="crm-input" value={coverName} onChange={e => setCoverName(e.target.value)} required /></div>
            <div className="crm-group"><label>Referred By</label><input type="text" className="crm-input" placeholder="Optional" value={refBy} onChange={e => setRefBy(e.target.value)} /></div>
            <div className="crm-group"><label>Invoice Date *</label><Flatpickr className="crm-input" value={invDate} onChange={(dates, dateStr) => setInvDate(dateStr)} options={{ dateFormat: "d M Y" }} placeholder="Select date..." required /></div>
            <div className="crm-group"><label>Reference</label><input type="text" className="crm-input" placeholder="Optional" value={invRef} onChange={e => setInvRef(e.target.value)} /></div>
          </div>
          <div>
            <div className="crm-group"><label>Invoice Number *</label><input type="text" className="crm-input" value={invNum} onChange={e => setInvNum(e.target.value)} required /></div>
            <div className="crm-group"><label>Due Date *</label><Flatpickr className="crm-input" value={dueDate} onChange={(dates, dateStr) => setDueDate(dateStr)} options={{ dateFormat: "d M Y" }} placeholder="Select date..." required /></div>
            <div className="crm-group">
              <label>Invoice Status</label>
              <select className="crm-input" value={invStatus} onChange={e => setInvStatus(e.target.value)} style={{ color: invStatus === 'Paid' ? '#10b981' : invStatus === 'Cancelled' ? '#ef4444' : 'inherit', fontWeight: 'bold' }}>
                {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
        </div>

        <div className="crm-card">
          <div className="crm-title">Service Details</div>
          <div className="horizontal-scroll-container">
            <table className="checklist-table" style={{ minWidth: '800px', width: '100%' }}>
              <thead>
                <tr>
                  <th style={{ width: '45%' }}>Job Description</th><th style={{ width: '15%', textAlign: 'center' }}>Qty</th><th style={{ width: '15%', textAlign: 'center' }}>Price (৳)</th><th style={{ width: '20%', textAlign: 'right' }}>Total (৳)</th><th style={{ width: '5%' }}></th>
                </tr>
              </thead>
              <tbody>
                {items.map(item => {
                  const rowTotal = (Number(item.qty) || 0) * (Number(item.price) || 0);
                  return (
                    <tr key={item.id}>
                      <td><input type="text" className="crm-input" value={item.desc} onChange={e => handleItemChange(item.id, 'desc', e.target.value)} required /></td>
                      <td><input type="number" className="crm-input" style={{ textAlign: 'center' }} value={item.qty} onChange={e => handleItemChange(item.id, 'qty', e.target.value)} min="1" required /></td>
                      <td><input type="number" className="crm-input" style={{ textAlign: 'center' }} value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} required /></td>
                      <td><input type="text" className="crm-input" style={{ textAlign: 'right' }} value={rowTotal.toFixed(2)} disabled /></td>
                      <td style={{ textAlign: 'center' }}><button type="button" onClick={() => removeItemRow(item.id)} style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer' }}><Trash2 size={18}/></button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={addItemRow} className="btn btn-secondary" style={{ marginTop: '15px' }}>+ Add Another Job</button>
        </div>

        <div className="crm-card">
          <div className="crm-title" style={{ display: 'flex', flexWrap: 'wrap', gap: '15px', alignItems: 'center' }}>
            Payment Method
            <select className="crm-input" style={{ width: 'auto', padding: '6px 12px' }} value={payMethod} onChange={e => setPayMethod(e.target.value)}>
              <option value="Bank" style={{ backgroundColor: '#0d1b2a', color: '#ffffff' }}>Bank Transfer</option>
              <option value="bKash" style={{ backgroundColor: '#0d1b2a', color: '#ffffff' }}>bKash / Mobile</option>
              <option value="Cash" style={{ backgroundColor: '#0d1b2a', color: '#ffffff' }}>Cash</option>
            </select>
            {payMethod === 'Bank' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginLeft: 'auto', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.9rem', fontWeight: 'normal', color: 'var(--text-muted)' }}>Quick Fill:</span>
                <select className="crm-input" style={{ width: 'auto', padding: '6px 12px', background: 'rgba(20, 184, 166, 0.1)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal)' }} onChange={handleBankQuickFill}>
                  <option value="" style={{ backgroundColor: '#0d1b2a', color: '#ffffff' }}>-- Manual Entry --</option>
                  {savedBanks.map((bank, index) => (<option key={index} value={index} style={{ backgroundColor: '#0d1b2a', color: '#ffffff' }}>{bank.label}</option>))}
                </select>
              </div>
            )}
          </div>
          {payMethod === 'Bank' && (
            <div className="crm-grid-3">
              <div className="crm-group"><label>Account Number</label><input type="text" className="crm-input" value={bankDetails.accNum} onChange={e => handleBankDetailChange('accNum', e.target.value)} /></div>
              <div className="crm-group"><label>Account Name</label><input type="text" className="crm-input" value={bankDetails.accName} onChange={e => handleBankDetailChange('accName', e.target.value)} /></div>
              <div className="crm-group"><label>Bank Name</label><input type="text" className="crm-input" value={bankDetails.bank} onChange={e => handleBankDetailChange('bank', e.target.value)} /></div>
              <div className="crm-group"><label>Branch Name</label><input type="text" className="crm-input" value={bankDetails.branch} onChange={e => handleBankDetailChange('branch', e.target.value)} /></div>
              <div className="crm-group"><label>Routing Number</label><input type="text" className="crm-input" value={bankDetails.routing} onChange={e => handleBankDetailChange('routing', e.target.value)} /></div>
              <div className="crm-group"><label>SWIFT Code</label><input type="text" className="crm-input" value={bankDetails.swift} onChange={e => handleBankDetailChange('swift', e.target.value)} /></div>
            </div>
          )}
          {payMethod === 'bKash' && (
            <div className="crm-grid-2">
              <div className="crm-group"><label>bKash Phone Number</label><input type="text" className="crm-input" placeholder="e.g. 017XXXXXXXX" value={bkashPhone} onChange={e => setBkashPhone(e.target.value)} /></div>
              <div className="crm-group"><label>Transaction ID (TrxID)</label><input type="text" className="crm-input" placeholder="Optional" value={bkashTrx} onChange={e => setBkashTrx(e.target.value)} /></div>
            </div>
          )}
          {payMethod === 'Cash' && (<div style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>No additional details needed for Cash payment.</div>)}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '20px', flexDirection: 'column', alignItems: 'flex-end', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            <p style={{ color: 'var(--text-muted)', fontWeight: 'bold', textTransform: 'uppercase', margin: 0 }}>Total Amount (৳)</p>
            <p style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>{subTotal.toFixed(2)}</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            <p style={{ color: '#ef4444', fontWeight: 'bold', textTransform: 'uppercase', margin: 0 }}>Discount (৳)</p>
            <input 
              type="number" 
              className="crm-input" 
              style={{ width: '150px', textAlign: 'right', fontSize: '1.1rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.5)', background: 'rgba(239,68,68,0.1)' }} 
              value={discountAmount} 
              onChange={e => setDiscountAmount(e.target.value)} 
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            <p style={{ color: 'var(--brand-teal)', fontWeight: 'bold', textTransform: 'uppercase', margin: 0 }}>Discounted Grand Total (৳)</p>
            <p style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--brand-teal)', margin: 0 }}>{discountedTotal.toFixed(2)}</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            <p style={{ color: '#f59e0b', fontWeight: 'bold', textTransform: 'uppercase', margin: 0 }}>Advance Paid (৳)</p>
            <input 
              type="number" 
              className="crm-input" 
              style={{ width: '150px', textAlign: 'right', fontSize: '1.2rem', color: '#f59e0b', borderColor: 'rgba(245,158,11,0.5)', background: 'rgba(245,158,11,0.1)' }} 
              value={advPaid} 
              onChange={e => setAdvPaid(e.target.value)} 
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '15px', borderTop: '2px solid var(--border-color)', paddingTop: '10px' }}>
            <p style={{ color: 'var(--text-muted)', fontWeight: 'bold', textTransform: 'uppercase', margin: 0 }}>Net Due</p>
            <p style={{ fontSize: '2.5rem', fontWeight: 900, color: 'var(--brand-teal)', margin: 0 }}>৳ <span>{netTotal.toFixed(2)}</span></p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" style={{ flex: 1, padding: '20px', fontSize: '1.2rem', textTransform: 'uppercase', background: '#25D366', color: 'white', borderColor: '#25D366', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }} onClick={sendInvoiceWhatsApp}>
            <MessageCircle size={20}/> Notify Internal Group
          </button>
          <button type="button" className="btn btn-secondary" style={{ flex: 1, padding: '20px', fontSize: '1.2rem', textTransform: 'uppercase', background: '#2563eb', color: 'white', borderColor: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }} onClick={handlePrintInvoice}>
            <Printer size={20}/> PRINT / SAVE AS PDF
          </button>
          <button type="submit" className="btn" style={{ flex: 2, padding: '20px', fontSize: '1.2rem', textTransform: 'uppercase', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
            <Download size={20}/> SAVE RECORD & GENERATE PDF
          </button>
        </div>
      </form>

      {/* History Modal */}
      {isHistoryModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999 }}>
          <div className="animation-fade-in" style={{ background: 'var(--bg-panel)', width: '100%', maxWidth: '600px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 25px 50px rgba(0,0,0,0.5)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '80vh' }}>
            <div style={{ padding: '20px 25px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}><Archive size={18}/> Invoice Ledger History</h2>
              <button onClick={() => setIsHistoryModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: '20px', cursor: 'pointer' }}>×</button>
            </div>
            <div style={{ overflowY: 'auto', padding: '15px' }}>
              {isHistoryLoading ? (
                <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>Loading previous records...</div>
              ) : invoiceHistory.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>No invoices found in the database.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {invoiceHistory.map(inv => (
                    <div key={inv.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '15px', background: 'var(--bg-deep)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                      <div>
                        <div style={{ fontWeight: 'bold', color: 'var(--brand-teal)', fontSize: '14px', marginBottom: '4px' }}>{inv.invoiceNumber}</div>
                        <div style={{ color: 'var(--text-main)', fontSize: '15px', fontWeight: 'bold' }}>{inv.clientName}</div>
                        <div style={{ color: 'var(--text-muted)', fontSize: '12px', marginTop: '4px' }}>Date: {inv.invoiceDate} • Status: <span style={{ color: inv.status === 'Paid' ? '#10b981' : inv.status === 'Cancelled' ? '#ef4444' : 'inherit' }}>{inv.status}</span></div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '10px' }}>
                        <div style={{ fontWeight: 'bold', fontSize: '16px' }}>৳ {inv.netDue !== undefined ? inv.netDue : inv.grandTotal}</div>
                        <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => loadPastInvoice(inv)}>Load & Reprint</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}