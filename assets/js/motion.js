/* Ruzba keepsake: motion upgrades. Loaded with defer after site.js.
   Hero word split, hero light pause, card spotlight, AI typing line.
   Does nothing when the visitor prefers reduced motion. */
(function () {
  "use strict";
  if (!window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    /* 1. Split the hero headline into words, keeping <em> styling. */
    var h1 = document.querySelector(".hero h1");
    if (h1) {
      var wi = 0;
      var split = function (node) {
        Array.prototype.slice.call(node.childNodes).forEach(function (n) {
          if (n.nodeType === 3) {
            var frag = document.createDocumentFragment();
            n.textContent.split(/(\s+)/).forEach(function (part) {
              if (!part) return;
              if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
              var s = document.createElement("span");
              s.className = "w"; s.textContent = part;
              s.style.setProperty("--wi", wi++);
              frag.appendChild(s);
            });
            node.replaceChild(frag, n);
          } else if (n.nodeType === 1) { split(n); }
        });
      };
      h1.setAttribute("aria-label", h1.textContent.replace(/\s+/g, " ").trim());
      split(h1);
    }

    /* 2. Pause the hero light when the hero is off screen. */
    var hero = document.querySelector(".hero");
    if (hero && "IntersectionObserver" in window) {
      var heroIo = new IntersectionObserver(function (es) {
        es.forEach(function (e) { hero.classList.toggle("is-off", !e.isIntersecting); });
      });
      heroIo.observe(hero);
    }

    /* 3. Card spotlight follows the pointer (desktop only). */
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      document.querySelectorAll(".card, .res, .contact-photo").forEach(function (el) {
        el.classList.add("spot");
        el.addEventListener("pointermove", function (ev) {
          var r = el.getBoundingClientRect();
          el.style.setProperty("--mx", (ev.clientX - r.left) + "px");
          el.style.setProperty("--my", (ev.clientY - r.top) + "px");
        });
      });
    }

    /* 4. AI title types once, then the tool chips light up in turn. */
    var ai = document.getElementById("ai");
    var title = ai && ai.querySelector("h2.title");
    if (title && "IntersectionObserver" in window) {
      var full = title.textContent;
      title.setAttribute("aria-label", full);
      var chips = ai.querySelectorAll(".ai-tools .chip");
      var aiIo = new IntersectionObserver(function (es) {
        if (!es[0].isIntersecting) return;
        aiIo.disconnect();
        var text = document.createElement("span");
        text.setAttribute("aria-hidden", "true");
        var caret = document.createElement("span");
        caret.className = "typed-caret"; caret.setAttribute("aria-hidden", "true");
        title.textContent = "";
        title.appendChild(text); title.appendChild(caret);
        var i = 0;
        var tick = function () {
          text.textContent = full.slice(0, ++i);
          if (i < full.length) { setTimeout(tick, 42); return; }
          Array.prototype.forEach.call(chips, function (c, k) {
            setTimeout(function () { c.classList.add("lit"); }, 220 + k * 260);
          });
          setTimeout(function () { caret.remove(); }, 1800);
        };
        setTimeout(tick, 250);
      }, { threshold: 0.4 });
      aiIo.observe(title);
    }
  } catch (e) { /* motion is decoration; never break the page */ }
})();
