(function (root) {
  'use strict';

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDateDisplay(receipt) {
    if (receipt.receivedDisplay) return receipt.receivedDisplay;
    if (root.TelecoopLogic && receipt.receivedDate) {
      return root.TelecoopLogic.formatReceiptDate(receipt.receivedDate);
    }
    return String(receipt.receivedDate || '');
  }

  function formatAmountDisplay(receipt) {
    if (root.TelecoopLogic) {
      return root.TelecoopLogic.formatCurrencyPHP(receipt.amount);
    }
    return '₱' + Number(receipt.amount || 0).toFixed(2);
  }

  /**
   * Renders the thermal-style Acknowledgement Receipt HTML into containerEl.
   */
  function renderReceiptPreview(containerEl, receipt) {
    if (!containerEl || !receipt) return;

    const receivedDisplay = formatDateDisplay(receipt);
    const amountDisplay = formatAmountDisplay(receipt);
    const remarksHtml = receipt.remarks
      ? `<div class="rcpt-row"><span>Remarks :</span><span class="rcpt-bold">${escapeHtml(receipt.remarks)}</span></div>`
      : '';

    containerEl.innerHTML = `
      <div class="rcpt-paper">
        <div class="rcpt-center rcpt-title">TELECOOP SAN LEONARDO</div>
        <div class="rcpt-center rcpt-subtitle">Telecommunication Service Cooperative</div>
        <div class="rcpt-divider"></div>
        <div class="rcpt-center rcpt-heading">Acknowledgement Receipt</div>
        <div class="rcpt-row"><span>Receipt No :</span><span class="rcpt-bold">${escapeHtml(receipt.receiptNo)}</span></div>
        <div class="rcpt-row"><span>Received Date :</span><span>${escapeHtml(receivedDisplay)}</span></div>
        <div class="rcpt-divider"></div>
        <div class="rcpt-row"><span>Account No :</span><span>${escapeHtml(receipt.accountNumber)}</span></div>
        <div class="rcpt-row"><span>Name :</span><span class="rcpt-bold rcpt-right-wrap">${escapeHtml(receipt.fullname)}</span></div>
        <div class="rcpt-row"><span>Plan :</span><span>${escapeHtml(receipt.membershipLevel)}</span></div>
        <div class="rcpt-row"><span>Billing Period :</span><span>${escapeHtml(receipt.month + ' ' + receipt.year)}</span></div>
        <div class="rcpt-row"><span>Due Date :</span><span>${escapeHtml(receipt.dueDate)}</span></div>
        <div class="rcpt-row"><span>Mode :</span><span>CASH</span></div>
        ${remarksHtml}
        <div class="rcpt-divider"></div>
        <div class="rcpt-row rcpt-total"><span>AMOUNT PAID :</span><span>${escapeHtml(amountDisplay)}</span></div>
        <div class="rcpt-double-divider"></div>
        <div class="rcpt-center rcpt-footer">Thank you for your payment!</div>
        <div class="rcpt-double-divider"></div>
        <div class="rcpt-center rcpt-reg">CDA REG. # : 9520-100300031671</div>
        <div class="rcpt-center rcpt-reg">T.I.N : 776-398-287-000</div>
      </div>
    `;
  }

  /**
   * Wraps right-aligned text within maxWidth on a canvas context.
   */
  function wrapTextLines(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const lines = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = current + ' ' + words[i];
      if (ctx.measureText(next).width <= maxWidth) {
        current = next;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
    return lines;
  }

  /**
   * Generates a 2x HiDPI PNG canvas of the Acknowledgement Receipt and triggers download.
   */
  function buildReceiptCanvas(receipt) {
    const scale = 2;
    const width = 380;
    const padX = 24;
    const lineH = 22;

    const receivedDisplay = formatDateDisplay(receipt);
    const amountDisplay = formatAmountDisplay(receipt);

    // Measure wrapped name lines first so height is exact
    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    mCtx.font = 'bold 13px "Courier New", Courier, monospace';
    const maxNameWidth = width - padX * 2 - 80;
    const nameLines = wrapTextLines(mCtx, receipt.fullname, maxNameWidth);

    const extraRows = (receipt.remarks ? 1 : 0) + (nameLines.length - 1);
    const height = 430 + extraRows * lineH;

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    // Crisp receipt paper background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#0f172a';

    let y = 34;

    function drawCenter(txt, font, color, advance) {
      ctx.font = font;
      ctx.fillStyle = color || '#0f172a';
      ctx.textAlign = 'center';
      ctx.fillText(String(txt), width / 2, y);
      y += advance;
    }

    function drawDashed(isDouble) {
      ctx.strokeStyle = isDouble ? '#334155' : '#94a3b8';
      ctx.lineWidth = 1;
      if (isDouble) {
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(padX, y - 8);
        ctx.lineTo(width - padX, y - 8);
        ctx.moveTo(padX, y - 4);
        ctx.lineTo(width - padX, y - 4);
        ctx.stroke();
        y += 14;
      } else {
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(padX, y - 6);
        ctx.lineTo(width - padX, y - 6);
        ctx.stroke();
        ctx.setLineDash([]);
        y += 14;
      }
    }

    function drawKV(label, value, boldVal, fontSize) {
      const sz = fontSize || 13;
      ctx.fillStyle = '#0f172a';
      ctx.font = sz + 'px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(label, padX, y);

      ctx.font = (boldVal ? 'bold ' : '') + sz + 'px "Courier New", Courier, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(String(value), width - padX, y);
      y += lineH;
    }

    drawCenter('TELECOOP SAN LEONARDO', 'bold 17px "Courier New", Courier, monospace', '#0f172a', 20);
    drawCenter('Telecommunication Service Cooperative', '11px "Courier New", Courier, monospace', '#475569', 18);
    drawDashed(false);

    drawCenter('Acknowledgement Receipt', 'bold 14px "Courier New", Courier, monospace', '#0f172a', 22);
    drawKV('Receipt No :', receipt.receiptNo, true);
    drawKV('Received Date :', receivedDisplay, false);
    drawDashed(false);

    drawKV('Account No :', receipt.accountNumber, false);

    // Name row (multi-line safe)
    ctx.fillStyle = '#0f172a';
    ctx.font = '13px "Courier New", Courier, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('Name :', padX, y);
    ctx.font = 'bold 13px "Courier New", Courier, monospace';
    ctx.textAlign = 'right';
    for (let i = 0; i < nameLines.length; i++) {
      ctx.fillText(nameLines[i], width - padX, y);
      y += lineH;
    }

    drawKV('Plan :', receipt.membershipLevel, false);
    drawKV('Billing Period :', receipt.month + ' ' + receipt.year, false);
    drawKV('Due Date :', receipt.dueDate, false);
    drawKV('Mode :', 'CASH', false);
    if (receipt.remarks) {
      drawKV('Remarks :', receipt.remarks, true);
    }

    drawDashed(false);
    y += 2;
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 15px "Courier New", Courier, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('AMOUNT PAID :', padX, y);
    ctx.textAlign = 'right';
    ctx.fillText(amountDisplay, width - padX, y);
    y += 24;

    drawDashed(true);
    drawCenter('Thank you for your payment!', '12px "Courier New", Courier, monospace', '#52525b', 18);
    drawDashed(true);
    drawCenter('CDA REG. # : 9520-100300031671', 'bold 12px "Courier New", Courier, monospace', '#0a0a0a', 18);
    drawCenter('T.I.N : 776-398-287-000', 'bold 12px "Courier New", Courier, monospace', '#0a0a0a', 16);

    return canvas;
  }

  function getReceiptFileName(receipt) {
    if (root.TelecoopLogic && typeof root.TelecoopLogic.buildReceiptFileName === 'function') {
      return root.TelecoopLogic.buildReceiptFileName(receipt);
    }
    return 'TELECOOP-Receipt-' + (receipt && receipt.receiptNo ? receipt.receiptNo : '0') + '.png';
  }

  function getReceiptPngBase64(receipt) {
    if (!receipt) return null;
    const canvas = buildReceiptCanvas(receipt);
    const dataUrl = canvas.toDataURL('image/png');
    const base64 = root.TelecoopLogic && typeof root.TelecoopLogic.stripDataUrlPrefix === 'function'
      ? root.TelecoopLogic.stripDataUrlPrefix(dataUrl)
      : dataUrl.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();
    return {
      fileName: getReceiptFileName(receipt),
      base64: base64,
      dataUrl: dataUrl
    };
  }

  function isInAppBrowser() {
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
    return /FBAN|FBAV|FB_IAB|Messenger|Instagram|Line\/|Twitter|Snapchat/i.test(ua);
  }

  function dataUrlToBlob(dataUrl) {
    const parts = String(dataUrl).split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const binary = atob(parts[1]);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }

  function showLongPressSaveImage(previewHostEl, dataUrl, fileName) {
    if (!previewHostEl) return;
    previewHostEl.innerHTML = `
      <div class="rcpt-save-banner">
        Press &amp; hold the receipt image below, then tap <strong>Save Image</strong>
      </div>
      <div class="rcpt-save-img-wrap">
        <img src="${dataUrl}" alt="${escapeHtml(fileName)}" class="rcpt-save-img" />
      </div>
    `;
  }

  async function downloadReceiptPng(receipt, previewHostEl) {
    if (!receipt) return false;
    const png = getReceiptPngBase64(receipt);
    const blob = dataUrlToBlob(png.dataUrl);

    // 1. Mobile Web Share API (native iOS/Android Save Image or Send to Messenger)
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File === 'function') {
      try {
        const file = new File([blob], png.fileName, { type: 'image/png' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'TELECOOP Receipt #' + receipt.receiptNo
          });
          return true;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return false;
        // Fall through to in-app / anchor download fallback
      }
    }

    // 2. Messenger / Facebook / Instagram in-app browsers block <a download>;
    //    show the rendered PNG <img> so long-press -> Save Image always works.
    if (isInAppBrowser()) {
      showLongPressSaveImage(previewHostEl, png.dataUrl, png.fileName);
      return true;
    }

    // 3. Standard Blob download for Desktop & regular mobile browsers
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = png.fileName;
    link.href = blobUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    return true;
  }

  root.TelecoopReceipt = {
    renderReceiptPreview: renderReceiptPreview,
    buildReceiptCanvas: buildReceiptCanvas,
    getReceiptPngBase64: getReceiptPngBase64,
    downloadReceiptPng: downloadReceiptPng,
    isInAppBrowser: isInAppBrowser
  };
})(typeof self !== 'undefined' ? self : this);
