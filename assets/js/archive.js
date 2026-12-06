/* Ruzba keepsake: the locked family archive.
   The archive files are AES-256-GCM encrypted. The family passphrase derives
   the key in this browser (PBKDF2-SHA256), so nothing readable is ever sent
   or stored on the server. The key stays in sessionStorage until the tab
   closes or "Lock" is pressed. No dependencies. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var form = $("#gate"), input = $("#pass"), msg = $("#unlockMsg"), app = $("#archiveApp"), gate = $("#gate");
  if (!form || !window.crypto || !crypto.subtle) {
    if (msg) { msg.textContent = "This browser cannot open the archive. Try a current version of Chrome, Edge, Safari or Firefox."; msg.className = "msg err"; }
    return;
  }
  var KEY = null, DATA = null, cache = {};
  var b64 = function (u8) { var s = ""; for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
  var unb64 = function (s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

  function fetchBin(path) {
    return fetch(path, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error("fetch " + r.status); return r.text(); })
      .then(function (t) { return unb64(t.trim()); });
  }
  function open(buf) {
    var u = buf;
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, KEY, u.slice(12));
  }
  function derive(pass, meta) {
    return crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]).then(function (base) {
      return crypto.subtle.deriveKey({ name: "PBKDF2", salt: unb64(meta.salt), iterations: meta.iter, hash: "SHA-256" },
        base, { name: "AES-GCM", length: 256 }, true, ["decrypt"]);
    });
  }
  function load() {
    return fetchBin("archive/data.txt").then(open).then(function (plain) {
      DATA = JSON.parse(new TextDecoder().decode(plain));
    });
  }
  function remember() {
    crypto.subtle.exportKey("raw", KEY).then(function (raw) { try { sessionStorage.setItem("rzk", b64(new Uint8Array(raw))); } catch (e) {} });
  }
  function show() { gate.hidden = true; app.hidden = false; render(); }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var pass = input.value;
    if (!pass) return;
    msg.textContent = "Opening the archive..."; msg.className = "msg";
    form.querySelector("button").disabled = true;
    fetch("archive/meta.json", { cache: "no-cache" }).then(function (r) { return r.json(); })
      .then(function (meta) { return derive(pass, meta); })
      .then(function (k) { KEY = k; return load(); })
      .then(function () { input.value = ""; msg.textContent = ""; remember(); show(); })
      .catch(function (err) { KEY = null; msg.textContent = (err && err.name === "OperationError") ? "That passphrase did not open the archive. Check it and try again. Capital letters matter." : "The archive files did not load. Reload the page and try again."; msg.className = "msg err"; input.focus(); input.select(); })
      .then(function () { form.querySelector("button").disabled = false; });
  });

  /* Reopen in the same tab without asking again. */
  try {
    var saved = sessionStorage.getItem("rzk");
    if (saved) {
      crypto.subtle.importKey("raw", unb64(saved), { name: "AES-GCM" }, false, ["decrypt"])
        .then(function (k) { KEY = k; return load(); }).then(show)
        .catch(function () { sessionStorage.removeItem("rzk"); KEY = null; });
    }
  } catch (e) {}

  $("#lockBtn").addEventListener("click", function () {
    try { sessionStorage.removeItem("rzk"); } catch (e) {}
    Object.keys(cache).forEach(function (k) { URL.revokeObjectURL(cache[k]); });
    cache = {}; KEY = null; DATA = null;
    app.hidden = true; gate.hidden = false; $("#ar").replaceChildren(); input.focus();
  });

  /* ---------- images: decrypt on demand ---------- */
  function img(name) {
    if (cache[name]) return Promise.resolve(cache[name]);
    return fetchBin("archive/m/" + name).then(open).then(function (plain) {
      return (cache[name] = URL.createObjectURL(new Blob([plain], { type: "image/webp" })));
    });
  }
  var io = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); fill(e.target); } });
  }, { rootMargin: "300px" }) : null;
  function fill(el) {
    img(el.dataset.src).then(function (u) { el.src = u; el.classList.add("ok"); }).catch(function () { el.alt = "Could not open this image"; });
  }
  function lazy(el) { if (io) io.observe(el); else fill(el); }

  /* ---------- helpers ---------- */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "text") el.textContent = attrs[k];
      else if (k === "cls") el.className = attrs[k];
      else if (k === "w") el.style.width = attrs[k] + "%";
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), attrs[k]);
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function tablist(cls, label, items, current, onPick) {
    var list = h("div", { cls: cls, role: "tablist", "aria-label": label });
    items.forEach(function (it, i) {
      var b = h("button", { cls: it.cls, type: "button", role: "tab", id: it.id, "aria-selected": String(it.key === current), tabindex: it.key === current ? "0" : "-1",
        onclick: function () { onPick(it.key); } }, it.kids);
      list.appendChild(b);
    });
    list.addEventListener("keydown", function (e) {
      var tabs = Array.prototype.slice.call(list.children), i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      var n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
      if (n === null) return;
      e.preventDefault(); n = (n + tabs.length) % tabs.length; tabs[n].focus(); tabs[n].click();
    });
    return list;
  }

  /* ---------- state in the URL hash: #school/class/tab ---------- */
  var TABS = [["overview", "Overview"], ["results", "Results"], ["gallery", "Gallery"], ["drawings", "Drawings"], ["papers", "Papers"]];
  function state() {
    var p = (location.hash || "").replace(/^#/, "").split("/");
    var s = DATA.schools.filter(function (x) { return x.id === p[0]; })[0] || DATA.schools[DATA.schools.length - 1];
    var real = s.classes.filter(function (c) { return !c.empty; });
    var c = s.classes.filter(function (x) { return x.id === p[1]; })[0] || real[real.length - 1] || s.classes[0];
    var t = TABS.some(function (x) { return x[0] === p[2]; }) ? p[2] : "overview";
    return { s: s, c: c, t: t };
  }
  function go(s, c, t) { history.replaceState(null, "", "#" + [s, c, t].join("/")); render(true); }

  function render(keepFocus) {
    var st = state(), root = $("#ar"), active = document.activeElement && document.activeElement.id;
    root.replaceChildren();
    $("#arWho").textContent = DATA.name;
    root.appendChild(tablist("tabs", "Schools", DATA.schools.map(function (s) {
      return { key: s.id, id: "t-" + s.id, cls: "tab", kids: [s.logo ? h("img", { cls: "mk logo", src: s.logo + "-96.webp", alt: "", width: "30", height: "30" }) : h("span", { cls: "mk", "aria-hidden": "true", text: s.short }), s.name] };
    }), st.s.id, function (k) {
      var s = DATA.schools.filter(function (x) { return x.id === k; })[0];
      var real = s.classes.filter(function (c) { return !c.empty; });
      go(k, (real[real.length - 1] || s.classes[0]).id, "overview");
    }));
    root.appendChild(h("div", { cls: "school-head" }, [st.s.logo ? h("img", { cls: "school-logo", src: st.s.logo + "-240.webp", alt: st.s.name + " logo", width: "64", height: "64" }) : null, h("div", null, [h("h2", { text: st.s.name }), h("p", { text: st.s.place + " · " + st.s.years })])].filter(Boolean)));
    root.appendChild(tablist("ctabs", "Classes at " + st.s.name, st.s.classes.map(function (c) {
      return { key: c.id, id: "c-" + c.id, cls: "ctab" + (c.empty ? " empty" : ""), kids: [c.label + " · " + c.year + (c.empty ? " (ready)" : "")] };
    }), st.c.id, function (k) { go(st.s.id, k, st.t); }));

    var panel;
    if (st.c.empty) {
      panel = h("div", { cls: "empty-state panel" }, [
        h("p", { text: st.c.label + " (" + st.c.year + ") is ready for the new school year." }),
        h("p", { text: "Photos, drawings, papers and results added to this class folder will appear here." })]);
      root.appendChild(panel);
    } else {
      root.appendChild(tablist("stabs", st.c.label + " " + st.c.year, TABS.map(function (t) {
        var n = t[0] === "overview" || t[0] === "results" ? null : (st.c.albums[t[0]] || []).reduce(function (a, al) { return a + al.items.length; }, 0);
        return { key: t[0], id: "s-" + t[0], cls: "stab", kids: [t[1], n ? h("span", { cls: "n", text: String(n) }) : null] };
      }), st.t, function (k) { go(st.s.id, st.c.id, k); }));
      panel = h("div", { cls: "panel", role: "tabpanel", "aria-labelledby": "s-" + st.t, tabindex: "0" });
      root.appendChild(panel);
      if (st.t === "overview") overview(panel, st.c);
      else if (st.t === "results") results(panel, st.c);
      else albums(panel, st.c.albums[st.t] || [], st.t);
    }
    if (keepFocus && active) { var el = document.getElementById(active); if (el) el.focus(); }
  }

  function overview(p, c) {
    var g = h("div", { cls: "ov-grid" });
    g.appendChild(h("div", { cls: "ov-card" }, [h("h3", { text: c.label + " at a glance" })].concat(c.summary.map(function (t) { return h("p", { text: t }); }))));
    g.appendChild(h("div", { cls: "ov-card" }, [h("h3", { text: "The year" }), h("ul", { cls: "tl" }, c.timeline.map(function (x) {
      return h("li", null, [h("b", { text: x.when }), x.what]); }))]));
    if (c.note) g.appendChild(h("div", { cls: "ov-card" }, [h("h3", { text: "A note from her parents" }), h("p", { text: c.note })]));
    p.appendChild(g);
  }

  function pct(o, m) { return Math.round(o / m * 1000) / 10; }
  function results(p, c) {
    var r = c.results;
    if (!r) { p.appendChild(h("div", { cls: "empty-state", text: "No results recorded yet." })); return; }
    if (r.kind === "simple") {
      var t = h("table", { cls: "res-table" }, [h("thead", null, [h("tr", null, r.head.map(function (x) { return h("th", { scope: "col", text: x }); }))]),
        h("tbody", null, r.rows.map(function (row) { return h("tr", null, row.map(function (x) { return h("td", { text: x }); })); }))]);
      p.appendChild(h("div", { cls: "tw", tabindex: "0", role: "region", "aria-label": "Results table" }, [t])); p.appendChild(h("p", { cls: "note-src", text: r.source })); return;
    }
    var subs = ["Bangla", "English", "Math", "GK", "Drawing"], sum = {};
    r.tests.forEach(function (t) { var s = sum[t.subject] || (sum[t.subject] = { o: 0, m: 0, n: 0 }); s.o += t.obtained; s.m += t.max; s.n++; });
    var grid = h("div", { cls: "score-grid" });
    subs.forEach(function (s) {
      var x = sum[s]; if (!x) return;
      var bar = h("div", { cls: "meter" }, [h("i", { w: pct(x.o, x.m) })]);
      grid.appendChild(h("div", { cls: "score" }, [h("div", { cls: "sub", text: s + (s === "Drawing" ? " (not in total)" : "") }),
        h("div", { cls: "val", text: pct(x.o, x.m) + "%" }), h("div", { cls: "of", text: x.o + " of " + x.m + " marks, " + x.n + " tests" }), bar]));
    });
    p.appendChild(grid);
    p.appendChild(h("h3", { cls: "mt-26", text: "Every class test" }));
    var rows = r.tests.slice().sort(function (a, b) {
      var d = function (s) { var q = s.split("/"); return q[2] + q[1] + q[0]; }; return d(a.date) < d(b.date) ? -1 : 1; });
    p.appendChild(h("div", { cls: "tw", tabindex: "0", role: "region", "aria-label": "Every class test" }, [h("table", { cls: "res-table" }, [
      h("thead", null, [h("tr", null, ["Date", "Subject", "Test", "Marks", "Score"].map(function (x, i) { return h("th", { scope: "col", cls: i > 2 ? "num" : "", text: x }); }))]),
      h("tbody", null, rows.map(function (t) {
        return h("tr", null, [h("td", { text: t.date }), h("td", { text: t.subject + (t.counts ? "" : " *") }), h("td", { text: t.term + " " + t.test }),
          h("td", { cls: "num" + (t.obtained === t.max ? " full" : ""), text: t.obtained + " / " + t.max }), h("td", { cls: "num", text: pct(t.obtained, t.max) + "%" })]);
      }))])]));
    p.appendChild(h("p", { cls: "note-src", text: "* Drawing is kept outside the overall total, as her parents decided." }));
    if (r.lost && r.lost.length) {
      p.appendChild(h("h3", { cls: "mt-26", text: "Where the few marks went" }));
      p.appendChild(h("div", { cls: "tw", tabindex: "0", role: "region", "aria-label": "Where the few marks went" }, [h("table", { cls: "res-table" }, [
        h("thead", null, [h("tr", null, ["Subject", "Test", "Question", "Marks"].map(function (x, i) { return h("th", { scope: "col", cls: i > 2 ? "num" : "", text: x }); }))]),
        h("tbody", null, r.lost.map(function (q) {
          return h("tr", null, [h("td", { text: q.subject }), h("td", { text: q.test }), h("td", { text: q.q }), h("td", { cls: "num", text: q.got + " / " + q.max })]);
        }))])]));
    }
    p.appendChild(h("p", { cls: "note-src", text: r.source }));
  }

  /* ---------- galleries and the full-screen viewer ---------- */
  var LB = { list: [], i: 0, from: null };
  function albums(p, list, tab) {
    if (!list.length) { p.appendChild(h("div", { cls: "empty-state", text: "Nothing in " + tab + " yet." })); return; }
    list.forEach(function (al) {
      var box = h("div", { cls: "album" }, [h("h3", { text: al.title }), al.note ? h("p", { text: al.note }) : null]);
      var g = h("div", { cls: "gal" });
      al.items.forEach(function (it, i) {
        var im = h("img", { alt: "", width: "520", height: "650", "data-src": it.thumb });
        var b = h("button", { type: "button", "aria-label": "Open " + it.cap, onclick: function () { openLB(al.items, i, b); } }, [im, h("span", { cls: "cap", text: it.cap })]);
        g.appendChild(b); lazy(im);
      });
      box.appendChild(g); p.appendChild(box);
    });
  }
  var lb = $("#lb"), lbImg = $("#lbImg"), lbCap = $("#lbCap"), lbCount = $("#lbCount");
  function showLB() {
    var it = LB.list[LB.i];
    lbCap.textContent = it.cap; lbCount.textContent = (LB.i + 1) + " of " + LB.list.length;
    lbImg.removeAttribute("src"); lbImg.alt = it.cap;
    img(it.thumb).then(function (u) { if (LB.list[LB.i] === it && !lbImg.src) lbImg.src = u; });
    img(it.full).then(function (u) { if (LB.list[LB.i] === it) lbImg.src = u; });
  }
  function openLB(list, i, from) { LB = { list: list, i: i, from: from }; lb.hidden = false; document.body.style.overflow = "hidden"; showLB(); $("#lbClose").focus(); }
  function closeLB() { lb.hidden = true; document.body.style.overflow = ""; if (LB.from) LB.from.focus(); }
  function step(d) { LB.i = (LB.i + d + LB.list.length) % LB.list.length; showLB(); }
  $("#lbClose").addEventListener("click", closeLB);
  $("#lbPrev").addEventListener("click", function () { step(-1); });
  $("#lbNext").addEventListener("click", function () { step(1); });
  $("#lbFull").addEventListener("click", function () { var it = LB.list[LB.i]; img(it.full).then(function (u) { window.open(u, "_blank", "noopener"); }); });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") closeLB(); else if (e.key === "ArrowLeft") step(-1); else if (e.key === "ArrowRight") step(1);
    else if (e.key === "Tab") { var f = lb.querySelectorAll("button"), a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });
  var sx = null;
  lb.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", function (e) { if (sx === null) return; var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); sx = null; });

  /* ---------- parents' cards ---------- */
  var renderBase = render;
  function parentCard(m, who, pron, blurb, later) {
    var im = h("img", { alt: "Portrait of " + m.name, width: "120", height: "150", "data-src": m.photo.thumb });
    var link = m.url ? h("a", { cls: "btn btn-line", href: m.url, target: "_blank", rel: "noopener", text: "Visit my " + who + "’s website ↗" })
                     : h("p", { text: later });
    var card = h("div", { cls: "mother" }, [im, h("div", null, [h("p", { cls: "k", text: "My " + who + "’s website" }), h("h3", { text: "My " + who + ", " + m.name }),
      h("p", { text: blurb }), link])]);
    return { card: card, im: im };
  }
  render = function (keep) {
    renderBase(keep);
    var box = $("#mother");
    if (!DATA || box.dataset.done) return;
    box.dataset.done = "1";
    var cards = [];
    if (DATA.father) cards.push(parentCard(DATA.father, "father", "his", "Merchandising Team Leader in Bangladesh’s apparel industry. He built this website for Ruzba.", "His website link will appear here once it is live."));
    if (DATA.mother) cards.push(parentCard(DATA.mother, "mother", "her", "First Class graduate in Zoology. She guides and teaches Ruzba every day.", "Her website link will appear here once it is live."));
    box.replaceChildren(h("div", { cls: "parents" }, cards.map(function (c) { return c.card; })));
    cards.forEach(function (c) { lazy(c.im); });
  };
  window.addEventListener("hashchange", function () { if (DATA) render(); });
})();
