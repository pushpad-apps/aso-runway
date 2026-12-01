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
  function stillUrl(l) { return "assets/looks/look-" + l.id + ".webp"; }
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
  function clipUrl(l, useGl) { return "assets/looks/look-" + l.id + (useGl ? "-alpha.mp4" : ".mp4"); }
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
  function readBag() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
  function writeBag(b) { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) {} paintCount(true); }
  function addToBag(lookId, pieceIdx) {
    var b = readBag(), k = lookId + ":" + pieceIdx;
    var line = b.find(function (x) { return x.k === k; });
    if (line) line.q += 1; else b.push({ k: k, q: 1 });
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
    this.onFront(byId[curId], this.front, n);
    this.playClip(curId, instant ? 0 : 700);
  };
  Procession.prototype.next = function () { this.go(this.front + 1); };
  Procession.prototype.prev = function () { this.go(this.front - 1); };
  Procession.prototype.playClip = function (id, delay) {
    if (reduce || !this.opts.clips) return;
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
      var url = clipUrl(byId[id], useGl);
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
      if (self._video) self._video.pause();
      if (self._player) self._player.stop();
    }, 300);
  };

  /* ---------- runway page ---------- */
  function runwayPage() {
    var stage = document.getElementById("runway");
    var caption = document.getElementById("caption");
    var countEl = document.getElementById("count");
    var edit = document.getElementById("edit");
    var pauseBtn = document.getElementById("pause");
    var filter = { who: "all", cat: "all" };
    var timer = null, paused = reduce, lastFocus = null;

    var pro = new Procession(stage, {
      clips: true,
      slots: [[38, 1, 0, 1], [57, .74, .4, 1], [69.5, .58, .9, .97], [79, .47, 1.5, .92], [86, .39, 2.1, .85], [91.5, .33, 2.7, .74], [96, .28, 3.2, .6]],
      slotsMid: [[54, 1, 0, 1], [74, .7, .5, 1], [85.5, .55, 1.1, .94], [93, .45, 1.8, .85], [98.5, .38, 2.5, .7]],
      slotsSmall: [[46, 1, 0, 1], [84, .6, .8, .95], [102, .46, 1.6, .85]],
      enter: [104, .26, 3.4, 0],
      exit: [-14, 1.02, 0, 0],
      onOpen: openEdit,
      onFront: function (l, i, n) {
        caption.innerHTML =
          '<div class="caption-swap"><span class="n">' + l.n + '</span>' +
          '<h2>' + esc(l.title) + '</h2>' +
          '<p>' + esc(l.cats.map(function (c) { return D.catNames[c]; }).join(" · ")) + ' · ' + l.pieces.length + ' pieces · ' + naira(total(l)) + '</p>' +
          '<button class="btn small" type="button" id="see">See the pieces</button></div>';
        document.getElementById("see").addEventListener("click", function () { openEdit(l); });
        countEl.textContent = pad(i + 1) + " / " + pad(n);
        if (edit.classList.contains("open")) fillEdit(l);
      }
    });

    function ids() {
      return D.order.filter(function (id) {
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

    function tick() { pro.next(); }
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

    function fillEdit(l) {
      document.getElementById("edit-eyebrow").textContent = "Look " + l.n + " · " + l.cats.map(function (c) { return D.catNames[c]; }).join(" · ");
      document.getElementById("edit-title").textContent = l.title;
      document.getElementById("edit-sub").textContent = l.pieces.length + " pieces · " + l.note;
      var ul = document.getElementById("pieces"); ul.innerHTML = "";
      l.pieces.forEach(function (p, i) {
        var li = el("li", "piece");
        var t = el("div", "thumb"); thumb(t, l, p, 0.8);
        var mid = el("div", "", '<p class="eyebrow">' + esc(p.kind) + '</p><h3>' + esc(p.name) + '</h3><p class="detail">' + esc(p.detail) + '</p><span class="price">' + naira(p.price) + '</span>');
        var add = el("button", "btn small line", "Add");
        add.type = "button";
        add.setAttribute("aria-label", "Add " + p.name + " to cart, " + naira(p.price));
        add.addEventListener("click", function () {
          addToBag(l.id, i); add.classList.add("added"); add.innerHTML = ICON.check + " Added";
          toast(p.name + " is in your cart");
        });
        li.appendChild(t); li.appendChild(mid); li.appendChild(add); ul.appendChild(li);
      });
      var all = document.getElementById("add-all");
      all.textContent = "Add the whole look · " + naira(total(l));
      all.onclick = function () {
        l.pieces.forEach(function (p, i) { addToBag(l.id, i); });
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
    var shelfCount = document.getElementById("shelf-count");
    var pro = new Procession(stage, {
      clips: true,
      // the front look stands right of centre; earlier looks recede to the left, out of focus
      slots: [[66, 1, 0, 1], [43, .8, 2.2, .9], [28, .64, 3.8, .7], [17, .52, 5, .5], [9, .43, 6, .3]],
      slotsSmall: [[58, 1, 0, 1], [24, .72, 2.4, .75], [4, .55, 4, .4]],
      enter: [-6, .36, 7, 0],
      exit: [92, 1.1, 0, 0],
      onOpen: function () { var first = shelf.querySelector(".add-plus"); if (first) first.focus(); },
      onFront: function (l, i, total_) {
        n.textContent = l.n;
        title.textContent = l.title;
        sub.textContent = l.cats.map(function (c) { return D.catNames[c]; }).join(" · ") + " · " + pad(i + 1) + " of " + total_;
        shelfCount.textContent = l.pieces.length + " pieces · " + naira(total(l));
        shelf.innerHTML = "";
        shelf.classList.remove("shelf-swap"); void shelf.offsetWidth; shelf.classList.add("shelf-swap");
        l.pieces.forEach(function (p, k) {
          var item = el("div", "shelf-item"); item.style.setProperty("--i", k);
          var t = el("div", "thumb"); thumb(t, l, p, 4 / 3.4);
          var row = el("div", "shelf-row", '<div><h3>' + esc(p.name) + '</h3><p>' + esc(p.kind) + ' · <span class="price">' + naira(p.price) + '</span></p></div>');
          var add = el("button", "add-plus", ICON.plus); add.type = "button";
          add.setAttribute("aria-label", "Add " + p.name + " to cart, " + naira(p.price));
          add.addEventListener("click", function () { addToBag(l.id, k); add.classList.add("added"); add.innerHTML = ICON.check; toast(p.name + " is in your cart"); });
          row.appendChild(add); item.appendChild(t); item.appendChild(row); shelf.appendChild(item);
        });
      }
    });
    // in the lookbook the queue runs the other way: "next" brings the next look forward from the left
    var ids = D.order.slice();
    pro.build(ids);
    pro.go(0, true);
    document.getElementById("book-next").addEventListener("click", function () { pro.next(); });
    document.getElementById("book-prev").addEventListener("click", function () { pro.prev(); });
    document.addEventListener("keydown", function (e) {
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
    function render() {
      var b = readBag().filter(function (x) { var k = x.k.split(":"); return byId[k[0]] && byId[k[0]].pieces[+k[1]]; });
      list.innerHTML = "";
      wrap.hidden = !b.length; empty.hidden = !!b.length;
      var sub = 0;
      b.forEach(function (x) {
        var k = x.k.split(":"), l = byId[k[0]], p = l.pieces[+k[1]];
        sub += p.price * x.q;
        var li = el("li", "line-item");
        var t = el("div", "thumb"); thumb(t, l, p, 0.8);
        var mid = el("div", "", '<p class="eyebrow">Look ' + l.n + ' · ' + esc(p.kind) + '</p><h2>' + esc(p.name) + '</h2><p class="detail">' + esc(p.detail) + '</p>');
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
    }
    function change(k, d) {
      var b = readBag(), x = b.find(function (y) { return y.k === k; }); if (!x) return;
      x.q += d; if (x.q <= 0) b = b.filter(function (y) { return y.k !== k; });
      writeBag(b); render();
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
