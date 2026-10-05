// Browser compatibility layer for the original Electron CRM.
// Keeps the original component calls working when the CRM runs at /crm on the website.
//
// Invoice printing uses a hidden iframe instead of window.open().
// This prevents Chrome from opening a separate about:blank window.

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function safeFilenameTitle(filename) {
  return String(filename || 'EduFile Invoice')
    .replace(/[<>:"/\\|?*]/g, ' ')
    .trim();
}

async function waitForFrameAssets(frameDocument, timeoutMs = 5000) {
  const images = Array.from(frameDocument.images || []);

  if (!images.length) {
    await wait(150);
    return;
  }

  const imagePromises = images.map((img) => {
    if (img.complete) return Promise.resolve();

    return new Promise((resolve) => {
      const done = () => resolve();
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    });
  });

  await Promise.race([
    Promise.all(imagePromises),
    wait(timeoutMs),
  ]);

  await wait(200);
}

async function printHtmlDocument(filename, htmlContent) {
  if (!htmlContent) return printCurrentPage(filename);

  const oldFrame = document.getElementById('edufile-invoice-print-frame');
  if (oldFrame) oldFrame.remove();

  const frame = document.createElement('iframe');
  frame.id = 'edufile-invoice-print-frame';
  frame.setAttribute('title', 'EduFile invoice print');

  Object.assign(frame.style, {
    position: 'fixed',
    right: '0',
    bottom: '0',
    width: '1px',
    height: '1px',
    border: '0',
    opacity: '0',
    pointerEvents: 'none',
    zIndex: '-1',
  });

  document.body.appendChild(frame);

  const frameWindow = frame.contentWindow;
  const frameDocument = frame.contentDocument || frameWindow?.document;

  if (!frameWindow || !frameDocument) {
    frame.remove();
    return {
      status: 'error',
      message: 'Unable to prepare invoice for printing.',
    };
  }

  try {
    frameDocument.open();
    frameDocument.write(htmlContent);
    frameDocument.close();

    try {
      frameDocument.title = safeFilenameTitle(filename);
    } catch {}

    await waitForFrameAssets(frameDocument);

    if (frameDocument.fonts?.ready) {
      try {
        await Promise.race([frameDocument.fonts.ready, wait(1500)]);
      } catch {}
    }

    await wait(150);

    frameWindow.focus();
    frameWindow.print();

    const cleanup = () => {
      try {
        frame.remove();
      } catch {}
    };

    try {
      frameWindow.addEventListener('afterprint', cleanup, { once: true });
    } catch {}

    setTimeout(cleanup, 5000);

    return {
      status: 'success',
      browserPrint: true,
    };
  } catch (error) {
    try {
      frame.remove();
    } catch {}

    console.error('EduFile invoice print failed:', error);

    return {
      status: 'error',
      message: error?.message || 'Browser print failed.',
    };
  }
}

async function printCurrentPage(filename) {
  const previousTitle = document.title;

  try {
    if (filename) document.title = safeFilenameTitle(filename);

    window.print();

    return {
      status: 'success',
      browserPrint: true,
    };
  } catch (error) {
    return {
      status: 'error',
      message: error?.message || 'Browser print failed.',
    };
  } finally {
    setTimeout(() => {
      try {
        document.title = previousTitle;
      } catch {}
    }, 500);
  }
}

// Browser/Hostinger replacement for the Electron PDF API.
// InvoiceView still calls saveInvoicePDF(), but on the website this now:
// 1) saves the Firebase invoice record in InvoiceView;
// 2) renders invoice HTML in a hidden iframe;
// 3) opens the native print dialog;
// 4) NEVER opens about:blank.
if (!window.electronAPI) {
  window.electronAPI = {
    saveInvoicePDF: async (filename, htmlContent) => {
      if (htmlContent) return printHtmlDocument(filename, htmlContent);
      return printCurrentPage(filename);
    },
  };
}

// WhatsApp may intentionally open a separate browser tab.
window.openEdufileWhatsApp = function (message) {
  const url = `https://wa.me/?text=${encodeURIComponent(message || '')}`;
  window.open(url, '_blank', 'noopener,noreferrer');
};
