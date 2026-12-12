/* مطعم زين — منطق المنيو والطلب */
(function () {
  "use strict";

  var STORAGE_KEY = "zein_cart_v2";
  var CUST_KEY = "zein_cust_v1";
  var CURRENCY = MENU_DATA.currency;
  var MODE_LABEL = { delivery: "توصيل", pickup: "استلام من الفرع" };

  var cart = loadCart(); // { itemKey: qty }
  var cust = loadCust(); // { mode, name, phone, address }
  var attempted = false; // هل حاول يبعت الطلب قبل كده؟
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
  var modeGroup = document.getElementById("modeGroup");
  var modeBtns = Array.prototype.slice.call(modeGroup.querySelectorAll(".mode__opt"));
  var nameEl = document.getElementById("custName");
  var phoneEl = document.getElementById("custPhone");
  var addressEl = document.getElementById("custAddress");
  var addressField = document.getElementById("addressField");
  var formError = document.getElementById("formError");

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

  function loadCust() {
    var base = { mode: "delivery", name: "", phone: "", address: "" };
    try {
      var raw = localStorage.getItem(CUST_KEY);
      if (!raw) return base;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return base;
      if (parsed.mode === "pickup" || parsed.mode === "delivery") base.mode = parsed.mode;
      if (typeof parsed.name === "string") base.name = parsed.name;
      if (typeof parsed.phone === "string") base.phone = parsed.phone;
      if (typeof parsed.address === "string") base.address = parsed.address;
      return base;
    } catch (e) {
      return base;
    }
  }

  function saveCust() {
    try {
      localStorage.setItem(CUST_KEY, JSON.stringify(cust));
    } catch (e) {
      /* storage may be unavailable */
    }
  }

  function keyFor(sectionId, name, size) {
    return sectionId + "::" + name + (size ? "::" + size : "");
  }

  function unitPrice(key) {
    var info = menuIndex[key];
    return info && typeof info.price === "number" ? info.price : 0;
  }

  function lineLabel(info, key) {
    var name = info && info.name ? info.name : (String(key).split("::")[1] || String(key));
    return info && info.size ? name + " (" + info.size + ")" : name;
  }

  function countItems() {
    var n = 0;
    Object.keys(cart).forEach(function (k) { n += cart[k]; });
    return n;
  }

  function totalPrice() {
    var sum = 0;
    Object.keys(cart).forEach(function (k) {
      sum += (cart[k] || 0) * unitPrice(k);
    });
    return sum;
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

                (group.items || []).forEach(function (raw) {
          var spec = typeof raw === "string" ? { name: raw, price: 0 } : raw;
          var name = spec.name;

          if (spec.sizes && spec.sizes.length) {
            var sized = document.createElement("article");
            sized.className = "card card--sized";

            var sizedTitle = document.createElement("h3");
            sizedTitle.className = "card__name";
            sizedTitle.textContent = name;
            sized.appendChild(sizedTitle);

            spec.sizes.forEach(function (size) {
              var sKey = keyFor(section.id, name, size.label);
              menuIndex[sKey] = { name: name, section: section.title, size: size.label, price: size.price };

              var row = document.createElement("div");
              row.className = "size-row";
              row.dataset.rowKey = sKey;
              row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:4px;padding:7px 0;border-top:1px dashed rgba(0,0,0,.14)";

              var rowLabel = document.createElement("span");
              rowLabel.className = "size-row__label";
              rowLabel.textContent = size.label;
              rowLabel.style.cssText = "font-weight:700;font-size:12px;min-width:2em;text-align:start;opacity:.85";
              row.appendChild(rowLabel);

              var rowPrice = document.createElement("div");
              rowPrice.className = "card__price";
              rowPrice.style.cssText = "margin:0;font-size:12px;white-space:nowrap";
              rowPrice.innerHTML = size.price + " <span>" + CURRENCY + "</span>";
              row.appendChild(rowPrice);

              var rowAction = document.createElement("div");
              rowAction.className = "card__action";
              rowAction.dataset.role = "action";
              row.appendChild(rowAction);

              sized.appendChild(row);
              renderCardAction(row, sKey);
            });

            grid.appendChild(sized);
            return;
          }

          var key = keyFor(section.id, name);
          menuIndex[key] = { name: name, section: section.title, price: spec.price || 0 };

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
          price.innerHTML = (spec.price || 0) + " <span>" + CURRENCY + "</span>";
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

      if (holder.closest && holder.closest(".size-row")) {
        [minus, plus].forEach(function (b) {
          b.style.cssText = "padding:2px 5px;font-size:13px;line-height:1.1;min-width:0";
        });
        qtyEl.style.cssText = "font-size:12px;min-width:10px;text-align:center";
        stepper.style.cssText = "display:flex;align-items:center;gap:2px";
        holder.style.flex = "0 0 auto";
      }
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
    var el = menuEl.querySelector('.card[data-key="' + cssEscape(key) + '"]');
    if (!el) el = menuEl.querySelector('[data-row-key="' + cssEscape(key) + '"]');
    if (el) renderCardAction(el, key);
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

  /* ---------- order form: mode + customer fields ---------- */
  function setMode(mode) {
    if (mode !== "pickup") mode = "delivery";
    cust.mode = mode;
    saveCust();
    paintMode();
    addressField.hidden = mode !== "delivery";
    if (attempted) showMissing();
    syncSend();
  }

  function paintMode() {
    modeBtns.forEach(function (btn) {
      var on = btn.dataset.mode === cust.mode;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-checked", on ? "true" : "false");
    });
  }

  function readFields() {
    cust.name = nameEl.value || "";
    cust.phone = phoneEl.value || "";
    cust.address = addressEl.value || "";
    saveCust();
  }

  function digitsOnly(str) {
    return String(str || "").replace(/[^\d]/g, "");
  }

  /* بترجع قائمة الحقول الناقصة بلغتها */
  function missingFields() {
    var out = [];
    if (!cust.name.trim()) out.push({ id: "custName", label: "الاسم" });
    if (digitsOnly(cust.phone).length < 8) out.push({ id: "custPhone", label: "رقم التليفون" });
    if (cust.mode === "delivery" && !cust.address.trim()) out.push({ id: "custAddress", label: "العنوان" });
    return out;
  }

  function markInvalid(missing) {
    ["custName", "custPhone", "custAddress"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var bad = missing.some(function (m) { return m.id === id; });
      el.classList.toggle("is-invalid", bad);
      if (bad) el.setAttribute("aria-invalid", "true");
      else el.removeAttribute("aria-invalid");
    });
  }

  function showMissing() {
    var missing = missingFields();
    if (missing.length) {
      var labels = missing.map(function (m) { return m.label; });
      formError.textContent = "لسه ناقص: " + labels.join("، ");
      formError.hidden = false;
    } else {
      formError.hidden = true;
      formError.textContent = "";
    }
    markInvalid(missing);
    return missing;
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
      formError.hidden = true;
      return;
    }

    keys.forEach(function (key) {
      var info = menuIndex[key] || { name: key.split("::")[1] || key, price: 0 };
      var qty = cart[key];

      var row = document.createElement("div");
      row.className = "line";

      var lineName = lineLabel(info, key);
      var nameCell = document.createElement("div");
      nameCell.className = "line__name";
      nameCell.textContent = lineName;
      row.appendChild(nameCell);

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
      priceEl.textContent = (qty * (info.price || 0)) + " " + CURRENCY;
      row.appendChild(priceEl);

      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "line__remove";
      remove.textContent = "✕";
      remove.setAttribute("aria-label", "حذف " + lineLabel(info, key));
      remove.addEventListener("click", function () { setQty(key, 0); });
      row.appendChild(remove);

      reviewList.appendChild(row);
    });

    var total = totalPrice();
    reviewTotal.textContent = total;
    sendBtn.classList.remove("is-disabled");
    syncSend();
  }

  /* بيحدّث لينك واتساب، ولو العميل حاول يبعت بيوريه الناقص */
  function syncSend() {
    if (Object.keys(cart).length === 0) return;
    sendBtn.setAttribute("href", buildWhatsAppLink());
    if (attempted) showMissing();
  }

  function buildWhatsAppLink() {
    var lines = [];
    lines.push("طلب جديد من منيو مطعم زين");
    lines.push("طريقة الاستلام: " + (MODE_LABEL[cust.mode] || MODE_LABEL.delivery));

    var name = cust.name.trim();
    var phone = cust.phone.trim();
    var address = cust.address.trim();
    var notes = (notesEl && notesEl.value ? notesEl.value : "").trim();

    if (name) lines.push("الاسم: " + name);
    if (phone) lines.push("رقم التليفون: " + phone);
    if (cust.mode === "delivery" && address) lines.push("العنوان: " + address);
    if (notes) lines.push("ملاحظات: " + notes);

    lines.push("");
    Object.keys(cart).forEach(function (key) {
      var info = menuIndex[key] || { name: key.split("::")[1] || key, price: 0 };
      var qty = cart[key];
      lines.push("• " + lineLabel(info, key) + " × " + qty + " = " + (qty * (info.price || 0)) + " " + CURRENCY);
    });
    lines.push("");
    lines.push("الإجمالي: " + totalPrice() + " " + CURRENCY);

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

  modeBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      setMode(btn.dataset.mode);
    });
  });

  [nameEl, phoneEl, addressEl].forEach(function (el) {
    el.addEventListener("input", function () {
      readFields();
      if (attempted) showMissing();
      syncSend();
    });
  });

  if (notesEl) {
    notesEl.addEventListener("input", function () {
      if (Object.keys(cart).length) sendBtn.setAttribute("href", buildWhatsAppLink());
    });
  }

  sendBtn.addEventListener("click", function (e) {
    if (Object.keys(cart).length === 0) {
      e.preventDefault();
      return;
    }
    attempted = true;
    readFields();
    var missing = showMissing();
    if (missing.length) {
      e.preventDefault();
      var first = document.getElementById(missing[0].id);
      if (first) {
        if (first.scrollIntoView) first.scrollIntoView({ block: "center", behavior: "smooth" });
        first.focus({ preventScroll: true });
      }
      return;
    }
    formError.hidden = true;
    sendBtn.setAttribute("href", buildWhatsAppLink());
  });

  /* ---------- init ---------- */
  nameEl.value = cust.name;
  phoneEl.value = cust.phone;
  addressEl.value = cust.address;
  paintMode();
  addressField.hidden = cust.mode !== "delivery";

  buildMenu();
  syncCartUI();
  trackScroll();
})();
