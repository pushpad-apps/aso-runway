/* Aso Runway — runway stage, lookbook, bag. Data lives in data.js (window.ASO). */
(function () {
  "use strict";
  var D = window.ASO;
  var looks = D.looks;
  var byId = {};
  looks.forEach(function (l) { byId[l.id] = l; });
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var page = document.body.getAttribute("data-page");
  var qs = new URLSearchParams(location.search);
  if (+qs.get("dwell") >= 2000) D.dwell = +qs.get("dwell"); // e.g. ?dwell=4000 for a quicker show

  /* ---------- helpers ---------- */
  function naira(n) { return "₦" + n.toLocaleString("en-NG"); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function total(l) { return l.pieces.reduce(function (s, p) { return s + p.price; }, 0); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var activeVariant = {};
  function currentVariant(l) {
    if (!l || !l.variants || !l.variants.length) return null;
    var id = activeVariant[l.id];
    if (id) {
      var match = l.variants.find(function (v) { return v.id === id; });
      if (match) return match;
    }
    return l.variants[0];
  }
  function currentModel(l) {
    var v = currentVariant(l);
    return (v && v.model) || (l && l.model) || null;
  }
  function modelSpecText(l) {
    var m = currentModel(l);
    if (!m) return "";
    var parts = [];
    if (m.height && m.cm) parts.push("Model is " + m.height + " (" + m.cm + " cm)");
    else if (m.height) parts.push("Model is " + m.height);
    else if (m.cm) parts.push("Model is " + m.cm + " cm");
    if (m.size) parts.push("wearing " + m.size);
    return parts.join(" · ");
  }
  function pieceSizes(p) {
    return (p && p.sizes && p.sizes.length) ? p.sizes : (D.sizes && D.sizes.length ? D.sizes : ["S", "M", "L", "XL", "Custom"]);
  }
  function defaultSize(l, p) {
    var sizes = pieceSizes(p);
    var m = currentModel(l);
    var ms = m && m.size;
    if (ms && sizes.indexOf(ms) >= 0) return ms;
    if (sizes.indexOf("M") >= 0) return "M";
    return sizes[0];
  }
  function syncSizeRow(row, targetSize) {
    if (!row) return;
    row.querySelectorAll(".size-pill").forEach(function (o) {
      o.setAttribute("aria-pressed", o.dataset.size === targetSize ? "true" : "false");
    });
  }
  function buildBodyToggle(l, onChange) {
    if (!l || !l.variants || l.variants.length < 2) return null;
    var cur = currentVariant(l);
    var wrap = el("div", "body-toggle");
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", "Switch model body type");
    wrap.appendChild(el("span", "body-toggle-label", "Body"));
    l.variants.forEach(function (v) {
      var btn = el("button", "body-pill", esc(v.label));
      btn.type = "button";
      btn.dataset.variant = v.id;
      btn.setAttribute("aria-pressed", cur && cur.id === v.id ? "true" : "false");
      btn.addEventListener("click", function () {
        if (btn.getAttribute("aria-pressed") === "true") return;
        activeVariant[l.id] = v.id;
        wrap.querySelectorAll(".body-pill").forEach(function (o) {
          o.setAttribute("aria-pressed", o === btn ? "true" : "false");
        });
        if (onChange) onChange(v);
      });
      wrap.appendChild(btn);
    });
    return wrap;
  }
  function buildSizeRow(sizes, selected, onSelect, labelPrefix) {
    var row = el("div", "size-row");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", labelPrefix ? "Size for " + labelPrefix : "Select size");
    sizes.forEach(function (sz) {
      var btn = el("button", "size-pill", esc(sz));
      btn.type = "button";
      btn.dataset.size = sz;
      btn.setAttribute("aria-pressed", sz === selected ? "true" : "false");
      btn.addEventListener("click", function () {
        if (btn.getAttribute("aria-pressed") === "true") return;
        row.querySelectorAll(".size-pill").forEach(function (o) {
          o.setAttribute("aria-pressed", o === btn ? "true" : "false");
        });
        if (onSelect) onSelect(sz);
      });
      row.appendChild(btn);
    });
    return row;
  }
  function copyText(text, onDone) {
    function fallback() {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      } catch (e) {}
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { if (onDone) onDone(); }, function () { fallback(); if (onDone) onDone(); });
    } else {
      fallback();
      if (onDone) onDone();
    }
  }
  function stillUrl(l) {
    var v = currentVariant(l);
    return (v && v.still) || ("assets/looks/look-" + l.id + ".webp");
  }
  // Clips are "stacked alpha" MP4s: colour in the top half, the transparency mask in the bottom half.
  // A small WebGL shader puts them back together, so a walking model has real transparency in every
  // browser, Safari included. Without WebGL the white-backed MP4 is used, multiplied onto the white stage.
  var GL_OK = (function () {
    try {
      var c = document.createElement("canvas");
      var g = c.getContext("webgl", { premultipliedAlpha: true });
      if (!g) return false;
      var ext = g.getExtension("WEBGL_lose_context");
      if (ext) ext.loseContext();
      return true;
    } catch (e) { return false; }
  })();
  function clipUrl(l, useGl, overrideBase) {
    if (overrideBase) return overrideBase + (useGl ? "-alpha.mp4" : ".mp4") + "?v=13";
    var v = currentVariant(l);
    var base = (v && v.clipBase) ? v.clipBase : ("assets/looks/look-" + l.id);
    return base + (useGl ? "-alpha.mp4" : ".mp4");
  }
  function alphaPlayer(canvas) {
    var gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true });
    if (!gl) return null;
    var lost = false;
    canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); lost = true; }, false);
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, "attribute vec2 p;varying vec2 uv;void main(){uv=vec2((p.x+1.)/2.,(1.-p.y)/2.);gl_Position=vec4(p,0.,1.);}"));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, "precision mediump float;uniform sampler2D t;varying vec2 uv;void main(){vec3 c=texture2D(t,vec2(uv.x,clamp(uv.y*.5,.002,.497))).rgb;float a=texture2D(t,vec2(uv.x,clamp(.5+uv.y*.5,.503,.998))).r;a=smoothstep(.04,.96,a);gl_FragColor=vec4(c*a,a);}"));
    gl.linkProgram(prog); gl.useProgram(prog);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    var on = false, vid = null, firstCb = null, rafId = 0, vfcId = 0;
    function cancelNext() {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (vfcId && vid && vid.cancelVideoFrameCallback) { vid.cancelVideoFrameCallback(vfcId); vfcId = 0; }
    }
    function schedule() {
      if (!on || !vid) return;
      if (vid.requestVideoFrameCallback) vfcId = vid.requestVideoFrameCallback(draw);
      else rafId = requestAnimationFrame(draw);
    }
    function draw() {
      rafId = 0; vfcId = 0;
      if (!on || !vid || lost || gl.isContextLost()) { lost = true; on = false; return; }
      if (vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
        var h = Math.floor(vid.videoHeight / 2);
        if (canvas.width !== vid.videoWidth || canvas.height !== h) {
          canvas.width = vid.videoWidth; canvas.height = h;
          gl.viewport(0, 0, canvas.width, canvas.height);
        }
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, vid);
          gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          if (firstCb) { var cb = firstCb; firstCb = null; cb(); }
        } catch (e) {}
      }
      schedule();
    }
    function clear() {
      if (lost || gl.isContextLost()) { lost = true; return; }
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    }
    return {
      start: function (video, onFirstFrame) {
        cancelNext();
        vid = video;
        firstCb = onFirstFrame || null;
        on = true;
        draw();
      },
      stop: function () { on = false; firstCb = null; cancelNext(); },
      clear: clear,
      isLost: function () { return lost || gl.isContextLost(); }
    };
  }

  // A piece's thumbnail: standalone product photo (p.img) when available, otherwise a crop of its look's still.
  function thumb(node, l, p, aspect) {
    if (p.img) {
      node.style.backgroundImage = "url(" + p.img + ")";
      node.style.backgroundSize = "cover";
      node.style.backgroundPosition = "center";
      node.setAttribute("role", "img");
      node.setAttribute("aria-label", p.name + " from look " + l.n);
      return;
    }
    var m = l.meta, f = m.fig;
    var fw = f[2] - f[0], fh = f[3] - f[1];
    var cw = p.crop[2] * fw, ch = p.crop[3] * fh;
    var cx = f[0] + (p.crop[0] + p.crop[2] / 2) * fw, cy = f[1] + (p.crop[1] + p.crop[3] / 2) * fh;
    if (cw / ch > aspect) ch = cw / aspect; else cw = ch * aspect; // grow to the box's shape
    cw *= 1.08; ch *= 1.08;
    var x = Math.min(Math.max(cx - cw / 2, 0), m.w - cw), y = Math.min(Math.max(cy - ch / 2, 0), m.h - ch);
    node.style.backgroundImage = "url(" + stillUrl(l) + ")";
    node.style.backgroundSize = (m.w / cw * 100) + "% auto";
    node.style.backgroundPosition = (m.w - cw > 0 ? x / (m.w - cw) * 100 : 50) + "% " + (m.h - ch > 0 ? y / (m.h - ch) * 100 : 50) + "%";
    node.setAttribute("role", "img");
    node.setAttribute("aria-label", p.name + " from look " + l.n);
  }

  /* ---------- bag (kept in this browser) ---------- */
  var KEY = "aso-runway-bag";
  function bagKey(lookId, pieceIdx, size) { return lookId + ":" + pieceIdx + ":" + size; }
  function readBag() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY)) || [];
      if (!Array.isArray(raw)) return [];
      var out = [];
      raw.forEach(function (x) {
        if (!x || !x.k || !(x.q > 0)) return;
        var parts = String(x.k).split(":");
        var lookId = parts[0], pieceIdx = +parts[1];
        var l = byId[lookId], p = l && l.pieces[pieceIdx];
        if (!l || !p) return;
        var sz = x.size || (parts.length >= 3 ? parts.slice(2).join(":") : defaultSize(l, p));
        var nk = bagKey(lookId, pieceIdx, sz);
        var existing = out.find(function (y) { return y.k === nk; });
        if (existing) existing.q += x.q;
        else out.push({ k: nk, lookId: lookId, pieceIdx: pieceIdx, size: sz, q: x.q });
      });
      return out;
    } catch (e) { return []; }
  }
  function writeBag(b) { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) {} paintCount(true); }
  function addToBag(lookId, pieceIdx, size) {
    var l = byId[lookId], p = l && l.pieces[pieceIdx];
    if (!l || !p) return;
    var sz = size || defaultSize(l, p);
    var b = readBag(), k = bagKey(lookId, pieceIdx, sz);
    var line = b.find(function (x) { return x.k === k; });
    if (line) line.q += 1; else b.push({ k: k, lookId: lookId, pieceIdx: pieceIdx, size: sz, q: 1 });
    writeBag(b);
  }
  function bagCount() { return readBag().reduce(function (s, x) { return s + x.q; }, 0); }
  function paintCount(bump) {
    document.querySelectorAll(".bag-count").forEach(function (c) {
      c.textContent = bagCount();
      if (bump && !reduce) { c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump"); }
    });
  }
  paintCount(false);

  var toastEl = document.querySelector(".toast"), toastT;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg; toastEl.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove("show"); }, 2200);
  }

  var ICON = {
    plus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v12M2 8h12" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>',
    check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>',
    close: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>'
  };

  /* ---------- the procession: figures placed in depth slots ---------- */
  // slots[k] = [x (% of stage width), scale, blur px, opacity]; slot 0 is in front.
  function Procession(stage, opts) {
    this.stage = stage; this.opts = opts; this.list = []; this.front = 0; this.figs = {};
    this.onFront = opts.onFront || function () {};
    this._video = null; this._cv = null; this._player = null;
    this._activeId = null; this._playTimer = null; this._stopTimer = null; this._playSeq = 0;
  }
  Procession.prototype.slots = function () {
    var w = this.stage.clientWidth;
    return w < 720 ? this.opts.slotsSmall : (w < 1100 && this.opts.slotsMid) ? this.opts.slotsMid : this.opts.slots;
  };
  Procession.prototype.build = function (ids) {
    var self = this;
    this.list = ids;
    ids.forEach(function (id) {
      if (self.figs[id]) return;
      var l = byId[id];
      var b = el("button", "fig gone");
      b.type = "button";
      b.style.setProperty("--ar", (l.meta.w / l.meta.h).toFixed(4));
      b.style.setProperty("--cx", (((l.meta.fig[0] + l.meta.fig[2]) / 2) / l.meta.w).toFixed(4));
      var img = el("img"); img.src = stillUrl(l); img.alt = ""; img.decoding = "async"; img.draggable = false;
      b.appendChild(img);
      var f = l.meta.fig, hit = el("span", "hit");
      hit.style.left = (f[0] / l.meta.w * 100) + "%"; hit.style.top = (f[1] / l.meta.h * 100) + "%";
      hit.style.width = ((f[2] - f[0]) / l.meta.w * 100) + "%"; hit.style.height = ((f[3] - f[1]) / l.meta.h * 100) + "%";
      b.appendChild(hit);
      b.addEventListener("click", function () {
        var k = self.slotOf(id);
        if (k === 0) self.opts.onOpen(l); else if (k > 0) self.go(self.list.indexOf(id));
      });
      self.stage.appendChild(b);
      self.figs[id] = b;
    });
    Object.keys(this.figs).forEach(function (id) {
      if (ids.indexOf(id) < 0) { self.stopClip(id); self.figs[id].className = "fig gone"; self.figs[id].tabIndex = -1; }
    });
  };
  Procession.prototype.slotOf = function (id) {
    var i = this.list.indexOf(id); if (i < 0) return -9;
    var n = this.list.length;
    return (i - this.front + n) % n;
  };
  Procession.prototype.layout = function (exiting) {
    var self = this, S = this.slots(), n = this.list.length;
    this.list.forEach(function (id) {
      var b = self.figs[id], k = self.slotOf(id), l = byId[id];
      var s;
      if (id === exiting) s = self.opts.exit;
      else if (k < S.length) s = S[k];
      else s = self.opts.enter;
      b.classList.remove("gone");
      b.classList.toggle("exiting", id === exiting);
      b.dataset.slot = k;
      b.style.setProperty("--x", s[0] + "%");
      b.style.setProperty("--s", s[1]);
      b.style.setProperty("--b", s[2] + "px");
      b.style.setProperty("--o", s[3]);
      b.style.setProperty("--z", 50 - (id === exiting ? -10 : k));
      var visible = id !== exiting && k < S.length && s[3] > 0;
      b.tabIndex = visible ? 0 : -1;
      b.setAttribute("aria-hidden", visible ? "false" : "true");
      b.setAttribute("aria-label", k === 0
        ? "Look " + l.n + ", " + l.title + ". Open its pieces"
        : "Bring look " + l.n + ", " + l.title + ", to the front");
      // the first look past the back slot waits off stage without a transition
      if (k >= S.length && id !== exiting) { b.style.transition = "none"; requestAnimationFrame(function () { b.style.transition = ""; }); }
    });
    if (n === 1) return;
  };
  Procession.prototype.go = function (i, instant) {
    var n = this.list.length; if (!n) return;
    var prevId = this.list[this.front];
    this.front = (i % n + n) % n;
    var curId = this.list[this.front];
    if (prevId && prevId !== curId) this.stopClip(prevId);
    var exiting = (!instant && prevId && prevId !== curId && this.slotOf(prevId) === n - 1) ? prevId : null;
    this.layout(exiting);
    if (exiting) {
      var self = this;
      setTimeout(function () { if (self.slotOf(exiting) === n - 1) { var b = self.figs[exiting]; b.style.transition = "none"; self.layout(); requestAnimationFrame(function () { b.style.transition = ""; }); } }, parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--walk")) || 1500);
    }
    var curLook = byId[curId];
    this.onFront(curLook, this.front, n);
    if (this.opts.autoSpin360 && curLook && curLook.spin360) {
      this.playClip(curId, instant ? 0 : 700, { clipBase: curLook.spin360, loop: true });
    } else {
      this.playClip(curId, instant ? 0 : 700);
    }
  };
  Procession.prototype.next = function () { this.go(this.front + 1); };
  Procession.prototype.prev = function () { this.go(this.front - 1); };
  Procession.prototype.playClip = function (id, delay, opts) {
    if (reduce || !this.opts.clips) return;
    opts = opts || {};
    var variant = currentVariant(byId[id]);
    if (!opts.clipBase && variant && variant.hasClip === false) { this.stopClip(id); return; }
    var self = this, b = this.figs[id];
    if (!b) return;
    clearTimeout(this._playTimer);
    clearTimeout(this._stopTimer);
    this._activeId = id;
    var seq = ++this._playSeq;
    this._playTimer = setTimeout(function () {
      if (seq !== self._playSeq || self.slotOf(id) !== 0) return;
      var v = self._video;
      if (!v) {
        v = el("video"); v.muted = true; v.playsInline = true; v.preload = "auto";
        v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true");
        self._video = v;
      }
      v.loop = !!opts.loop;
      if (self._player) self._player.stop();
      var useGl = false;
      if (GL_OK) {
        if (!self._player || self._player.isLost()) {
          self._cv = el("canvas"); self._cv.setAttribute("aria-hidden", "true");
          self._player = alphaPlayer(self._cv);
        }
        if (self._player && !self._player.isLost()) {
          useGl = true;
          v.classList.add("source");
          b.classList.remove("blend");
          self._player.clear();
          b.appendChild(v);
          b.appendChild(self._cv);
        }
      }
      if (!useGl) {
        v.classList.remove("source");
        b.classList.add("blend");
        b.appendChild(v);
      }
      var url = clipUrl(byId[id], useGl, opts.clipBase);
      if (v.dataset.url !== url) {
        v.dataset.url = url;
        v.src = url;
        v.load();
      } else {
        try { v.currentTime = 0; } catch (e) {}
      }
      var reveal = function () {
        if (seq !== self._playSeq || self.slotOf(id) !== 0) return;
        b.classList.add("playing");
      };
      var on = function () {
        if (seq !== self._playSeq || self.slotOf(id) !== 0) return;
        if (useGl && self._player && !self._player.isLost()) {
          self._player.start(v, reveal);
        } else if (v.readyState >= 2 && v.videoWidth > 0) {
          reveal();
        } else {
          v.addEventListener("loadeddata", reveal, { once: true });
        }
      };
      var p = v.play();
      if (p && p.then) p.then(on).catch(function () {}); else on();
    }, delay);
  };
  Procession.prototype.stopClip = function (id) {
    var b = this.figs[id]; if (!b) return;
    b.classList.remove("playing");
    if (this._activeId !== id) return;
    clearTimeout(this._playTimer);
    clearTimeout(this._stopTimer);
    var self = this, seq = ++this._playSeq;
    this._stopTimer = setTimeout(function () {
      if (seq !== self._playSeq) return;
      if (self._video) { self._video.loop = false; self._video.pause(); }
      if (self._player) self._player.stop();
    }, 300);
  };

  /* ---------- virtual try-on modal ---------- */
  var TRYON_URL = (D && D.tryOnUrl) || "";
  var tryOnState = null;

  function resizeImageToJpeg(file, maxDim, quality, cb) {
    var reader = new FileReader();
    reader.onerror = function () { cb(new Error("Could not read that image file.")); };
    reader.onload = function () {
      var img = new Image();
      img.onerror = function () { cb(new Error("Please upload a valid image (JPEG, PNG, or WebP).")); };
      img.onload = function () {
        var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        if (!w || !h) { cb(new Error("Could not read image dimensions.")); return; }
        var scale = Math.min(1, maxDim / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
        var c = document.createElement("canvas");
        c.width = cw; c.height = ch;
        var ctx = c.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        try {
          var dataUrl = c.toDataURL("image/jpeg", quality);
          var base64 = dataUrl.split(",")[1] || "";
          cb(null, { dataUrl: dataUrl, base64: base64 });
        } catch (err) {
          cb(new Error("Could not process that image."));
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function ensureTryOnModal() {
    if (tryOnState) return tryOnState;
    var modal = el("div", "tryon-modal");
    modal.hidden = true;
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-hidden", "true");
    modal.setAttribute("aria-labelledby", "tryon-title");

    var card = el("div", "tryon-card");
    var closeBtn = el("button", "close", ICON.close);
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Close virtual try-on");

    var eyebrow = el("p", "eyebrow", "Virtual Try-On");
    var titleEl = el("h2", ""); titleEl.id = "tryon-title";
    var subEl = el("p", "tryon-sub", "Upload a clear front-facing photo of yourself");

    var drop = el("label", "tryon-drop");
    drop.innerHTML = '<strong>Upload or drop your photo</strong><span>Clear front-facing portrait · JPEG or PNG</span>';
    var fileInput = el("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.setAttribute("aria-label", "Upload a clear front-facing photo of yourself");
    drop.appendChild(fileInput);

    var preview = el("div", "tryon-preview");
    var lookImg = el("img"); lookImg.alt = "Selected look";
    var userImg = el("img"); userImg.alt = "Your uploaded photo"; userImg.hidden = true;
    preview.appendChild(lookImg);
    preview.appendChild(userImg);

    var goBtn = el("button", "btn wide", "Generate my look");
    goBtn.type = "button";
    goBtn.disabled = true;

    var spinner = el("div", "tryon-spinner", "Styling your look — ~10s...");
    spinner.hidden = true;

    var result = el("div", "tryon-result");
    result.hidden = true;
    var resultImg = el("img"); resultImg.alt = "Your virtual try-on result";
    var resultActions = el("div");
    resultActions.style.cssText = "display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:12px;";
    var dlLink = el("a", "btn small", "Download photo");
    dlLink.download = "aso-runway-tryon.png";
    var resetBtn = el("button", "btn small ghost", "Try another photo");
    resetBtn.type = "button";
    resultActions.appendChild(dlLink);
    resultActions.appendChild(resetBtn);
    result.appendChild(resultImg);
    result.appendChild(resultActions);

    var quotaEl = el("p", "tryon-quota");
    quotaEl.setAttribute("role", "status");
    quotaEl.setAttribute("aria-live", "polite");

    card.appendChild(closeBtn);
    card.appendChild(eyebrow);
    card.appendChild(titleEl);
    card.appendChild(subEl);
    card.appendChild(drop);
    card.appendChild(preview);
    card.appendChild(goBtn);
    card.appendChild(spinner);
    card.appendChild(result);
    card.appendChild(quotaEl);
    modal.appendChild(card);
    document.body.appendChild(modal);

    var st = {
      modal: modal,
      look: null,
      photoBase64: "",
      busy: false,
      lastFocus: null,
      onCloseCb: null
    };

    function resetUpload() {
      st.photoBase64 = "";
      fileInput.value = "";
      userImg.hidden = true;
      userImg.removeAttribute("src");
      result.hidden = true;
      spinner.hidden = true;
      drop.hidden = false;
      preview.hidden = false;
      goBtn.hidden = false;
      goBtn.disabled = true;
    }

    function handleFile(file) {
      if (!file) return;
      quotaEl.textContent = "";
      resizeImageToJpeg(file, 1024, 0.85, function (err, res) {
        if (err) {
          quotaEl.textContent = err.message;
          return;
        }
        st.photoBase64 = res.base64;
        userImg.src = res.dataUrl;
        userImg.hidden = false;
        result.hidden = true;
        goBtn.hidden = false;
        goBtn.disabled = false;
      });
    }

    fileInput.addEventListener("change", function () {
      if (fileInput.files && fileInput.files[0]) handleFile(fileInput.files[0]);
    });
    ["dragenter", "dragover"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("drag"); });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("drag"); });
    });
    drop.addEventListener("drop", function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleFile(f);
    });

    resetBtn.addEventListener("click", function () {
      resetUpload();
      quotaEl.textContent = "";
    });

    goBtn.addEventListener("click", function () {
      if (st.busy || !st.look || !st.photoBase64) return;
      if (!TRYON_URL) {
        quotaEl.textContent = "Deploy worker/tryon-worker.js and set window.ASO.tryOnUrl in assets/data.js to enable Virtual Try-On.";
        return;
      }
      st.busy = true;
      goBtn.disabled = true;
      drop.hidden = true;
      result.hidden = true;
      spinner.hidden = false;
      quotaEl.textContent = "";

      var l = st.look;
      var lookImgUrl = new URL(stillUrl(l), location.href).href;
      var payload = {
        photoBase64: st.photoBase64,
        photoMime: "image/jpeg",
        lookId: l.id,
        lookTitle: l.title,
        lookImageUrl: lookImgUrl
      };

      fetch(TRYON_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).then(function (resp) {
        return resp.json().catch(function () { return {}; }).then(function (data) {
          return { ok: resp.ok, status: resp.status, data: data };
        });
      }).then(function (r) {
        st.busy = false;
        spinner.hidden = true;
        if (!r.ok) {
          drop.hidden = false;
          goBtn.disabled = false;
          quotaEl.textContent = (r.data && (r.data.error || r.data.message)) || "Try-on is temporarily unavailable. Please try again shortly.";
          return;
        }
        var d = r.data || {};
        var imgSrc = d.imageDataUrl || d.imageUrl || (d.imageBase64 ? ("data:" + (d.imageMime || "image/png") + ";base64," + d.imageBase64) : "");
        if (!imgSrc && d.image) {
          imgSrc = /^(data:|https?:)/.test(d.image) ? d.image : ("data:image/png;base64," + d.image);
        }
        if (!imgSrc) {
          drop.hidden = false;
          goBtn.disabled = false;
          quotaEl.textContent = "We didn't receive an image back. Please try another photo.";
          return;
        }
        resultImg.src = imgSrc;
        dlLink.href = imgSrc;
        dlLink.download = "aso-runway-look-" + l.n + "-tryon.png";
        preview.hidden = true;
        goBtn.hidden = true;
        result.hidden = false;
        if (typeof d.remainingToday === "number") {
          quotaEl.textContent = d.remainingToday + (d.remainingToday === 1 ? " free try-on left today" : " free try-ons left today");
        }
      }).catch(function () {
        st.busy = false;
        spinner.hidden = true;
        drop.hidden = false;
        goBtn.disabled = false;
        quotaEl.textContent = "Network error — please check your connection and try again.";
      });
    });

    function close() {
      modal.hidden = true;
      modal.setAttribute("aria-hidden", "true");
      if (st.onCloseCb) { var cb = st.onCloseCb; st.onCloseCb = null; cb(); }
      if (st.lastFocus && st.lastFocus.focus) st.lastFocus.focus();
    }
    closeBtn.addEventListener("click", close);
    modal.addEventListener("click", function (e) { if (e.target === modal) close(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !modal.hidden) close();
    });

    st.open = function (l, onCloseCb) {
      st.look = l;
      st.lastFocus = document.activeElement;
      st.onCloseCb = onCloseCb || null;
      titleEl.textContent = "Look " + l.n + " — " + l.title;
      lookImg.src = stillUrl(l);
      lookImg.alt = "Look " + l.n + ", " + l.title;
      quotaEl.textContent = "";
      resetUpload();
      modal.hidden = false;
      modal.setAttribute("aria-hidden", "false");
      setTimeout(function () { closeBtn.focus(); }, 40);
    };
    st.close = close;
    tryOnState = st;
    return st;
  }

  function openTryOn(l, onCloseCb) {
    ensureTryOnModal().open(l, onCloseCb);
  }

  /* ---------- runway page ---------- */
  function runwayPage() {
    var stage = document.getElementById("runway");
    var caption = document.getElementById("caption");
    var countEl = document.getElementById("count");
    var edit = document.getElementById("edit");
    var pauseBtn = document.getElementById("pause");
    var sharedBanner = document.getElementById("shared-banner");
    var sharedBannerText = document.getElementById("shared-banner-text");
    var sharedExit = document.getElementById("shared-exit");
    var filter = { who: "all", cat: "all" };
    var timer = null, paused = reduce, lastFocus = null;
    var editLookId = null, editPieceSync = [];
    var curatedIds = null;
    var looksParam = qs.get("looks");
    if (looksParam) {
      var seenLooks = {}, parsed = [];
      looksParam.split(",").forEach(function (raw) {
        var id = raw.trim();
        if (id && byId[id] && !seenLooks[id]) { seenLooks[id] = true; parsed.push(id); }
      });
      if (parsed.length) curatedIds = parsed;
    }

    function syncSharedBanner() {
      if (!sharedBanner) return;
      if (curatedIds && curatedIds.length) {
        if (sharedBannerText) {
          sharedBannerText.textContent = "Curated Runway · " + curatedIds.length + " " + (curatedIds.length === 1 ? "look" : "looks");
        }
        sharedBanner.hidden = false;
      } else {
        sharedBanner.hidden = true;
      }
    }

    function applyVariant(l, v) {
      var fig = pro.figs[l.id];
      if (fig) {
        var img = fig.querySelector("img");
        if (img) img.src = stillUrl(l);
      }
      if (v && v.hasClip === false) {
        pro.stopClip(l.id);
      } else if (pro.slotOf(l.id) === 0) {
        pro.playClip(l.id, 100);
      }
      var spec = modelSpecText(l);
      var capSpec = caption.querySelector(".model-spec");
      if (capSpec) capSpec.textContent = spec;
      caption.querySelectorAll(".body-toggle .body-pill").forEach(function (b) {
        b.setAttribute("aria-pressed", b.dataset.variant === v.id ? "true" : "false");
      });
      if (edit.classList.contains("open") && editLookId === l.id) {
        var editModel = document.getElementById("edit-model");
        if (editModel) {
          editModel.textContent = spec;
          editModel.hidden = !spec;
        }
        edit.querySelectorAll(".body-toggle .body-pill").forEach(function (b) {
          b.setAttribute("aria-pressed", b.dataset.variant === v.id ? "true" : "false");
        });
        editPieceSync.forEach(function (fn) { fn(); });
      }
      restart();
    }

    var pro = new Procession(stage, {
      clips: true,
      slots: [[38, 1, 0, 1], [57, .74, .4, 1], [69.5, .58, .9, .97], [79, .47, 1.5, .92], [86, .39, 2.1, .85], [91.5, .33, 2.7, .74], [96, .28, 3.2, .6]],
      slotsMid: [[54, 1, 0, 1], [74, .7, .5, 1], [85.5, .55, 1.1, .94], [93, .45, 1.8, .85], [98.5, .38, 2.5, .7]],
      slotsSmall: [[46, 1, 0, 1], [84, .6, .8, .95], [102, .46, 1.6, .85]],
      enter: [104, .26, 3.4, 0],
      exit: [-14, 1.02, 0, 0],
      onOpen: openEdit,
      onFront: function (l, i, n) {
        var spec = modelSpecText(l);
        caption.innerHTML =
          '<div class="caption-swap"><span class="n">' + l.n + '</span>' +
          '<h2>' + esc(l.title) + '</h2>' +
          '<p>' + esc(l.cats.map(function (c) { return D.catNames[c]; }).join(" · ")) + ' · ' + l.pieces.length + ' pieces · ' + naira(total(l)) + '</p>' +
          (spec ? '<p class="model-spec">' + esc(spec) + '</p>' : '') +
          '<button class="btn small" type="button" id="see">See the pieces</button></div>';
        var seeBtn = document.getElementById("see");
        var toggle = buildBodyToggle(l, function (v) { applyVariant(l, v); });
        if (toggle && seeBtn && seeBtn.parentNode) seeBtn.parentNode.insertBefore(toggle, seeBtn);
        seeBtn.addEventListener("click", function () { openEdit(l); });
        var tryBtn = el("button", "btn small ghost tryon-btn", "Try this on me");
        tryBtn.type = "button";
        tryBtn.addEventListener("click", function () {
          clearInterval(timer);
          openTryOn(l, function () { restart(); });
        });
        if (seeBtn && seeBtn.parentNode) seeBtn.parentNode.appendChild(tryBtn);
        countEl.textContent = pad(i + 1) + " / " + pad(n);
        if (edit.classList.contains("open")) fillEdit(l);
      }
    });

    function ids() {
      var base = curatedIds ? curatedIds : D.order;
      return base.filter(function (id) {
        var l = byId[id];
        return (filter.who === "all" || l.who === filter.who) && (filter.cat === "all" || l.cats.indexOf(filter.cat) >= 0);
      });
    }
    function apply() {
      var list = ids();
      var chipsEmpty = !list.length;
      document.getElementById("empty").hidden = !chipsEmpty;
      if (chipsEmpty) { pro.build([]); caption.innerHTML = ""; countEl.textContent = "00 / 00"; return; }
      pro.build(list);
      pro.front = 0;
      pro.go(0, true);
      restart();
    }

    function tick() { if (pro.list.length > 1) pro.next(); }
    function restart() {
      clearInterval(timer);
      if (!paused && !edit.classList.contains("open")) timer = setInterval(tick, D.dwell);
    }
    function setPaused(p) {
      paused = p;
      pauseBtn.setAttribute("aria-pressed", p ? "true" : "false");
      pauseBtn.setAttribute("aria-label", p ? "Play the show" : "Pause the show");
      pauseBtn.innerHTML = p
        ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3l8 5-8 5z" fill="currentColor"/></svg>'
        : '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3h2v10H5zM9 3h2v10H9z" fill="currentColor"/></svg>';
      restart();
    }
    pauseBtn.addEventListener("click", function () { setPaused(!paused); });
    document.getElementById("next").addEventListener("click", function () { pro.next(); restart(); });
    document.getElementById("prev").addEventListener("click", function () { pro.prev(); restart(); });

    document.querySelectorAll(".chip").forEach(function (c) {
      c.addEventListener("click", function () {
        var g = c.dataset.group;
        filter[g] = c.dataset.value;
        document.querySelectorAll('.chip[data-group="' + g + '"]').forEach(function (o) { o.setAttribute("aria-pressed", o === c ? "true" : "false"); });
        apply();
      });
    });
    document.getElementById("reset").addEventListener("click", function () {
      filter = { who: "all", cat: "all" };
      document.querySelectorAll(".chip").forEach(function (o) { o.setAttribute("aria-pressed", o.dataset.value === "all" ? "true" : "false"); });
      apply();
    });
    if (sharedExit) {
      sharedExit.addEventListener("click", function () {
        curatedIds = null;
        syncSharedBanner();
        filter = { who: "all", cat: "all" };
        document.querySelectorAll(".chip").forEach(function (o) { o.setAttribute("aria-pressed", o.dataset.value === "all" ? "true" : "false"); });
        try {
          var nextUrl = new URL(location.href);
          nextUrl.searchParams.delete("looks");
          history.replaceState(null, "", nextUrl.pathname + nextUrl.search + nextUrl.hash);
        } catch (e) {}
        apply();
      });
    }

    function fillEdit(l) {
      editLookId = l.id;
      editPieceSync = [];
      document.getElementById("edit-eyebrow").textContent = "Look " + l.n + " · " + l.cats.map(function (c) { return D.catNames[c]; }).join(" · ");
      document.getElementById("edit-title").textContent = l.title;
      document.getElementById("edit-sub").textContent = l.pieces.length + " pieces · " + l.note;
      var editModel = document.getElementById("edit-model");
      if (editModel) {
        var spec = modelSpecText(l);
        editModel.textContent = spec;
        editModel.hidden = !spec;
        var editHead = editModel.parentNode;
        var oldToggle = editHead && editHead.querySelector(".body-toggle");
        if (oldToggle) oldToggle.remove();
        var editToggle = buildBodyToggle(l, function (v) { applyVariant(l, v); });
        if (editToggle && editHead) editHead.appendChild(editToggle);
      }
      var chosen = l.pieces.map(function (p) { return defaultSize(l, p); });
      var ul = document.getElementById("pieces"); ul.innerHTML = "";
      l.pieces.forEach(function (p, i) {
        var li = el("li", "piece");
        var t = el("div", "thumb"); thumb(t, l, p, 0.8);
        var mid = el("div", "", '<p class="eyebrow">' + esc(p.kind) + '</p><h3>' + esc(p.name) + '</h3><p class="detail">' + esc(p.detail) + '</p><span class="price">' + naira(p.price) + '</span>');
        var add = el("button", "btn small line", "Add");
        add.type = "button";
        add.setAttribute("aria-label", "Add " + p.name + " to cart, " + naira(p.price));
        var sizes = pieceSizes(p);
        var sizeRow = buildSizeRow(sizes, chosen[i], function (sz) {
          chosen[i] = sz;
          if (add.classList.contains("added")) {
            add.classList.remove("added");
            add.textContent = "Add";
          }
        }, p.name);
        editPieceSync.push(function () {
          if (!add.classList.contains("added")) {
            chosen[i] = defaultSize(l, p);
            syncSizeRow(sizeRow, chosen[i]);
          }
        });
        mid.appendChild(sizeRow);
        add.addEventListener("click", function () {
          addToBag(l.id, i, chosen[i]); add.classList.add("added"); add.innerHTML = ICON.check + " Added";
          toast(p.name + " (" + chosen[i] + ") is in your cart");
        });
        li.appendChild(t); li.appendChild(mid); li.appendChild(add); ul.appendChild(li);
      });
      var all = document.getElementById("add-all");
      if (all && all.parentNode) {
        var oldEditTry = all.parentNode.querySelector(".tryon-btn");
        if (oldEditTry) oldEditTry.remove();
        var editTry = el("button", "btn wide ghost tryon-btn", "Try this on me");
        editTry.type = "button";
        editTry.addEventListener("click", function () { openTryOn(l); });
        all.parentNode.insertBefore(editTry, all);
      }
      all.textContent = "Add the whole look · " + naira(total(l));
      all.onclick = function () {
        l.pieces.forEach(function (p, i) { addToBag(l.id, i, chosen[i]); });
        toast("Look " + l.n + " is in your cart: " + l.pieces.length + " pieces");
      };
    }
    function openEdit(l) {
      lastFocus = document.activeElement;
      fillEdit(l);
      edit.classList.add("open"); edit.setAttribute("aria-hidden", "false");
      clearInterval(timer);
      setTimeout(function () { edit.querySelector(".close").focus(); }, 60);
    }
    function closeEdit() {
      edit.classList.remove("open"); edit.setAttribute("aria-hidden", "true");
      restart();
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    edit.querySelector(".close").addEventListener("click", closeEdit);
    document.addEventListener("keydown", function (e) {
      if (tryOnState && !tryOnState.modal.hidden) return;
      if (e.key === "Escape" && edit.classList.contains("open")) closeEdit();
      if (e.target.closest && e.target.closest("input, select, textarea")) return;
      if (e.key === "ArrowRight") { pro.next(); restart(); }
      if (e.key === "ArrowLeft") { pro.prev(); restart(); }
    });
    var resizeT; window.addEventListener("resize", function () { clearTimeout(resizeT); resizeT = setTimeout(function () { pro.layout(); }, 120); });
    document.addEventListener("visibilitychange", function () { if (document.hidden) clearInterval(timer); else restart(); });

    // swipe on the stage
    var sx = null;
    stage.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener("touchend", function (e) {
      if (sx == null) return; var dx = e.changedTouches[0].clientX - sx; sx = null;
      if (Math.abs(dx) > 50) { if (dx < 0) pro.next(); else pro.prev(); restart(); }
    });

    syncSharedBanner();
    setPaused(paused);
    apply();
    var start = qs.get("look");
    if (start && byId[start]) { var i = pro.list.indexOf(start); if (i >= 0) pro.go(i, true); }
  }

  /* ---------- lookbook page ---------- */
  function lookbookPage() {
    var stage = document.getElementById("book-stage");
    var shelf = document.getElementById("shelf-list");
    var n = document.getElementById("book-n"), title = document.getElementById("book-title"), sub = document.getElementById("book-sub");
    var modelEl = document.getElementById("book-model");
    var shelfCount = document.getElementById("shelf-count");
    var spinActive = false;
    var pro = new Procession(stage, {
      clips: true,
      autoSpin360: true,
      // the front look stands in clear white space right of centre; other 360° looks sit far to the left
      slots: [[68, 1, 0, 1], [23, .62, 3.2, .65], [12, .5, 4.6, .45], [3, .4, 6, .28]],
      slotsSmall: [[60, 1, 0, 1], [14, .58, 3.4, .5]],
      enter: [-6, .36, 7, 0],
      exit: [92, 1.1, 0, 0],
      onOpen: function () { var first = shelf.querySelector(".add-plus"); if (first) first.focus(); },
      onFront: function (l, i, total_) {
        spinActive = !!l.spin360;
        if (!spinActive && pro._video) pro._video.loop = false;
        n.textContent = l.n;
        title.textContent = l.title;
        sub.textContent = l.cats.map(function (c) { return D.catNames[c]; }).join(" · ") + " · " + pad(i + 1) + " of " + pad(total_) + (l.spin360 ? " · 360° Lookbook" : "");
        var shelfPieceSync = [];
        var spinBtn = null;
        if (modelEl) {
          var spec = modelSpecText(l);
          modelEl.textContent = spec;
          modelEl.hidden = !spec;
          var metaBox = modelEl.parentNode;
          var oldToggle = metaBox && metaBox.querySelector(".body-toggle");
          if (oldToggle) oldToggle.remove();
          var oldSpin = metaBox && metaBox.querySelector(".spin-btn");
          if (oldSpin) oldSpin.remove();
          var oldBookTry = metaBox && metaBox.querySelector(".tryon-btn");
          if (oldBookTry) oldBookTry.remove();
          var bookToggle = buildBodyToggle(l, function (v) {
            if (spinActive) {
              spinActive = false;
              if (pro._video) pro._video.loop = false;
              if (spinBtn) {
                spinBtn.setAttribute("aria-pressed", "false");
                spinBtn.textContent = "360° Spin";
              }
            }
            var fig = pro.figs[l.id];
            if (fig) {
              var img = fig.querySelector("img");
              if (img) img.src = stillUrl(l);
            }
            if (v && v.hasClip === false) pro.stopClip(l.id);
            else if (pro.slotOf(l.id) === 0) pro.playClip(l.id, 100);
            var nextSpec = modelSpecText(l);
            modelEl.textContent = nextSpec;
            modelEl.hidden = !nextSpec;
            shelfPieceSync.forEach(function (fn) { fn(); });
          });
          if (bookToggle && metaBox) metaBox.appendChild(bookToggle);
          if (l.spin360 && metaBox) {
            spinBtn = el("button", "spin-btn", spinActive ? "360° Active" : "360° Spin");
            spinBtn.type = "button";
            spinBtn.setAttribute("aria-pressed", spinActive ? "true" : "false");
            spinBtn.addEventListener("click", function () {
              spinActive = !spinActive;
              spinBtn.setAttribute("aria-pressed", spinActive ? "true" : "false");
              spinBtn.textContent = spinActive ? "360° Active" : "360° Spin";
              if (spinActive) {
                pro.playClip(l.id, 0, { clipBase: l.spin360, loop: true });
              } else {
                if (pro._video) pro._video.loop = false;
                pro.playClip(l.id, 0);
              }
            });
            metaBox.appendChild(spinBtn);
          }
          if (metaBox) {
            var bookTry = el("button", "btn small ghost tryon-btn", "Try this on me");
            bookTry.type = "button";
            bookTry.addEventListener("click", function () { openTryOn(l); });
            metaBox.appendChild(bookTry);
          }
        }
        shelfCount.textContent = l.pieces.length + " pieces · " + naira(total(l));
        shelf.innerHTML = "";
        shelf.classList.remove("shelf-swap"); void shelf.offsetWidth; shelf.classList.add("shelf-swap");
        l.pieces.forEach(function (p, k) {
          var item = el("div", "shelf-item"); item.style.setProperty("--i", k);
          var t = el("div", "thumb"); thumb(t, l, p, 4 / 3.4);
          var row = el("div", "shelf-row", '<div><h3>' + esc(p.name) + '</h3><p>' + esc(p.kind) + ' · <span class="price">' + naira(p.price) + '</span></p></div>');
          var chosenSize = defaultSize(l, p);
          var add = el("button", "add-plus", ICON.plus); add.type = "button";
          add.setAttribute("aria-label", "Add " + p.name + " to cart, " + naira(p.price));
          add.addEventListener("click", function () { addToBag(l.id, k, chosenSize); add.classList.add("added"); add.innerHTML = ICON.check; toast(p.name + " (" + chosenSize + ") is in your cart"); });
          var sizeRow = buildSizeRow(pieceSizes(p), chosenSize, function (sz) {
            chosenSize = sz;
            if (add.classList.contains("added")) {
              add.classList.remove("added");
              add.innerHTML = ICON.plus;
            }
          }, p.name);
          shelfPieceSync.push(function () {
            if (!add.classList.contains("added")) {
              chosenSize = defaultSize(l, p);
              syncSizeRow(sizeRow, chosenSize);
            }
          });
          row.appendChild(add); item.appendChild(t); item.appendChild(row); item.appendChild(sizeRow); shelf.appendChild(item);
        });
      }
    });
    // focus navigation exclusively on 360° looks (fallback to all looks if none have spin360)
    var spinIds = D.order.filter(function (id) { return !!(byId[id] && byId[id].spin360); });
    var ids = spinIds.length ? spinIds : D.order.slice();
    pro.build(ids);
    pro.go(0, true);
    document.getElementById("book-next").addEventListener("click", function () { pro.next(); });
    document.getElementById("book-prev").addEventListener("click", function () { pro.prev(); });
    document.addEventListener("keydown", function (e) {
      if (tryOnState && !tryOnState.modal.hidden) return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") pro.next();
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") pro.prev();
    });
    var wheelLock = 0;
    stage.addEventListener("wheel", function (e) {
      if (Math.abs(e.deltaY) < 20) return;
      e.preventDefault();
      var now = Date.now(); if (now - wheelLock < 900) return; wheelLock = now;
      if (e.deltaY > 0) pro.next(); else pro.prev();
    }, { passive: false });
    var sx = null;
    stage.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener("touchend", function (e) {
      if (sx == null) return; var dx = e.changedTouches[0].clientX - sx; sx = null;
      if (Math.abs(dx) > 50) { if (dx > 0) pro.next(); else pro.prev(); }
    });
    var resizeT; window.addEventListener("resize", function () { clearTimeout(resizeT); resizeT = setTimeout(function () { pro.layout(); }, 120); });
  }

  /* ---------- bag page ---------- */
  function bagPage() {
    var list = document.getElementById("lines"), empty = document.getElementById("bag-empty"), wrap = document.getElementById("bag-wrap");
    var deliverySel = document.getElementById("delivery");
    var shareBtn = document.getElementById("share-runway");
    var previewLink = document.getElementById("preview-runway");

    function curatedRunwayUrl(bagItems) {
      var seen = {}, lookIds = [];
      bagItems.forEach(function (x) {
        if (!seen[x.lookId]) { seen[x.lookId] = true; lookIds.push(x.lookId); }
      });
      if (!lookIds.length) return "";
      var origin = (location.origin && location.origin !== "null") ? location.origin : "";
      var dir = location.pathname.replace(/[^/]*$/, "");
      return origin + dir + "index.html?looks=" + lookIds.join(",");
    }

    function render() {
      var b = readBag();
      list.innerHTML = "";
      wrap.hidden = !b.length; empty.hidden = !!b.length;
      var sub = 0;
      b.forEach(function (x) {
        var l = byId[x.lookId], p = l.pieces[x.pieceIdx];
        sub += p.price * x.q;
        var li = el("li", "line-item");
        var t = el("div", "thumb"); thumb(t, l, p, 0.8);
        var sizeLabel = x.size === "One size" ? "One size" : "Size " + x.size;
        var mid = el("div", "", '<p class="eyebrow">Look ' + l.n + ' · ' + esc(p.kind) + ' · ' + esc(sizeLabel) + '</p><h2>' + esc(p.name) + '</h2><p class="detail">' + esc(p.detail) + '</p>');
        var sizeRow = buildSizeRow(pieceSizes(p), x.size, function (newSize) {
          changeSize(x.k, newSize);
        }, p.name);
        mid.appendChild(sizeRow);
        var q = el("div", "qty");
        var minus = el("button", "", "−"); minus.type = "button"; minus.setAttribute("aria-label", "One fewer " + p.name);
        var num = el("span", "", String(x.q)); num.setAttribute("aria-live", "polite");
        var plus = el("button", "", "+"); plus.type = "button"; plus.setAttribute("aria-label", "One more " + p.name);
        minus.onclick = function () { change(x.k, -1); }; plus.onclick = function () { change(x.k, 1); };
        q.appendChild(minus); q.appendChild(num); q.appendChild(plus);
        var rm = el("button", "link-btn", "Remove"); rm.type = "button"; rm.onclick = function () { change(x.k, -x.q); };
        var ctr = el("div"); ctr.appendChild(q); ctr.appendChild(rm); mid.appendChild(ctr);
        var pr = el("span", "price", naira(p.price * x.q));
        li.appendChild(t); li.appendChild(mid); li.appendChild(pr); list.appendChild(li);
      });
      var del = D.delivery[deliverySel.value] || 0;
      document.getElementById("sub").textContent = naira(sub);
      document.getElementById("del").textContent = naira(del);
      document.getElementById("tot").textContent = naira(sub + del);
      document.getElementById("pay").textContent = "Pay " + naira(sub + del);
      document.getElementById("bag-title-count").textContent = bagCount() === 1 ? "1 piece" : bagCount() + " pieces";
      var shareUrl = curatedRunwayUrl(b);
      if (previewLink) {
        if (shareUrl) { previewLink.href = shareUrl; previewLink.hidden = false; }
        else { previewLink.hidden = true; }
      }
      if (shareBtn) shareBtn.disabled = !shareUrl;
    }
    function change(k, d) {
      var b = readBag(), x = b.find(function (y) { return y.k === k; }); if (!x) return;
      x.q += d; if (x.q <= 0) b = b.filter(function (y) { return y.k !== k; });
      writeBag(b); render();
    }
    function changeSize(k, newSize) {
      var b = readBag();
      var idx = b.findIndex(function (y) { return y.k === k; });
      if (idx < 0) return;
      var item = b[idx];
      if (item.size === newSize) return;
      var nk = bagKey(item.lookId, item.pieceIdx, newSize);
      var target = b.find(function (y) { return y.k === nk; });
      if (target) {
        target.q += item.q;
        b.splice(idx, 1);
      } else {
        item.k = nk;
        item.size = newSize;
      }
      writeBag(b); render();
    }
    if (shareBtn) {
      shareBtn.addEventListener("click", function () {
        var shareUrl = curatedRunwayUrl(readBag());
        if (!shareUrl) return;
        copyText(shareUrl, function () { toast("Runway link copied — share your edit"); });
      });
    }
    deliverySel.addEventListener("change", render);

    var form = document.getElementById("measure-form");
    var MEAS = "aso-runway-measurements";
    try { var saved = JSON.parse(localStorage.getItem(MEAS)) || {}; Object.keys(saved).forEach(function (k) { if (form.elements[k]) form.elements[k].value = saved[k]; }); } catch (e) {}
    function check(input) {
      var v = input.value.trim(), err = document.getElementById(input.id + "-err");
      var ok = v === "" ? !input.required : (+v >= +input.min && +v <= +input.max);
      input.setAttribute("aria-invalid", ok ? "false" : "true");
      err.textContent = ok ? "" : (v === "" ? "Add this measurement" : "Between " + input.min + " and " + input.max + " cm");
      return ok;
    }
    form.querySelectorAll("input").forEach(function (i) { i.addEventListener("blur", function () { check(i); }); });
    document.getElementById("pay").addEventListener("click", function () {
      var ok = true, first = null;
      form.querySelectorAll("input").forEach(function (i) { if (!check(i)) { ok = false; first = first || i; } });
      if (!ok) { first.focus(); toast("Add your measurements first"); return; }
      var data = {}; form.querySelectorAll("input").forEach(function (i) { data[i.name] = i.value; });
      try { localStorage.setItem(MEAS, JSON.stringify(data)); } catch (e) {}
      toast("This demo stops here: a live store opens Paystack's payment page");
    });
    render();
  }

  if (page === "runway") runwayPage();
  if (page === "lookbook") lookbookPage();
  if (page === "bag") bagPage();
})();
