/* Budgie, a friendly little budget tracker.
   Everything (your name, income, categories, goal) saves in your browser
   with localStorage. No account, no server, just your numbers on your device. */
(function () {
  "use strict";

  /* Gradient palette categories can wear. Color keys are allowlisted so
     saved data can never inject arbitrary CSS. */
  var PALETTE = {
    pink:   { label: "Pink",   hex: "#ff5da2" },
    blue:   { label: "Blue",   hex: "#38bdf8" },
    violet: { label: "Violet", hex: "#a855f7" },
    green:  { label: "Green",  hex: "#4ade80" },
    ember:  { label: "Ember",  hex: "#fb7185" },
    cyan:   { label: "Cyan",   hex: "#22d3ee" },
    lime:   { label: "Lime",   hex: "#a3e635" },
    rose:   { label: "Rose",   hex: "#f43f5e" },
    teal:   { label: "Teal",   hex: "#2dd4bf" },
    gold:   { label: "Gold",   hex: "#fbbf24" }
  };
  var COLOR_KEYS = Object.keys(PALETTE);
  var MAX_CATEGORIES = 24;
  var MAX_NAME = 30;
  var MAX_CAT_NAME = 40;
  var MAX_GOAL = 10000000;
  var MAX_GOAL_NAME = 40;
  var STORAGE_KEY = "budgie-v2";
  var OLD_KEY = "budget"; /* pre-redesign save format */

  function uid() {
    return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function defaultCategories() {
    return [
      { id: uid(), name: "Food", amount: 620, color: "pink" },
      { id: uid(), name: "Utilities", amount: 210, color: "blue" },
      { id: uid(), name: "Entertainment", amount: 280, color: "violet" },
      { id: uid(), name: "Transport", amount: 340, color: "green" }
    ];
  }
  function defaults() {
    return {
      name: "",
      income: 3200,
      categories: defaultCategories(),
      goal: { name: "Trip fund", target: 1500, saved: 640 },
      glowDim: false,
      touched: false /* becomes true once the sample numbers are edited */
    };
  }

  function cleanAmount(v) {
    var n = typeof v === "number" ? v : parseFloat(v);
    return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
  }
  function cleanName(v, max) {
    return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
  }
  /* Validate anything coming out of localStorage before trusting it. */
  function sanitize(raw) {
    if (!raw || typeof raw !== "object") return null;
    var cats = [];
    if (Array.isArray(raw.categories)) {
      raw.categories.slice(0, MAX_CATEGORIES).forEach(function (c) {
        if (!c || typeof c !== "object") return;
        var name = cleanName(c.name, MAX_CAT_NAME);
        if (!name) return;
        cats.push({
          id: typeof c.id === "string" && c.id ? c.id.slice(0, 40) : uid(),
          name: name,
          amount: cleanAmount(c.amount),
          color: COLOR_KEYS.indexOf(c.color) >= 0 ? c.color : "violet"
        });
      });
    }
    /* Goal: new shape is {name, target, saved}. Older saves only had a
       flat goalSaved number with a fixed $1,500 target, so migrate that. */
    var g = raw.goal && typeof raw.goal === "object" ? raw.goal : {};
    var goalTarget = Math.min(MAX_GOAL, cleanAmount(g.target));
    return {
      name: cleanName(raw.name, MAX_NAME),
      income: cleanAmount(raw.income),
      categories: cats,
      goal: {
        name: cleanName(g.name, MAX_GOAL_NAME) || "Trip fund",
        target: goalTarget > 0 ? goalTarget : 1500,
        saved: Math.min(MAX_GOAL, cleanAmount(
          g.saved !== undefined ? g.saved : raw.goalSaved))
      },
      glowDim: raw.glowDim === true,
      touched: raw.touched === true
    };
  }

  function load() {
    try {
      var saved = sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY)));
      if (saved) return saved;
    } catch (e) { /* fall through to migration / defaults */ }
    /* Migrate the old site's save: {income, food, utilities, entertainment, transport} */
    try {
      var old = JSON.parse(localStorage.getItem(OLD_KEY));
      if (old && typeof old === "object") {
        var migrated = defaults();
        migrated.income = cleanAmount(old.income);
        var oldAmounts = {
          Food: old.food, Utilities: old.utilities,
          Entertainment: old.entertainment, Transport: old.transport
        };
        migrated.categories.forEach(function (c) { c.amount = cleanAmount(oldAmounts[c.name]); });
        migrated.goal.saved = 0;
        migrated.touched = true;
        return migrated;
      }
    } catch (e) { /* fresh start */ }
    return defaults();
  }

  var state = load();
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }
  function touch() {
    if (!state.touched) { state.touched = true; }
    save();
  }

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) {
    var whole = Math.round(n) === n;
    return new Intl.NumberFormat("en-US", {
      style: "currency", currency: "USD",
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2
    }).format(n);
  };
  var pct = function (part, whole) { return whole > 0 ? (part / whole) * 100 : 0; };
  var pctText = function (v) {
    return (Math.round(v * 10) / 10).toString().replace(/\.0$/, "") + "%";
  };
  function totals() {
    var spent = state.categories.reduce(function (s, c) { return s + c.amount; }, 0);
    return { spent: spent, left: state.income - spent };
  }

  /* ---------- toast ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 3200);
  }

  /* ---------- greeting name ---------- */
  function renderName() {
    $("greetName").textContent = state.name || "friend";
    $("samplePill").hidden = state.touched;
  }
  function openNameForm() {
    showTab("dashboard");
    var form = $("nameForm");
    form.hidden = false;
    $("nameInput").value = state.name;
    $("nameInput").focus();
    $("nameInput").select();
  }
  $("editNameBtn").addEventListener("click", function () { setMenu(false); openNameForm(); });
  $("editNameBtn2").addEventListener("click", openNameForm);
  $("nameCancel").addEventListener("click", function () {
    $("nameForm").hidden = true;
    $("editNameBtn2").focus();
  });
  $("nameForm").addEventListener("submit", function (e) {
    e.preventDefault();
    state.name = cleanName($("nameInput").value, MAX_NAME);
    touch();
    renderName();
    $("nameForm").hidden = true;
    toast(state.name ? "Hey " + state.name + "! Budgie will remember that." : "No name, no problem. Hey friend!");
  });

  /* ---------- dashboard category cards + legend ---------- */
  function renderCards() {
    var bento = $("bento");
    bento.textContent = "";
    $("emptyCats").hidden = state.categories.length > 0;
    state.categories.forEach(function (cat) {
      var card = document.createElement("article");
      card.className = "cat cat-" + cat.color;
      card.setAttribute("aria-label", cat.name + " spending");

      var head = document.createElement("div"); head.className = "cat-head";
      var label = document.createElement("p");
      label.className = "eyebrow";
      label.textContent = cat.name;
      label.title = cat.name;
      var ico = document.createElement("span");
      ico.className = "cat-ico"; ico.setAttribute("aria-hidden", "true");
      var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "M12 3v18M7 7.5c0-1.7 2.2-3 5-3s5 1.3 5 3-2 2.6-5 3.2-5 1.6-5 3.3 2.2 3 5 3 5-1.3 5-3");
      svg.appendChild(path); ico.appendChild(svg);
      head.appendChild(label); head.appendChild(ico);

      var amount = document.createElement("p");
      amount.className = "dotted dotted-sm cat-amount";
      amount.textContent = fmt(cat.amount);

      var meta = document.createElement("p");
      meta.className = "cat-meta";
      meta.textContent = state.income > 0
        ? pctText(pct(cat.amount, state.income)) + " of your income"
        : "add your income to see the share";

      var bar = document.createElement("div");
      bar.className = "dotbar"; bar.setAttribute("aria-hidden", "true");
      var share = pct(cat.amount, state.income);
      var on = cat.amount > 0 && state.income > 0
        ? Math.max(1, Math.round(Math.min(share, 35) / 35 * 16)) : 0;
      for (var i = 0; i < 16; i++) {
        var d = document.createElement("i");
        if (i < on) d.className = "on";
        bar.appendChild(d);
      }

      card.appendChild(head); card.appendChild(amount);
      card.appendChild(meta); card.appendChild(bar);
      bento.appendChild(card);
    });

    var legend = $("legend");
    legend.textContent = "";
    var t = totals();
    state.categories.concat([{ name: "Left over", amount: Math.max(t.left, 0), color: null }])
      .forEach(function (item) {
        var li = document.createElement("li");
        var dot = document.createElement("span"); dot.className = "dot";
        var hex = item.color ? PALETTE[item.color].hex : "#f0abfc";
        dot.style.background = hex; dot.style.color = hex;
        var name = document.createElement("span");
        name.className = "lname"; name.textContent = item.name; name.title = item.name;
        var amt = document.createElement("span");
        amt.className = "lamt"; amt.textContent = fmt(item.amount);
        li.appendChild(dot); li.appendChild(name); li.appendChild(amt);
        legend.appendChild(li);
      });
  }

  /* ---------- dotted ring ---------- */
  var RING_DOTS = 72, ringDots = [];
  (function buildRing() {
    var svg = $("ring"), NS = "http://www.w3.org/2000/svg";
    for (var i = 0; i < RING_DOTS; i++) {
      var angle = (i / RING_DOTS) * Math.PI * 2 - Math.PI / 2;
      var c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", 110 + Math.cos(angle) * 88);
      c.setAttribute("cy", 110 + Math.sin(angle) * 88);
      c.setAttribute("r", 4.4);
      svg.appendChild(c);
      ringDots.push(c);
    }
  })();

  function paintRing() {
    var t = totals();
    var total = Math.max(state.income, t.spent, 1);
    var bounds = [], acc = 0;
    state.categories.forEach(function (c) {
      acc += c.amount / total;
      bounds.push({ until: acc, color: PALETTE[c.color].hex });
    });
    if (t.left > 0) bounds.push({ until: acc + t.left / total, color: "#f0abfc" });
    ringDots.forEach(function (dot, i) {
      var pos = (i + 0.5) / RING_DOTS, color = "rgba(255,255,255,.14)";
      for (var j = 0; j < bounds.length; j++) {
        if (pos <= bounds[j].until) { color = bounds[j].color; break; }
      }
      dot.setAttribute("fill", color);
      dot.style.filter = color.indexOf("rgba") === 0 ? "none" : "drop-shadow(0 0 5px " + color + ")";
    });
  }

  /* ---------- main render ---------- */
  function render() {
    var t = totals();
    var rate = pct(t.left, state.income);
    var hasIncome = state.income > 0;

    $("heroLeft").textContent = fmt(t.left);
    document.querySelector(".hero").classList.toggle("over", t.left < 0);
    $("heroSub").textContent = t.left >= 0
      ? "still in your pocket after everything"
      : "over budget this month. Let's fix that together";
    $("chipIncome").textContent = fmt(state.income);
    $("chipSpent").textContent = fmt(t.spent);
    $("chipRate").textContent = hasIncome ? pctText(rate) : "n/a";
    $("ringRate").textContent = hasIncome ? pctText(Math.max(rate, 0)) : "n/a";

    renderCards();
    paintRing();
    renderName();

    var insight;
    if (!hasIncome) {
      insight = "Add your income in the Budget tab and I'll crunch the numbers for you right away!";
    } else if (state.categories.length === 0) {
      insight = "No categories yet! Add the stuff you actually spend on and I'll keep an eye on it for you.";
    } else if (t.left < 0) {
      var biggest = state.categories.slice().sort(function (a, b) { return b.amount - a.amount; })[0];
      insight = "Okay so we're " + fmt(Math.abs(t.left)) + " over right now. No stress, it happens! " +
        biggest.name + " is the biggest one at " + fmt(biggest.amount) + ". Want to trim a little there together?";
    } else if (rate >= 40) {
      insight = "You're keeping " + pctText(rate) + " of your income this month. That's actually really good! Keep going, we got this!";
    } else if (rate >= 20) {
      insight = "Saving " + pctText(rate) + " of your income is a solid, healthy pace. I'm proud of you. Steady wins!";
    } else if (rate > 0) {
      insight = "You've still got " + fmt(t.left) + " left, and that counts! Even a tiny bit saved every month adds up so fast.";
    } else {
      insight = "Everything's spoken for this month. Want to find a little wiggle room together in the Budget tab?";
    }
    $("insightText").textContent = insight;

    $("sumIncome").textContent = fmt(state.income);
    $("sumSpent").textContent = fmt(t.spent);
    $("sumLeft").textContent = fmt(t.left);
    $("sumRate").textContent = hasIncome ? pctText(rate) : "n/a";
    $("budgetNote").textContent = t.left >= 0
      ? "That leaves you " + fmt(t.left) + " for savings, goals, or a little treat. You earned it."
      : "That's " + fmt(Math.abs(t.left)) + " more than you brought in. Try nudging a category down and watch the dashboard cheer up.";
  }

  /* ---------- category editor (Budget tab) ---------- */
  function renderEditor() {
    var wrap = $("catFields");
    wrap.textContent = "";
    state.categories.forEach(function (cat) {
      var row = document.createElement("div");
      row.className = "cat-editor";

      /* name + color swatches */
      var nameField = document.createElement("div"); nameField.className = "field";
      var nameLabel = document.createElement("label");
      nameLabel.htmlFor = "cat-name-" + cat.id;
      var dot = document.createElement("span"); dot.className = "dot";
      dot.style.background = PALETTE[cat.color].hex;
      dot.style.color = PALETTE[cat.color].hex;
      nameLabel.appendChild(dot);
      nameLabel.appendChild(document.createTextNode("Category name"));
      var nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.id = "cat-name-" + cat.id;
      nameInput.maxLength = MAX_CAT_NAME;
      nameInput.value = cat.name;
      nameInput.setAttribute("aria-label", "Rename " + cat.name);
      nameInput.addEventListener("input", function () {
        cat.name = nameInput.value.slice(0, MAX_CAT_NAME);
        touch(); render();
      });
      nameInput.addEventListener("blur", function () {
        if (!cleanName(cat.name, MAX_CAT_NAME)) cat.name = "Category";
        else cat.name = cleanName(cat.name, MAX_CAT_NAME);
        nameInput.value = cat.name;
        touch(); render();
      });

      var swatches = document.createElement("div");
      swatches.className = "swatches";
      swatches.setAttribute("role", "group");
      swatches.setAttribute("aria-label", "Color for " + cat.name);
      COLOR_KEYS.forEach(function (key) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "swatch cat-" + key;
        b.setAttribute("aria-pressed", cat.color === key ? "true" : "false");
        b.setAttribute("aria-label", PALETTE[key].label + " gradient");
        b.title = PALETTE[key].label;
        b.addEventListener("click", function () {
          cat.color = key;
          touch(); render(); renderEditor();
          toast(cat.name + " is " + PALETTE[key].label.toLowerCase() + " now. Cute!");
        });
        swatches.appendChild(b);
      });
      nameField.appendChild(nameLabel);
      nameField.appendChild(nameInput);
      nameField.appendChild(swatches);

      /* amount */
      var amtField = document.createElement("div"); amtField.className = "field";
      var amtLabel = document.createElement("label");
      amtLabel.htmlFor = "cat-amt-" + cat.id;
      amtLabel.textContent = "Monthly amount";
      var money = document.createElement("div"); money.className = "money-input";
      var sign = document.createElement("span");
      sign.setAttribute("aria-hidden", "true"); sign.textContent = "$";
      var amtInput = document.createElement("input");
      amtInput.type = "number";
      amtInput.id = "cat-amt-" + cat.id;
      amtInput.inputMode = "decimal";
      amtInput.min = "0"; amtInput.step = "any";
      amtInput.value = cat.amount || "";
      amtInput.placeholder = "0";
      amtInput.setAttribute("aria-label", cat.name + " spending in dollars");
      amtInput.addEventListener("input", function () {
        cat.amount = cleanAmount(amtInput.value);
        touch(); render();
      });
      money.appendChild(sign); money.appendChild(amtInput);
      amtField.appendChild(amtLabel); amtField.appendChild(money);

      /* delete */
      var del = document.createElement("button");
      del.type = "button";
      del.className = "delete-cat";
      del.textContent = "Remove";
      del.setAttribute("aria-label", "Remove " + cat.name + " category");
      del.addEventListener("click", function () {
        if (!window.confirm("Remove the \"" + cat.name + "\" category?")) return;
        state.categories = state.categories.filter(function (c) { return c.id !== cat.id; });
        touch(); render(); renderEditor();
        toast(cat.name + " removed. You can always add it back!");
      });

      row.appendChild(nameField);
      row.appendChild(amtField);
      row.appendChild(del);
      wrap.appendChild(row);
    });
  }

  function addCategory() {
    if (state.categories.length >= MAX_CATEGORIES) {
      toast("That's a lot of categories! Remove one before adding another.");
      return;
    }
    var used = state.categories.map(function (c) { return c.color; });
    var color = COLOR_KEYS.filter(function (k) { return used.indexOf(k) < 0; })[0]
      || COLOR_KEYS[state.categories.length % COLOR_KEYS.length];
    var cat = { id: uid(), name: "New category", amount: 0, color: color };
    state.categories.push(cat);
    touch(); render(); renderEditor();
    showTab("budget");
    var input = $("cat-name-" + cat.id);
    if (input) { input.focus(); input.select(); }
    toast("New category added. Name it something fun!");
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-add-cat]"), function (btn) {
    btn.addEventListener("click", addCategory);
  });

  /* ---------- income ---------- */
  var incomeInput = $("in-income");
  incomeInput.value = state.income || "";
  incomeInput.addEventListener("input", function () {
    state.income = cleanAmount(incomeInput.value);
    touch(); render();
  });
  $("budgetForm").addEventListener("submit", function (e) { e.preventDefault(); });

  /* ---------- goal (fully customizable) ---------- */
  var GOAL_DOTS = 28, goalDotEls = [];
  (function buildGoalDots() {
    var wrap = $("goalDots");
    for (var i = 0; i < GOAL_DOTS; i++) {
      var d = document.createElement("i");
      wrap.appendChild(d); goalDotEls.push(d);
    }
  })();

  function cleanGoalAmount(v) {
    return Math.min(MAX_GOAL, cleanAmount(v));
  }
  function syncGoalInputs() {
    $("goalNameInput").value = state.goal.name;
    $("goalTargetInput").value = state.goal.target || "";
    $("goalSavedInput").value = state.goal.saved || "";
  }
  function renderGoal() {
    var goal = state.goal;
    var p = pct(goal.saved, goal.target);
    var remaining = Math.max(goal.target - goal.saved, 0);
    $("goalCard").setAttribute("aria-label", goal.name + " goal");
    $("goalNameLabel").textContent = goal.name;
    $("goalNameLabel").title = goal.name;
    $("goalSaved").textContent = fmt(goal.saved);
    $("goalTarget").textContent = fmt(goal.target);
    $("goalPct").textContent = p >= 100
      ? pctText(p) + " there, goal reached!"
      : pctText(p) + " there";
    $("goalRemaining").textContent = remaining > 0
      ? fmt(remaining) + " to go. You got this!"
      : "Fully funded. Time to celebrate!";
    $("goalDots").setAttribute("aria-label",
      goal.name + " is " + pctText(p) + " funded");
    var on = Math.round((Math.min(p, 100) / 100) * GOAL_DOTS);
    goalDotEls.forEach(function (d, i) { d.classList.toggle("on", i < on); });
    var title, text;
    if (p >= 100) { title = "You did it!!"; text = goal.name + " is fully saved. I knew you could do it! Time to enjoy what you saved for!"; }
    else if (p >= 75) { title = "So close now!"; text = "You are in the home stretch and it looks so good on you. A few more little adds and this goal is real!"; }
    else if (p >= 40) { title = "You are almost halfway!"; text = "Every little bit counts. I am so proud of how consistent you have been with this. Keep going, we got this!"; }
    else if (p > 0) { title = "Off to a great start!"; text = "Starting is honestly the hardest part and you already did it. Small adds, big goal energy!"; }
    else { title = "Let us get this goal started!"; text = "Even a small amount gets the ball rolling. Future you is going to be so happy you started today!"; }
    $("cheerTitle").textContent = title;
    $("cheerText").textContent = text;
  }
  function addToGoal(add) {
    add = cleanGoalAmount(add);
    if (!(add > 0)) { toast("Type an amount first, then tap Add!"); return false; }
    var wasFunded = state.goal.saved >= state.goal.target;
    state.goal.saved = cleanGoalAmount(state.goal.saved + add);
    touch(); renderGoal(); syncGoalInputs();
    toast(!wasFunded && state.goal.saved >= state.goal.target
      ? state.goal.name + " complete!! Time to celebrate!"
      : "Added " + fmt(add) + ". " + state.goal.name + " is at " + fmt(state.goal.saved) + "!");
    return true;
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-add]"), function (btn) {
    btn.addEventListener("click", function () {
      addToGoal(parseFloat(btn.getAttribute("data-add")) || 0);
    });
  });
  $("goalAddForm").addEventListener("submit", function (e) {
    e.preventDefault();
    if (addToGoal($("goalAddInput").value)) $("goalAddInput").value = "";
    else $("goalAddInput").focus();
  });
  $("goalEditForm").addEventListener("submit", function (e) { e.preventDefault(); });
  $("goalNameInput").addEventListener("input", function () {
    state.goal.name = $("goalNameInput").value.slice(0, MAX_GOAL_NAME);
    touch(); renderGoal();
  });
  $("goalNameInput").addEventListener("blur", function () {
    state.goal.name = cleanName(state.goal.name, MAX_GOAL_NAME) || "My goal";
    touch(); renderGoal(); syncGoalInputs();
  });
  $("goalTargetInput").addEventListener("input", function () {
    var v = cleanGoalAmount($("goalTargetInput").value);
    if (v > 0) { state.goal.target = v; touch(); renderGoal(); }
  });
  $("goalTargetInput").addEventListener("blur", function () {
    /* Empty or zero target falls back to the last good value. */
    syncGoalInputs(); renderGoal();
  });
  $("goalSavedInput").addEventListener("input", function () {
    state.goal.saved = cleanGoalAmount($("goalSavedInput").value);
    touch(); renderGoal();
  });
  $("goalSavedInput").addEventListener("blur", function () { syncGoalInputs(); });

  /* ---------- tabs ---------- */
  var tabButtons = Array.prototype.slice.call(document.querySelectorAll("[data-tab]"));
  function showTab(name) {
    ["dashboard", "budget", "goals"].forEach(function (t) {
      $("panel-" + t).hidden = t !== name;
    });
    tabButtons.forEach(function (btn) {
      if (btn.getAttribute("data-tab") === name) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }
  tabButtons.forEach(function (btn) {
    btn.addEventListener("click", function () { showTab(btn.getAttribute("data-tab")); });
  });

  /* ---------- three-dot menu ---------- */
  var menuBtn = $("menuBtn"), menu = $("menu");
  function setMenu(open) {
    menu.hidden = !open;
    menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }
  menuBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    setMenu(menu.hidden);
  });
  document.addEventListener("click", function (e) {
    if (!menu.hidden && !menu.contains(e.target)) setMenu(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !menu.hidden) { setMenu(false); menuBtn.focus(); }
  });

  function csvCell(cell) {
    var s = String(cell);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; /* spreadsheet formula guard */
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  $("exportBtn").addEventListener("click", function () {
    setMenu(false);
    var t = totals();
    var rows = [["Budgie budget export"], ["Category", "Amount", "Percent of income"],
      ["Income", state.income, state.income > 0 ? "100%" : "n/a"]];
    state.categories.forEach(function (c) {
      rows.push([c.name, c.amount, state.income > 0 ? pctText(pct(c.amount, state.income)) : "n/a"]);
    });
    rows.push(["Total spent", t.spent, state.income > 0 ? pctText(pct(t.spent, state.income)) : "n/a"]);
    rows.push(["Left this month", t.left, state.income > 0 ? pctText(pct(t.left, state.income)) : "n/a"]);
    rows.push([state.goal.name + " saved", state.goal.saved,
      pctText(pct(state.goal.saved, state.goal.target)) + " of " + state.goal.target]);
    rows.push([state.goal.name + " target", state.goal.target, ""]);
    rows.push([state.goal.name + " remaining",
      Math.max(state.goal.target - state.goal.saved, 0), ""]);
    var csv = rows.map(function (r) { return r.map(csvCell).join(","); }).join("\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = "budgie-budget.csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast("Your budget CSV is downloading. Nice and tidy!");
  });

  function applyGlow() {
    document.body.classList.toggle("glow-dim", state.glowDim);
    $("glowBtn").setAttribute("aria-pressed", state.glowDim ? "true" : "false");
  }
  $("glowBtn").addEventListener("click", function () {
    state.glowDim = !state.glowDim;
    save(); applyGlow(); setMenu(false);
    toast(state.glowDim ? "Glow dimmed. Cozy mode." : "Glow is back in full sparkle!");
  });

  $("clearBtn").addEventListener("click", function () {
    setMenu(false);
    if (!window.confirm("Clear everything and start over with the sample numbers?")) return;
    state = defaults();
    try { localStorage.removeItem(OLD_KEY); } catch (e) {}
    save();
    incomeInput.value = state.income;
    applyGlow(); render(); renderEditor(); renderGoal(); syncGoalInputs();
    toast("All cleared. Fresh start, fresh glow!");
  });

  /* ---------- go ---------- */
  applyGlow();
  render();
  renderEditor();
  renderGoal();
  syncGoalInputs();
})();
