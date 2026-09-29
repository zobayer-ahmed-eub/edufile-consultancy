// Browser compatibility layer for the original Electron CRM.
// Keeps the original component calls working when the CRM runs at /crm on the website.

function wait(ms){ return new Promise(resolve => setTimeout(resolve, ms)) }

async function printHtmlDocument(filename, htmlContent){
  const w = window.open('', '_blank', 'noopener,noreferrer,width=980,height=900')
  if(!w) return {status:'error', message:'Pop-up blocked. Allow pop-ups for this site and try again.'}
  w.document.open()
  w.document.write(htmlContent)
  w.document.close()
  await wait(600)
  try { w.document.title = filename || 'Edufile Document' } catch {}
  w.focus()
  w.print()
  return {status:'success', browserPrint:true}
}

async function printCurrentPage(filename){
  try { document.title = filename || document.title } catch {}
  window.print()
  return {status:'success', browserPrint:true}
}

if(!window.electronAPI){
  window.electronAPI = {
    saveInvoicePDF: async (filename, htmlContent) => {
      if(htmlContent) return printHtmlDocument(filename, htmlContent)
      return printCurrentPage(filename)
    }
  }
}

// Make WhatsApp links browser-friendly while still opening the installed app when supported.
window.openEdufileWhatsApp = function(message){
  const url = `https://wa.me/?text=${encodeURIComponent(message || '')}`
  window.open(url, '_blank', 'noopener,noreferrer')
}
