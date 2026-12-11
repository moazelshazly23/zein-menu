/* مطعم زين — منطق المنيو والطلب */
(function () {
  "use strict";

  var STORAGE_KEY = "zein_cart_v1";
  var PRICE = MENU_DATA.price;
  var CURRENCY = MENU_DATA.currency;

  var cart = loadCart(); // { itemKey: qty }
  var menuIndex = {}; // itemKey -> {name, section}

  var menuEl = document.getElementById("menu");
  var navEl = document.getElementById("sectionNav");
  var cartBar = document.getElementById("cartBar");
  var cartCount = document.getElementById("cartCount");
  var cartTotal = document.getElementById("cartTotal");
  var overlay = document.getElementById("overlay");
  var sheet = document.getElementById("reviewSheet");
  var reviewList = document.getElementById("reviewList");
  var reviewTotal = document.getElementById("reviewTotal");
  var sendBtn = document.getElementById("sendOrder");
  var notesEl = document.getElementById("orderNotes");

  /* ---------- helpers ---------- */
  function loadCart() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return {};
      var clean = {};
      Object.keys(parsed).forEach(function (k) {
        var n = parseInt(parsed[k], 10);
        if (n > 0) clean[k] = n;
      });
      return clean;
    } catch (e) {
      return {};
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch (e) {
      /* storage may be unavailable; cart still works in memory */
    }
  }

  function keyFor(sectionId, name) {
    return sectionId + "::" + name;
  }

  function countItems() {
    var n = 0;
    Object.keys(cart).forEach(function (k) { n += cart[k]; });
    return n;
  }

  function totalPrice() {
    return countItems() * PRICE;
  }

  /* a section is either a flat list of items or a list of sub-groups
     (the small badges the printed menu prints inside a section) */
  function blocksFor(section) {
    if (section.groups && section.groups.length) return section.groups;
    return [{ items: section.items || [] }];
  }

  function noteEl(text) {
    var p = document.createElement("p");
    p.className = "section-note";
    p.textContent = text;
    return p;
  }

  /* ---------- render menu ---------- */
  function buildMenu() {
    var navFrag = document.createDocumentFragment();
    var menuFrag = document.createDocumentFragment();

    MENU_DATA.sections.forEach(function (section) {
      menuIndex[section.id] = section;

      // nav chip
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "nav-chip";
      chip.textContent = section.title;
      chip.dataset.target = "sec-" + section.id;
      chip.addEventListener("click", function () {
        var target = document.getElementById("sec-" + section.id);
        if (target) {
          var top = target.getBoundingClientRect().top + window.pageYOffset - 62;
          window.scrollTo({ top: top, behavior: "smooth" });
        }
      });
      navFrag.appendChild(chip);

      // section
      var sec = document.createElement("section");
      sec.className = "section";
      sec.id = "sec-" + section.id;

      var head = document.createElement("div");
      head.className = "sec-head";
      var h2 = document.createElement("h2");
      h2.textContent = section.title;
      head.appendChild(h2);
      sec.appendChild(head);

      blocksFor(section).forEach(function (group) {
        var wrap = document.createElement("div");
        wrap.className = "group";

        if (group.title) {
          var subHead = document.createElement("h3");
          subHead.className = "sub-head";
          subHead.textContent = group.title;
          wrap.appendChild(subHead);
        }

        var grid = document.createElement("div");
        grid.className = "grid";

        (group.items || []).forEach(function (name) {
          var key = keyFor(section.id, name);
          menuIndex[key] = { name: name, section: section.title };

          var card = document.createElement("article");
          card.className = "card";
          card.dataset.key = key;

          var title = document.createElement("h3");
          title.className = "card__name";
          title.textContent = name;
          card.appendChild(title);

          var foot = document.createElement("div");
          foot.className = "card__foot";

          var price = document.createElement("div");
          price.className = "card__price";
          price.innerHTML = PRICE + " <span>" + CURRENCY + "</span>";
          foot.appendChild(price);

          var action = document.createElement("div");
          action.className = "card__action";
          action.dataset.role = "action";
          foot.appendChild(action);

          card.appendChild(foot);
          grid.appendChild(card);
          renderCardAction(card, key);
        });

        wrap.appendChild(grid);

        if (group.note) wrap.appendChild(noteEl(group.note));

        sec.appendChild(wrap);
      });

      if (section.note) sec.appendChild(noteEl(section.note));

      menuFrag.appendChild(sec);
    });

    navEl.appendChild(navFrag);
    menuEl.appendChild(menuFrag);
  }

  /* ---------- card action: add button or stepper ---------- */
  function renderCardAction(card, key) {
    var holder = card.querySelector('[data-role="action"]');
    holder.innerHTML = "";
    var qty = cart[key] || 0;

    if (qty > 0) {
      card.classList.add("is-added");
      var stepper = document.createElement("div");
      stepper.className = "stepper";

      var minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "−";
      minus.setAttribute("aria-label", "تقليل الكمية");
      minus.addEventListener("click", function () { changeQty(key, -1); });

      var qtyEl = document.createElement("span");
      qtyEl.className = "qty";
      qtyEl.textContent = qty;

      var plus = document.createElement("button");
      plus.type = "button";
      plus.textContent = "+";
      plus.setAttribute("aria-label", "زيادة الكمية");
      plus.addEventListener("click", function () { changeQty(key, 1); });

      stepper.appendChild(minus);
      stepper.appendChild(qtyEl);
      stepper.appendChild(plus);
      holder.appendChild(stepper);
    } else {
      card.classList.remove("is-added");
      var add = document.createElement("button");
      add.type = "button";
      add.className = "add-btn";
      add.textContent = "إضافة";
      add.setAttribute("aria-label", "إضافة " + (menuIndex[key] ? menuIndex[key].name : ""));
      add.addEventListener("click", function () { changeQty(key, 1); });
      holder.appendChild(add);
    }
  }

  function refreshCard(key) {
    var card = menuEl.querySelector('.card[data-key="' + cssEscape(key) + '"]');
    if (card) renderCardAction(card, key);
  }

  function cssEscape(str) {
    return String(str).replace(/["\\]/g, "\\$&");
  }

  /* ---------- cart mutations ---------- */
  function changeQty(key, delta) {
    var next = (cart[key] || 0) + delta;
    if (next <= 0) {
      delete cart[key];
    } else {
      cart[key] = next;
    }
    saveCart();
    refreshCard(key);
    syncCartUI();
    if (sheet.classList.contains("is-open")) renderReview();
  }

  function setQty(key, qty) {
    if (qty <= 0) delete cart[key];
    else cart[key] = qty;
    saveCart();
    refreshCard(key);
    syncCartUI();
    if (sheet.classList.contains("is-open")) renderReview();
  }

  /* ---------- cart bar ---------- */
  function syncCartUI() {
    var n = countItems();
    var total = totalPrice();
    cartCount.textContent = n;
    cartTotal.textContent = total;
    cartBar.hidden = n === 0;
    document.body.classList.toggle("has-cart", n > 0);
    if (n === 0 && sheet.classList.contains("is-open")) closeSheet();
  }

  /* ---------- review sheet ---------- */
  function renderReview() {
    reviewList.innerHTML = "";
    var keys = Object.keys(cart);
    if (keys.length === 0) {
      var empty = document.createElement("p");
      empty.className = "sheet__empty";
      empty.textContent = "الطلب فاضي، اختار أصناف من المنيو الأول.";
      reviewList.appendChild(empty);
      reviewTotal.textContent = "0";
      sendBtn.classList.add("is-disabled");
      sendBtn.setAttribute("href", "#");
      return;
    }

    keys.forEach(function (key) {
      var info = menuIndex[key] || { name: key.split("::")[1] || key };
      var qty = cart[key];

      var row = document.createElement("div");
      row.className = "line";

      var nameEl = document.createElement("div");
      nameEl.className = "line__name";
      nameEl.textContent = info.name;
      row.appendChild(nameEl);

      var stepper = document.createElement("div");
      stepper.className = "stepper";

      var minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "−";
      minus.setAttribute("aria-label", "تقليل");
      minus.addEventListener("click", function () { setQty(key, cart[key] - 1); });

      var qtyEl = document.createElement("span");
      qtyEl.className = "qty";
      qtyEl.textContent = qty;

      var plus = document.createElement("button");
      plus.type = "button";
      plus.textContent = "+";
      plus.setAttribute("aria-label", "زيادة");
      plus.addEventListener("click", function () { setQty(key, cart[key] + 1); });

      stepper.appendChild(minus);
      stepper.appendChild(qtyEl);
      stepper.appendChild(plus);
      row.appendChild(stepper);

      var priceEl = document.createElement("div");
      priceEl.className = "line__price";
      priceEl.textContent = (qty * PRICE) + " " + CURRENCY;
      row.appendChild(priceEl);

      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "line__remove";
      remove.textContent = "✕";
      remove.setAttribute("aria-label", "حذف " + info.name);
      remove.addEventListener("click", function () { setQty(key, 0); });
      row.appendChild(remove);

      reviewList.appendChild(row);
    });

    var total = totalPrice();
    reviewTotal.textContent = total;
    sendBtn.classList.remove("is-disabled");
    sendBtn.setAttribute("href", buildWhatsAppLink());
  }

  function buildWhatsAppLink() {
    var lines = [];
    lines.push("طلب جديد من منيو مطعم زين");
    lines.push("");
    Object.keys(cart).forEach(function (key) {
      var info = menuIndex[key] || { name: key.split("::")[1] || key };
      var qty = cart[key];
      lines.push("• " + info.name + " × " + qty + " = " + (qty * PRICE) + " " + CURRENCY);
    });
    lines.push("");
    lines.push("الإجمالي: " + totalPrice() + " " + CURRENCY);

    var notes = (notesEl && notesEl.value ? notesEl.value : "").trim();
    if (notes) {
      lines.push("");
      lines.push("ملاحظات: " + notes);
    }

    var text = lines.join("\n");
    return "https://wa.me/" + MENU_DATA.restaurant.whatsapp + "?text=" + encodeURIComponent(text);
  }

  function openSheet() {
    renderReview();
    sheet.hidden = false;
    overlay.hidden = false;
    requestAnimationFrame(function () {
      overlay.classList.add("is-open");
      sheet.classList.add("is-open");
    });
    document.body.style.overflow = "hidden";
  }

  function closeSheet() {
    overlay.classList.remove("is-open");
    sheet.classList.remove("is-open");
    document.body.style.overflow = "";
    window.setTimeout(function () {
      if (!sheet.classList.contains("is-open")) {
        sheet.hidden = true;
        overlay.hidden = true;
      }
    }, 280);
  }

  /* ---------- nav active state on scroll ---------- */
  function trackScroll() {
    var sections = Array.prototype.slice.call(menuEl.querySelectorAll(".section"));
    var chips = Array.prototype.slice.call(navEl.querySelectorAll(".nav-chip"));
    if (!sections.length || !("IntersectionObserver" in window)) return;

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          var id = entry.target.id;
          chips.forEach(function (c) {
            c.classList.toggle("is-active", c.dataset.target === id);
          });
        }
      });
    }, { rootMargin: "-62px 0px -70% 0px", threshold: 0 });

    sections.forEach(function (s) { observer.observe(s); });
  }

  /* ---------- events ---------- */
  document.getElementById("openReview").addEventListener("click", openSheet);
  document.getElementById("closeReview").addEventListener("click", closeSheet);
  overlay.addEventListener("click", closeSheet);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && sheet.classList.contains("is-open")) closeSheet();
  });
  if (notesEl) {
    notesEl.addEventListener("input", function () {
      if (Object.keys(cart).length) sendBtn.setAttribute("href", buildWhatsAppLink());
    });
  }

  /* ---------- init ---------- */
  buildMenu();
  syncCartUI();
  trackScroll();
})();
