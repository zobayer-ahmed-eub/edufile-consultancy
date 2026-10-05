// Browser compatibility layer for the original Electron CRM.
// Keeps the original component calls working when the CRM runs at /crm on the website.
//
// IMPORTANT:
// Do not use window.open() for invoice/document printing in the web build.
// Chrome creates a separate about:blank window/tab when window.open() is used.
// This version prints HTML inside a hidden same-origin iframe instead.

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function safeFilenameTitle(filename) {
  return String(filename || 'EduFile Document')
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

  // Give the browser one extra render cycle after remote images settle.
  await wait(200);
}

async function printHtmlDocument(filename, htmlContent) {
  if (!htmlContent) {
    return printCurrentPage(filename);
  }

  // Remove any stale print frame from an earlier print attempt.
  const existing = document.getElementById('edufile-print-frame');
  if (existing) existing.remove();

  const frame = document.createElement('iframe');
  frame.id = 'edufile-print-frame';
  frame.setAttribute('title', 'EduFile print document');

  // Keep the frame out of sight, but do NOT use display:none because
  // Chromium may refuse to print a non-rendered frame.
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
      message: 'Unable to prepare the document for printing.',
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

    // Make sure fonts/layout have finished before opening native print.
    if (frameDocument.fonts?.ready) {
      try {
        await Promise.race([frameDocument.fonts.ready, wait(1500)]);
      } catch {}
    }

    await wait(150);

    frameWindow.focus();
    frameWindow.print();

    // afterprint is not perfectly consistent across browsers,
    // so use both the event and a fallback timer.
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

    console.error('EduFile browser print failed:', error);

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
    // Restore the CRM tab title after the print dialog opens.
    setTimeout(() => {
      try {
        document.title = previousTitle;
      } catch {}
    }, 500);
  }
}

// In the Hostinger/browser version there is no native Electron bridge.
// Keep the original CRM calls working by exposing the same method name.
if (!window.electronAPI) {
  window.electronAPI = {
    saveInvoicePDF: async (filename, htmlContent) => {
      if (htmlContent) {
        return printHtmlDocument(filename, htmlContent);
      }

      return printCurrentPage(filename);
    },
  };
}

// WhatsApp is the ONLY place in this bridge where opening a new tab is intended.
window.openEdufileWhatsApp = function (message) {
  const url = `https://wa.me/?text=${encodeURIComponent(message || '')}`;
  window.open(url, '_blank', 'noopener,noreferrer');
};
