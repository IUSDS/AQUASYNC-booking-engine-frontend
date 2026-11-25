/* Kokomo Yachts — FareHarbor-Style One-Time Website Embed Script */
(function() {
  document.addEventListener('click', function(e) {
    const target = e.target.closest('a, button, [data-kokomo-widget]');
    if (!target) return;
    const href = target.getAttribute('href') || '';
    const isKokomoBook = href.includes('kokomoyachts.com/book') || 
      href.includes('?item=') || 
      href.includes('?flow=') || 
      target.hasAttribute('data-kokomo-widget') ||
      target.classList.contains('fh-button-flat-blue');

    if (isKokomoBook) {
      e.preventDefault();
      let itemId = 'item-1';
      const match = href.match(/[?&]item=([^&]+)/) || target.dataset.item;
      if (match) itemId = typeof match === 'string' ? match : match[1];

      if (typeof openBookingPopup === 'function') {
        openBookingPopup(itemId, '2026-09-11');
      } else {
        let dlg = document.getElementById('kokomo-embed-dialog');
        if (!dlg) {
          dlg = document.createElement('dialog');
          dlg.id = 'kokomo-embed-dialog';
          dlg.style.cssText = 'width:min(900px, 94vw);max-height:92vh;border:0;border-radius:20px;padding:0;box-shadow:0 25px 60px rgba(0,0,0,0.3);overflow:hidden';
          dlg.innerHTML = '<div style="position:relative"><button style="position:absolute;top:14px;right:16px;z-index:10;background:#fff;border:1px solid #cbd5e1;border-radius:50%;width:32px;height:32px;cursor:pointer" onclick="document.getElementById(\'kokomo-embed-dialog\').close()">✕</button><iframe src="html/booking-widget.html#widget" style="width:100%;height:85vh;border:0"></iframe></div>';
          document.body.appendChild(dlg);
        }
        dlg.showModal();
      }
    }
  });
})();
