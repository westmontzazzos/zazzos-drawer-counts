/* Zazzos print shim. The home-screen app on the newest iPhone software cannot open the print dialog
   (window.print and iframe print do nothing). In that mode only, this turns any print into a PDF and
   opens the phone's Share sheet (Print, Save to Files). In Safari / a computer nothing changes. */
(function(){
  var standalone = false;
  try { standalone = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); } catch(e) {}
  var isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if(!(standalone && isIOS)) return;
  var BASE = (function(){ var s = document.currentScript; return s && s.src ? s.src.replace(/[^\/]*$/, '') : ''; })();
  function load(src){ return new Promise(function(ok, no){ var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function(){ no(new Error('load ' + src)); }; document.head.appendChild(s); }); }
  function libs(){
    var p = [];
    if(!window.html2canvas) p.push(load(BASE + 'vendor/html2canvas.min.js'));
    if(!(window.jspdf && window.jspdf.jsPDF)) p.push(load(BASE + 'vendor/jspdf.umd.min.js'));
    return Promise.all(p);
  }
  function isLandscape(html){ return /@page[^{]*\{[^}]*landscape/i.test(html); }
  function makePdf(html){
    var land = isLandscape(html), FW = land ? 1008 : 768, fr;
    var tm = /<title>([^<]*)<\/title>/i.exec(html);
    var name = ((tm && tm[1]) || 'Zazzos').replace(/[^A-Za-z0-9 _-]+/g, '').trim().replace(/\s+/g, '-') + '.pdf';
    function done(){ try { fr.parentNode.removeChild(fr); } catch(e) {} }
    return libs().then(function(){
      fr = document.createElement('iframe'); fr.setAttribute('aria-hidden', 'true');
      fr.style.cssText = 'position:fixed;top:0;left:-10000px;width:' + FW + 'px;height:1200px;border:0;background:#fff;';
      document.body.appendChild(fr);
      var d = fr.contentDocument; d.open(); d.write(html.replace(/@media\s+print/gi, '@media all')); d.close();
      return new Promise(function(r){ setTimeout(r, 800); }).then(function(){ return d.fonts && d.fonts.ready; }).then(function(){
        return window.html2canvas(d.body, {scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: FW, width: FW, height: Math.ceil(d.documentElement.scrollHeight) + 4});
      });
    }).then(function(canvas){
      done();
      var pdf = new window.jspdf.jsPDF({unit: 'pt', format: 'letter', orientation: land ? 'landscape' : 'portrait'});
      var pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight(), m = 18, iw = pw - 2 * m, ih = ph - 2 * m;
      var s = iw / canvas.width;                  // true size
      var totalH = canvas.height * s;
      if(totalH <= ih * 1.12) {                   // about one page: keep it on one page
        var k = Math.min(1, ih / totalH) * s;
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', m, m, canvas.width * k, canvas.height * k);
      } else {                                     // long: normal pages at true size
        var sliceH = Math.floor(ih / s), y = 0, first = true;
        while(y < canvas.height) {
          var h = Math.min(sliceH, canvas.height - y), c = document.createElement('canvas');
          c.width = canvas.width; c.height = h;
          var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, h); g.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
          if(!first) pdf.addPage();
          pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', m, m, canvas.width * s, h * s);
          first = false; y += h;
        }
      }
      var blob = pdf.output('blob');
      return {blob: blob, file: new File([blob], name, {type: 'application/pdf'}), name: name};
    }).catch(function(e){ done(); throw e; });
  }
  function show(html){
    var old = document.getElementById('zp-shim-ov'); if(old) old.parentNode.removeChild(old);
    var ov = document.createElement('div'); ov.id = 'zp-shim-ov';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:#e9e8e5;display:flex;flex-direction:column;';
    var css = 'min-height:44px;padding:0 18px;border-radius:10px;font:700 16px -apple-system,Helvetica,Arial,sans-serif;';
    var bar = document.createElement('div');
    bar.style.cssText = 'flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;padding:calc(env(safe-area-inset-top,0px) + 8px) 12px 8px;background:#0c0c0c;border-bottom:3px solid #E31010;';
    var cb = document.createElement('button'); cb.type = 'button'; cb.innerHTML = '&#8249; Close'; cb.style.cssText = css + 'border:1px solid rgba(255,255,255,.55);background:transparent;color:#fff;';
    var pb = document.createElement('button'); pb.type = 'button'; pb.textContent = 'Preparing…'; pb.disabled = true; pb.style.cssText = css + 'border:0;background:#E31010;color:#fff;opacity:.6;';
    bar.appendChild(cb); bar.appendChild(pb);
    var pv = document.createElement('iframe'); pv.style.cssText = 'flex:1 1 auto;border:0;background:#fff;width:100%;';
    ov.appendChild(bar); ov.appendChild(pv); document.body.appendChild(ov);
    pv.contentDocument.open(); pv.contentDocument.write(html.replace(/@media\s+print/gi, '@media all')); pv.contentDocument.close();
    cb.onclick = function(){ ov.parentNode && ov.parentNode.removeChild(ov); };
    makePdf(html).then(function(r){
      pb.textContent = '⬆ Print / Share'; pb.disabled = false; pb.style.opacity = '1';
      pb.onclick = function(){
        try { if(navigator.canShare && navigator.canShare({files: [r.file]})) { navigator.share({files: [r.file], title: r.name}).catch(function(){}); return; } } catch(e) {}
        var u = URL.createObjectURL(r.blob), a = document.createElement('a'); a.href = u; a.download = r.name; document.body.appendChild(a); a.click();
      };
    }).catch(function(e){ pb.textContent = 'PDF failed'; try { console.log(e); } catch(x) {} });
  }
  window.zpShimPrint = show;
  // iframes an app builds by hand (no src) and then prints
  var cwDesc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
  if(cwDesc && cwDesc.get) {
    Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {configurable: true, get: function(){
      var w = cwDesc.get.call(this);
      if(!w || this.getAttribute('src') || this.id === 'zp-shim-ov') return w;
      var self = this;
      return new Proxy(w, {
        get: function(t, p){
          if(p === 'print') return function(){ try { show('<!DOCTYPE html>' + self.contentDocument.documentElement.outerHTML); } catch(e) {} };
          var v = t[p]; return typeof v === 'function' ? v.bind(t) : v;
        },
        set: function(t, p, v){ t[p] = v; return true; }
      });
    }});
  }
  // pop-up print windows: window.open('', '_blank') + document.write(html with a print script)
  var realOpen = window.open;
  window.open = function(url){
    if(url) return realOpen.apply(window, arguments);
    var buf = '';
    return {document: {open: function(){}, write: function(h){ buf += h; }, close: function(){ show(buf.replace(/<script[\s\S]*?<\/script>/gi, '')); }}, focus: function(){}, close: function(){}};
  };
  // the page printing itself (apps that fill a hidden print area and call window.print)
  window.print = function(){
    try {
      var c = document.documentElement.cloneNode(true);
      [].forEach.call(c.querySelectorAll('script,#zp-shim-ov'), function(n){ n.parentNode.removeChild(n); });
      var html = '<!DOCTYPE html>' + c.outerHTML;
      show(html);
    } catch(e) {}
    setTimeout(function(){ try { window.dispatchEvent(new Event('afterprint')); } catch(e) {} }, 50);
  };
})();
