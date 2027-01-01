(function () {
  var form = document.querySelector("[data-signup-form]");
  if (form) {
    var note = document.querySelector("[data-signup-note]");
    var button = form.querySelector("button[type='submit']");

    var show = function (message) {
      if (!note) return;
      note.hidden = false;
      note.textContent = message;
    };

    var kitCheckUrl = function (value) {
      try {
        var url = new URL(value);
        if (url.protocol === "https:" && (url.hostname === "app.kit.com" || url.hostname === "app.convertkit.com")) {
          return url.href;
        }
      } catch (err) {
        return "";
      }
      return "";
    };

    form.addEventListener("submit", function (event) {
      if (!form.action || form.action.indexOf("https://app.kit.com/forms/") !== 0 || !window.fetch || !window.URLSearchParams) return;
      event.preventDefault();
      var emailInput = form.querySelector("[name='email_address']");
      var optIn = form.querySelector("[name='class_updates_opt_in']");
      var email = emailInput ? emailInput.value.trim() : "";
      if (!email || (optIn && !optIn.checked)) {
        show("Enter an email address and confirm that you want SeniorTechClasses class updates.");
        return;
      }
      if (button) button.disabled = true;
      show("Sending your signup…");
      var body = new URLSearchParams();
      body.set("email_address", email);
      fetch(form.action, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: body,
      })
        .then(function (response) {
          return response.json().then(function (payload) {
            return { ok: response.ok, payload: payload || {} };
          });
        })
        .then(function (result) {
          var payload = result.payload;
          if (payload.status === "success") {
            show("Thanks for signing up for class updates. Check your email if you are asked to confirm. You can unsubscribe from any email.");
            form.reset();
            return;
          }
          if (payload.status === "quarantined") {
            var checkUrl = kitCheckUrl(payload.url);
            if (note) {
              note.hidden = false;
              note.textContent = "One more check is needed before this signup can finish. ";
              if (checkUrl) {
                var link = document.createElement("a");
                link.href = checkUrl;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                link.textContent = "Continue to confirm";
                note.appendChild(link);
              }
            }
            return;
          }
          show("That signup was not accepted. Check the email address and try again.");
        })
        .catch(function () {
          show("The signup could not be sent. Try again in a moment.");
        })
        .then(function () {
          if (button) button.disabled = false;
        });
    });
  }

  var panel = document.querySelector("[data-filter-panel]");
  if (!panel) return;
  var empty = document.querySelector("[data-filter-empty]");
  var count = document.querySelector("[data-filter-count]");
  var results = document.querySelector("[data-filter-results]");
  var defaults = document.querySelector("[data-default-cards]");
  var indexUrl = panel.getAttribute("data-index-url");
  var classes = null;

  function value(id) {
    var el = document.getElementById(id);
    return el ? el.value.trim().toLowerCase() : "";
  }

  function costKey(item) {
    var cost = (item.cost || "").trim().toLowerCase();
    if (cost === "free") return "free";
    if (cost) return "paid";
    return "unstated";
  }

  function costLabel(item) {
    return item.cost ? item.cost : "Cost not stated on the source page";
  }


  /* Past one-time classes: hide a class whose start date is before the visitor's local today
     and that has no end date on or after today. Recurring classes stay unless their end date has passed. */
  function localToday() {
    var d = new Date();
    function pad2(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }
  function isPastClass(start, end, recurring) {
    var today = localToday();
    if (end && end >= today) return false;
    if (recurring === true || recurring === "true") return Boolean(end && end < today);
    return Boolean(start && start < today);
  }
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function longDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return iso || "";
    return MONTHS[+m[2] - 1] + " " + (+m[3]) + ", " + m[1];
  }

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function cardHtml(item) {
    var href = "/senior-tech-classes/classes/" + encodeURIComponent(item.slug) + "/";
    return (
      '<article class="card">' +
      '<div class="meta"><span class="pill">' + escapeHtml(item.metro) + "</span><span>" +
      escapeHtml(item.format) + "</span><span>" + escapeHtml(costLabel(item)) + "</span></div>" +
      "<h3><a href=\"" + href + "\">" + escapeHtml(item.title) + "</a></h3>" +
      '<p class="meta"><span>' + escapeHtml(item.provider) + "</span><span>" +
      (item.address && item.venue ? escapeHtml(item.venue) + "</span><span>" : "") +
      escapeHtml(item.city) + ", " + escapeHtml(item.state) + "</span><span>" +
      escapeHtml(item.schedule || item.start_date || "") + "</span></p>" +
      "<p>Last checked " + escapeHtml(longDate(item.last_checked)) + ".</p></article>"
    );
  }

  /* Noon Jan 1, 2027: find classes by the day and time shown in the listing. */
  var DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  function classDays(item) {
    var days = [];
    if (item.recurring) {
      var meeting = (item.meeting_schedule || "").toLowerCase();
      var prefix = meeting.indexOf(",") !== -1 ? meeting.split(",")[0] : "";
      if (prefix) {
        var parts = prefix.split("&").map(function (x) { return x.trim(); });
        if (parts.every(function (x) { return DAY_NAMES.indexOf(x) !== -1; })) return parts;
      }
      var sch = (item.schedule || "").toLowerCase();
      DAY_NAMES.forEach(function (d) {
        if (sch.indexOf(d + "s,") === 0 || sch.indexOf("every " + d) !== -1) days.push(d);
      });
      return days;
    }
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(item.start_date || "");
    return m ? [DAY_NAMES[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()]] : [];
  }
  function listedDayPeriod(item) {
    var texts = [item.meeting_schedule || "", item.schedule || ""];
    for (var i = 0; i < texts.length; i++) {
      var m = /(?:^|[^0-9:])(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(texts[i]);
      if (m) {
        var h = +m[1], minute = +(m[2] || 0);
        if (h < 1 || h > 12 || minute > 59) return "";
        h = h % 12 + (m[3].toLowerCase() === "pm" ? 12 : 0);
        return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
      }
    }
    return "";
  }

  function matches(item) {
    var q = value("filter-q");
    var metro = value("filter-metro");
    var topic = value("filter-topic");
    var cost = value("filter-cost");
    var format = value("filter-format");
    var when = value("filter-when");
    var hay = [item.title, item.provider, item.city, item.metro, item.venue, item.description].concat(item.meeting_schedule ? [item.address ? item.address.postalCode : "", item.meeting_schedule] : []).join(" ").toLowerCase();
    /* Noon Dec 31, 2026: match every search word, even when words occur in different fields. */
    if (q && hay.indexOf(q) === -1) {
      var topicLabels = {
        "computer-basics": "Computer basics", "smartphones": "Smartphones and tablets",
        "email": "Email", "excel": "Excel and spreadsheets", "ai": "AI and Copilot",
        "online-safety": "Online safety", "internet": "Internet and online tools", "tech-help": "Tech help"
      };
      var words = q.split(/[\s,;]+/).filter(Boolean);
      var searchHay = hay + " " + (item.topics || []).map(function (topic) { return topicLabels[topic] || topic; }).join(" ").toLowerCase();
      if (!words.length || !words.every(function (word) { return searchHay.indexOf(word) !== -1; })) return false;
    }
    if (metro && item.metro_slug !== metro) {
      var includeOnline = document.getElementById("filter-include-online");
      if (!(includeOnline && includeOnline.checked && metro !== "online" && item.format === "online")) return false;
    }
    if (topic && (item.topics || []).indexOf(topic) === -1) return false;
    if (cost && costKey(item) !== cost) return false;
    if (format && item.format !== format) return false;
    if (when && !startsWithin(item, parseInt(when, 10))) return false;
    var day = value("filter-day");
    var time = value("filter-time");
    if (day) {
      var availableDays = classDays(item);
      if (day === "weekend") {
        if (availableDays.indexOf("saturday") === -1 && availableDays.indexOf("sunday") === -1) return false;
      } else if (availableDays.indexOf(day) === -1) return false;
    }
    if (time && listedDayPeriod(item) !== time) return false;
    return true;
  }

  /* Noon Dec 29, 2026: "When" filter. A class matches when it is not past and starts on or before today + N days
     (multi-week and recurring classes that already started still match). */
  function addDaysIso(n) {
    var d = new Date();
    d.setDate(d.getDate() + n);
    function pad2(x) { return (x < 10 ? "0" : "") + x; }
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }
  function startsWithin(item, days) {
    if (!days || isNaN(days)) return true;
    if (isPastClass(item.start_date, item.end_date, item.recurring)) return false;
    return Boolean(item.start_date && item.start_date <= addDaysIso(days));
  }

  var PAGE_SIZE = 25;
  var shownLimit = PAGE_SIZE;
  var FILTER_FIELDS = [
    ["q", "filter-q"],
    ["metro", "filter-metro"],
    ["topic", "filter-topic"],
    ["cost", "filter-cost"],
    ["format", "filter-format"],
    ["when", "filter-when"],
    ["day", "filter-day"],
    ["time", "filter-time"]
  ];

  /* Noon Dec 30, 2026: optionally include online classes with a local metro. */
  var includeWrap = document.createElement("div");
  includeWrap.className = "include-online filter-include-online";
  includeWrap.hidden = true;
  includeWrap.innerHTML = '<label for="filter-include-online"><input type="checkbox" id="filter-include-online"> Also show online classes with this metro area</label>' +
    '<p class="form-note" id="filter-include-online-note">Other filters still apply. To see online classes, leave Format set to any format or choose Online.</p>';
  var filterGrid = panel.querySelector(".filter-grid");
  if (filterGrid) filterGrid.parentNode.insertBefore(includeWrap, filterGrid.nextSibling);
  var includeBox = document.getElementById("filter-include-online");
  function updateIncludeOnline() {
    var m = value("filter-metro");
    var available = Boolean(m && m !== "online");
    includeWrap.hidden = !available;
    if (!available) includeBox.checked = false;
  }
  var metroControl = document.getElementById("filter-metro");
  if (metroControl) metroControl.addEventListener("change", updateIncludeOnline);

  /* Noon Jan 1, 2027: additional schedule filters, created only when JavaScript is available. */
  (function () {
    var grid = panel.querySelector(".filter-grid");
    if (!grid) return;
    var submit = grid.querySelector("button[type='submit']");
    var before = submit ? (submit.parentNode.parentNode === grid ? submit.parentNode : submit) : null;
    function add(id, label, options, note) {
      var wrap = document.createElement("div");
      var lab = document.createElement("label");
      lab.htmlFor = id;
      lab.textContent = label;
      var sel = document.createElement("select");
      sel.id = id;
      options.forEach(function (o) {
        var option = document.createElement("option");
        option.value = o[0];
        option.textContent = o[1];
        sel.appendChild(option);
      });
      wrap.appendChild(lab);
      wrap.appendChild(sel);
      if (note) {
        var p = document.createElement("p");
        p.className = "form-note schedule-filter-note";
        p.id = id + "-note";
        p.textContent = note;
        sel.setAttribute("aria-describedby", p.id);
        wrap.appendChild(p);
      }
      grid.insertBefore(wrap, before);
    }
    add("filter-day", "Day of the week", [
      ["", "Any day"], ["weekend", "Weekend (Saturday or Sunday)"],
      ["monday", "Monday"], ["tuesday", "Tuesday"], ["wednesday", "Wednesday"],
      ["thursday", "Thursday"], ["friday", "Friday"], ["saturday", "Saturday"], ["sunday", "Sunday"]
    ], "Recurring classes match the meeting days in their listing.");
    add("filter-time", "Time of day", [
      ["", "Any time"], ["morning", "Morning (before 12 PM)"],
      ["afternoon", "Afternoon (12 PM to 5 PM)"], ["evening", "Evening (5 PM or later)"]
    ], "Uses the start time and time zone in each listing. Classes without a clear AM or PM start time are left out when this filter is used.");
  })();

  var resetBtn = null;
  var submitBtn = panel.querySelector("button[type='submit']");
  if (submitBtn && submitBtn.parentNode) {
    submitBtn.parentNode.classList.add("filter-actions");
    resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "secondary";
    resetBtn.setAttribute("data-filter-reset", "");
    resetBtn.textContent = "Clear filters";
    resetBtn.hidden = true;
    submitBtn.parentNode.appendChild(resetBtn);
  }

  var moreWrap = document.createElement("div");
  moreWrap.className = "filter-more-wrap";
  moreWrap.hidden = true;
  var moreBtn = document.createElement("button");
  moreBtn.type = "button";
  moreBtn.className = "secondary";
  moreBtn.setAttribute("data-filter-more", "");
  moreBtn.textContent = "Show more matching classes";
  moreWrap.appendChild(moreBtn);
  if (results && results.parentNode) {
    results.parentNode.insertBefore(moreWrap, results.nextSibling);
  }

  function readQueryIntoForm() {
    if (!window.URLSearchParams) return;
    var params = new URLSearchParams(window.location.search);
    for (var i = 0; i < FILTER_FIELDS.length; i++) {
      var el = document.getElementById(FILTER_FIELDS[i][1]);
      var val = params.get(FILTER_FIELDS[i][0]);
      if (el && val !== null) el.value = val;
    }
  }

  function syncUrl() {
    if (!window.history || !window.history.replaceState || !window.URLSearchParams) return;
    var params = new URLSearchParams();
    for (var i = 0; i < FILTER_FIELDS.length; i++) {
      var el = document.getElementById(FILTER_FIELDS[i][1]);
      var val = el ? el.value.trim() : "";
      if (val) params.set(FILTER_FIELDS[i][0], val);
    }
    if (includeBox.checked && value("filter-metro") && value("filter-metro") !== "online") params.set("include_online", "1");
    var qs = params.toString();
    var nextUrl = window.location.pathname + (qs ? "?" + qs : "") + window.location.hash;
    try { window.history.replaceState(null, "", nextUrl); } catch (e) {}
  }

  function active() {
    return value("filter-q") || value("filter-metro") || value("filter-topic") || value("filter-cost") || value("filter-format") || value("filter-when") || value("filter-day") || value("filter-time");
  }

  function apply(keepLimit) {
    if (!classes) return;
    if (!keepLimit) shownLimit = PAGE_SIZE;
    syncUrl();
    var isActive = Boolean(active());
    if (resetBtn) resetBtn.hidden = !isActive;
    if (!isActive) {
      if (results) {
        results.hidden = true;
        results.innerHTML = "";
      }
      if (defaults) defaults.hidden = false;
      if (count) count.textContent = "";
      if (empty) empty.hidden = true;
      moreWrap.hidden = true;
      return;
    }
    var matched = classes.filter(matches);
    var visible = matched.slice(0, shownLimit);
    if (defaults) defaults.hidden = true;
    if (results) {
      results.hidden = false;
      results.innerHTML = visible.map(cardHtml).join("");
    }
    if (count) {
      count.textContent = matched.length + " matching " + (matched.length === 1 ? "class" : "classes") +
        (matched.length > visible.length ? ". Showing " + visible.length + " of " + matched.length + "." : ".");
    }
    if (empty) empty.hidden = matched.length !== 0;
    if (matched.length > visible.length) {
      var remaining = matched.length - visible.length;
      moreBtn.textContent = "Show " + Math.min(PAGE_SIZE, remaining) + " more (" + remaining + " left)";
      moreWrap.hidden = false;
    } else {
      moreWrap.hidden = true;
    }
  }

  function start() {
    readQueryIntoForm();
    if (window.URLSearchParams) {
      includeBox.checked = new URLSearchParams(window.location.search).get("include_online") === "1";
    }
    updateIncludeOnline();
    panel.addEventListener("input", function () { apply(false); });
    panel.addEventListener("change", function () { apply(false); });
    panel.addEventListener("submit", function (event) {
      event.preventDefault();
      apply(false);
    });
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        for (var i = 0; i < FILTER_FIELDS.length; i++) {
          var el = document.getElementById(FILTER_FIELDS[i][1]);
          if (el) el.value = "";
        }
        includeBox.checked = false;
        updateIncludeOnline();
        apply(false);
      });
    }
    moreBtn.addEventListener("click", function () {
      shownLimit += PAGE_SIZE;
      apply(true);
    });
    if (active()) apply(false);
    panel.dispatchEvent(new Event("stc-filters-ready"));
  }

  if (!indexUrl || !results) {
    if (count) count.textContent = "Open All classes to browse every listing.";
    return;
  }

  fetch(indexUrl)
    .then(function (response) { return response.json(); })
    .then(function (payload) {
      classes = (payload.classes || []).filter(function (item) {
        return item.status !== "canceled" && !isPastClass(item.start_date, item.end_date, item.recurring);
      });
      start();
    })
    .catch(function () {
      if (count) count.textContent = "Search could not load the class list. Open All classes to browse every listing.";
    });
})();

/* ---- SeniorTechClasses noon improvements (Dec 24, 2026): reading mode, saved classes, calendar, print ---- */
(function () {
  var BASE = "/senior-tech-classes/";
  var DATA_URL = BASE + "data/classes.json";
  var SAVED_KEY = "stc-saved-classes";
  var READ_KEY = "stc-reading-mode";

  function store(key, value) {
    try {
      if (value === undefined) return window.localStorage.getItem(key);
      window.localStorage.setItem(key, value);
    } catch (e) { return null; }
  }

  /* Reading mode */
  var toggle = document.querySelector("[data-reading-toggle]");
  function setReading(on) {
    document.documentElement.classList.toggle("reading-mode", on);
    if (toggle) {
      toggle.setAttribute("aria-pressed", on ? "true" : "false");
      toggle.textContent = on ? "Standard view" : "Larger text & contrast";
    }
    store(READ_KEY, on ? "on" : "off");
  }
  if (toggle) {
    var on = document.documentElement.classList.contains("reading-mode");
    toggle.hidden = false;
    toggle.setAttribute("aria-pressed", on ? "true" : "false");
    toggle.textContent = on ? "Standard view" : "Larger text & contrast";
    toggle.addEventListener("click", function () {
      setReading(!document.documentElement.classList.contains("reading-mode"));
    });
  }

  /* Saved classes (stored only in this browser) */
  function readSaved() {
    var raw = store(SAVED_KEY);
    if (!raw) return [];
    try {
      var list = JSON.parse(raw);
      return Array.isArray(list) ? list.filter(function (s) { return typeof s === "string"; }) : [];
    } catch (e) { return []; }
  }
  function writeSaved(list) { store(SAVED_KEY, JSON.stringify(list)); }
  function updateNavCount() {
    var n = readSaved().length;
    var badges = document.querySelectorAll("[data-saved-count]");
    for (var i = 0; i < badges.length; i++) badges[i].textContent = n ? " (" + n + ")" : "";
  }
  updateNavCount();

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function costLabel(item) { return item.cost ? item.cost : "Cost not stated on the source page"; }

  /* Class page tools */
  var actions = document.querySelector("[data-class-actions]");
  if (actions) {
    var slug = actions.getAttribute("data-slug");
    var status = actions.querySelector("[data-action-status]");
    var saveBtn = actions.querySelector("[data-save-class]");
    function renderSave() {
      var saved = readSaved().indexOf(slug) !== -1;
      saveBtn.setAttribute("aria-pressed", saved ? "true" : "false");
      saveBtn.textContent = saved ? "Saved ✓ (click to remove)" : "Save this class";
    }
    if (saveBtn) {
      saveBtn.hidden = false;
      renderSave();
      saveBtn.addEventListener("click", function () {
        var list = readSaved();
        var i = list.indexOf(slug);
        if (i === -1) { list.push(slug); if (status) status.textContent = "Saved in this browser. Open Saved classes in the menu to see your list."; }
        else { list.splice(i, 1); if (status) status.textContent = "Removed from your saved classes."; }
        writeSaved(list);
        renderSave();
        updateNavCount();
      });
    }

    var icsBtn = actions.querySelector("[data-ics]");
    if (icsBtn) {
      icsBtn.hidden = false;
      icsBtn.addEventListener("click", function () {
        var ics = buildIcs(actions);
        if (!ics) { if (status) status.textContent = "A calendar file could not be made for this class."; return; }
        var blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = slug + ".ics";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        if (status) status.textContent = "Calendar file downloaded. Open it to add this class to your calendar. Check the official source for any changes.";
      });
    }

    var printBtn = actions.querySelector("[data-print-class]");
    if (printBtn) {
      printBtn.hidden = false;
      printBtn.addEventListener("click", function () { window.print(); });
    }

    var copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "secondary";
    copyBtn.setAttribute("data-copy-class", "");
    copyBtn.textContent = "Copy class details";
    var actionsRow = (printBtn && printBtn.parentNode) || actions;
    if (status && status.parentNode === actionsRow) actionsRow.insertBefore(copyBtn, status);
    else actionsRow.appendChild(copyBtn);
    copyBtn.addEventListener("click", function () {
      var lines = [
        actions.getAttribute("data-title") || document.title,
        "Provider: " + (actions.getAttribute("data-provider") || ""),
        "Schedule: " + (actions.getAttribute("data-schedule") || ""),
        "Location: " + (actions.getAttribute("data-location") || ""),
        "Official source: " + (actions.getAttribute("data-source") || ""),
        "Listing: " + (actions.getAttribute("data-url") || window.location.href)
      ];
      copyText(lines.join("\n"), function (ok) {
        if (status) status.textContent = ok
          ? "Class details copied. You can paste them into an email or text message."
          : "Could not copy automatically. You can copy the web address from your browser.";
      });
    });
  }

  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallbackCopy(text, done); });
      return;
    }
    fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      done(Boolean(ok));
    } catch (e) { done(false); }
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(dateStr, addDays) {
    var p = dateStr.split("-");
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + (addDays || 0)));
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate());
  }
  function icsEscape(text) {
    return String(text || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }
  function fold(line) {
    var out = [];
    var bytes = 0;
    var cur = "";
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      var size = unescape(encodeURIComponent(ch)).length;
      if (bytes + size > 73) { out.push(cur); cur = " "; bytes = 1; }
      cur += ch;
      bytes += size;
    }
    out.push(cur);
    return out.join("\r\n");
  }
  function buildIcs(el) {
    var start = el.getAttribute("data-start");
    if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return null;
    var end = el.getAttribute("data-end");
    var lastDay = end && /^\d{4}-\d{2}-\d{2}$/.test(end) && end >= start ? end : start;
    var now = new Date();
    var stamp = now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) + "T" +
      pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + "Z";
    var desc = [
      "Schedule as listed: " + (el.getAttribute("data-schedule") || ""),
      "Provider: " + (el.getAttribute("data-provider") || ""),
      "Official source: " + (el.getAttribute("data-source") || ""),
      "Listing: " + (el.getAttribute("data-url") || ""),
      "Added as an all-day entry on the listed start date" + (lastDay !== start ? " through the listed end date" : "") + ". Confirm the time and any changes on the official source page."
    ].join("\n");
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//SeniorTechClasses//Class listing//EN",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      "UID:" + el.getAttribute("data-slug") + "@senior-tech-classes",
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + ymd(start),
      "DTEND;VALUE=DATE:" + ymd(lastDay, 1),
      "SUMMARY:" + icsEscape(el.getAttribute("data-title")),
      "DESCRIPTION:" + icsEscape(desc),
      "LOCATION:" + icsEscape(el.getAttribute("data-location") || ""),
      "URL:" + icsEscape(el.getAttribute("data-url") || ""),
      "END:VEVENT",
      "END:VCALENDAR"
    ];
    return lines.map(fold).join("\r\n") + "\r\n";
  }

  /* Saved classes page */
  var savedRoot = document.querySelector("[data-saved-page]");
  if (savedRoot) {
    var listEl = savedRoot.querySelector("[data-saved-list]");
    var emptyEl = savedRoot.querySelector("[data-saved-empty]");
    var summaryEl = savedRoot.querySelector("[data-saved-summary]");
    var tools = savedRoot.querySelector("[data-saved-tools]");
    var allClasses = [];

    function savedClassPast(item) {
      var d = new Date();
      function p2(n) { return (n < 10 ? "0" : "") + n; }
      var today = d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
      if (item.end_date && item.end_date >= today) return false;
      if (item.recurring) return Boolean(item.end_date && item.end_date < today);
      return Boolean(item.start_date && item.start_date < today);
    }
    function cardHtml(item) {
      var href = BASE + "classes/" + encodeURIComponent(item.slug) + "/";
      return '<article class="card" data-saved-card="' + escapeHtml(item.slug) + '">' +
        '<div class="meta"><span class="pill">' + escapeHtml(item.metro) + "</span><span>" +
        escapeHtml(item.format) + "</span><span>" + escapeHtml(costLabel(item)) + "</span></div>" +
        '<h3><a href="' + href + '">' + escapeHtml(item.title) + "</a></h3>" +
        (item.status === "canceled" ? '<p><strong>Canceled class</strong></p>' :
        (savedClassPast(item) ? '<p><strong>Past class</strong></p>' : "")) +
        '<p class="meta"><span>' + escapeHtml(item.provider) + "</span><span>" +
        (item.address && item.venue ? escapeHtml(item.venue) + "</span><span>" : "") +
        escapeHtml(item.city) + ", " + escapeHtml(item.state) + "</span><span>" +
        escapeHtml(item.schedule || item.start_date || "") + "</span></p>" +
        '<p><button type="button" class="secondary" data-unsave="' + escapeHtml(item.slug) + '">Remove from saved</button></p>' +
        "</article>";
    }

    function render() {
      var saved = readSaved();
      var bySlug = {};
      allClasses.forEach(function (c) { bySlug[c.slug] = c; });
      var items = saved.map(function (s) { return bySlug[s]; }).filter(Boolean);
      items.sort(function (a, b) { return (a.start_date || "").localeCompare(b.start_date || ""); });
      listEl.innerHTML = items.map(cardHtml).join("");
      emptyEl.hidden = items.length !== 0;
      if (tools) tools.hidden = items.length === 0;
      var gone = saved.length - items.length;
      summaryEl.textContent = items.length ? items.length + " saved " + (items.length === 1 ? "class" : "classes") + ", sorted by start date." +
        (gone > 0 ? " " + gone + " saved " + (gone === 1 ? "listing is" : "listings are") + " no longer on the site." : "") : "";
      updateNavCount();
    }

    listEl.addEventListener("click", function (event) {
      var btn = event.target.closest ? event.target.closest("[data-unsave]") : null;
      if (!btn) return;
      var s = btn.getAttribute("data-unsave");
      writeSaved(readSaved().filter(function (x) { return x !== s; }));
      render();
    });

    var savedActionStatus = savedRoot.querySelector("[data-saved-action-status]");
    function getSavedItems() {
      var saved = readSaved();
      var bySlug = {};
      allClasses.forEach(function (c) { bySlug[c.slug] = c; });
      return saved.map(function (s) { return bySlug[s]; }).filter(Boolean)
        .sort(function (a, b) { return (a.start_date || "").localeCompare(b.start_date || ""); });
    }

    var copySavedBtn = savedRoot.querySelector("[data-copy-saved]");
    if (copySavedBtn) {
      copySavedBtn.addEventListener("click", function () {
        var items = getSavedItems();
        if (!items.length) return;
        var text = "Saved SeniorTechClasses (" + items.length + ")\n\n" + items.map(function (c, idx) {
          var loc = c.format === "online" ? "Online" : [c.venue, c.city, c.state + (c.address && c.address.postalCode ? " " + c.address.postalCode : "")].filter(Boolean).join(", ");
          return (idx + 1) + ". " + c.title + "\n" +
            "   Provider: " + c.provider + "\n" +
            "   Schedule: " + (c.schedule || c.start_date || "") + "\n" +
            (c.meeting_schedule ? "   Meeting days and times: " + c.meeting_schedule + "\n" : "") +
            "   Location: " + loc + "\n" +
            "   Official source: " + (c.registration_url || c.source_url || "") + "\n" +
            "   Listing: https://chumzygood.github.io" + BASE + "classes/" + encodeURIComponent(c.slug) + "/";
        }).join("\n\n");
        copyText(text, function (ok) {
          if (savedActionStatus) savedActionStatus.textContent = ok
            ? "Copied " + items.length + " saved " + (items.length === 1 ? "class" : "classes") + ". You can paste the list into an email or text message."
            : "Could not copy automatically. Use Print saved classes instead.";
        });
      });
    }

    var icsSavedBtn = savedRoot.querySelector("[data-ics-saved]");
    if (icsSavedBtn) {
      icsSavedBtn.addEventListener("click", function () {
        var items = getSavedItems().filter(function (c) { return c.status !== "canceled" && c.start_date && /^\d{4}-\d{2}-\d{2}$/.test(c.start_date); });
        if (!items.length) {
          if (savedActionStatus) savedActionStatus.textContent = "None of your saved classes have a calendar start date.";
          return;
        }
        var now = new Date();
        var stamp = now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) + "T" +
          pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + "Z";
        var lines = [
          "BEGIN:VCALENDAR",
          "VERSION:2.0",
          "PRODID:-//SeniorTechClasses//Saved classes//EN",
          "CALSCALE:GREGORIAN"
        ];
        items.forEach(function (c) {
          var lastDay = c.end_date && /^\d{4}-\d{2}-\d{2}$/.test(c.end_date) && c.end_date >= c.start_date ? c.end_date : c.start_date;
          var loc = c.format === "online" ? "Online" : [c.venue, c.city, c.state + (c.address && c.address.postalCode ? " " + c.address.postalCode : "")].filter(Boolean).join(", ");
          var listingUrl = "https://chumzygood.github.io" + BASE + "classes/" + encodeURIComponent(c.slug) + "/";
          var desc = [
            "Schedule as listed: " + (c.schedule || ""),
            "Provider: " + (c.provider || ""),
            "Official source: " + (c.registration_url || c.source_url || ""),
            "Listing: " + listingUrl,
            "Added as an all-day entry on the listed start date. Confirm the time and any changes on the official source page."
          ].join("\n");
          lines.push(
            "BEGIN:VEVENT",
            "UID:" + c.slug + "@senior-tech-classes",
            "DTSTAMP:" + stamp,
            "DTSTART;VALUE=DATE:" + ymd(c.start_date),
            "DTEND;VALUE=DATE:" + ymd(lastDay, 1),
            "SUMMARY:" + icsEscape(c.title),
            "DESCRIPTION:" + icsEscape(desc),
            "LOCATION:" + icsEscape(loc),
            "URL:" + icsEscape(listingUrl),
            "END:VEVENT"
          );
        });
        lines.push("END:VCALENDAR");
        var ics = lines.map(fold).join("\r\n") + "\r\n";
        var blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = "senior-tech-classes-saved.ics";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        if (savedActionStatus) savedActionStatus.textContent = "Downloaded calendar file with " + items.length + " saved " + (items.length === 1 ? "class" : "classes") + ". Confirm times on each official source page.";
      });
    }

    var printBtn = savedRoot.querySelector("[data-print-saved]");
    if (printBtn) printBtn.addEventListener("click", function () { window.print(); });
    var clearBtn = savedRoot.querySelector("[data-clear-saved]");
    if (clearBtn) clearBtn.addEventListener("click", function () {
      if (window.confirm("Remove all saved classes from this browser?")) { writeSaved([]); render(); }
    });

    fetch(DATA_URL)
      .then(function (r) { return r.json(); })
      .then(function (payload) { allClasses = payload.classes || []; render(); })
      .catch(function () { summaryEl.textContent = "The class list could not be loaded. Please try again later."; });
  }
  /* Noon Dec 30, 2026: save classes directly from listings and search results. */
  var listingContainers = document.querySelectorAll("[data-default-cards], [data-filter-results]");
  if (listingContainers.length) {
    var listingStatus = document.createElement("div");
    listingStatus.className = "listing-save-status";
    listingStatus.setAttribute("role", "status");
    listingStatus.setAttribute("aria-live", "polite");
    listingContainers[0].parentNode.insertBefore(listingStatus, listingContainers[0]);

    function refreshListingSaves() {
      var saved = readSaved();
      var buttons = document.querySelectorAll("[data-card-save]");
      for (var i = 0; i < buttons.length; i++) {
        var b = buttons[i];
        var on = saved.indexOf(b.getAttribute("data-card-save")) !== -1;
        b.textContent = on ? "Saved ✓ (click to remove)" : "Save class";
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.setAttribute("aria-label", (on ? "Remove from saved classes: " : "Save class: ") + b.getAttribute("data-card-title"));
      }
    }
    function addListingSaves() {
      for (var i = 0; i < listingContainers.length; i++) {
        var cards = listingContainers[i].querySelectorAll("article.card");
        for (var j = 0; j < cards.length; j++) {
          var card = cards[j];
          if (card.querySelector("[data-card-save]")) continue;
          var a = card.querySelector("h3 a, h2 a");
          if (!a) continue;
          var m = /^\/senior-tech-classes\/classes\/([^/?#]+)\/$/.exec(a.getAttribute("href") || "");
          if (!m) continue;
          var p = document.createElement("p");
          p.className = "card-save";
          var b = document.createElement("button");
          b.type = "button";
          var slug;
          try { slug = decodeURIComponent(m[1]); } catch (e) { continue; }
          b.setAttribute("data-card-save", slug);
          b.setAttribute("data-card-title", a.textContent);
          p.appendChild(b);
          card.appendChild(p);
        }
      }
      refreshListingSaves();
    }
    document.addEventListener("click", function (event) {
      var b = event.target.closest ? event.target.closest("[data-card-save]") : null;
      if (!b) return;
      var slug = b.getAttribute("data-card-save");
      var list = readSaved();
      var i = list.indexOf(slug);
      var removing = i !== -1;
      if (removing) list.splice(i, 1); else list.push(slug);
      writeSaved(list);
      listingStatus.textContent = "";
      if ((readSaved().indexOf(slug) !== -1) === removing) {
        listingStatus.textContent = "Your browser could not save this change. Check that browser storage is allowed.";
      } else if (removing) {
        listingStatus.textContent = "Removed " + b.getAttribute("data-card-title") + " from your saved classes.";
      } else {
        listingStatus.appendChild(document.createTextNode("Saved " + b.getAttribute("data-card-title") + " in this browser. "));
        var link = document.createElement("a");
        link.href = BASE + "saved/";
        link.textContent = "Open saved classes";
        listingStatus.appendChild(link);
      }
      refreshListingSaves();
      updateNavCount();
    });
    if (window.MutationObserver) {
      var observer = new MutationObserver(function (changes) {
        for (var i = 0; i < changes.length; i++) {
          for (var j = 0; j < changes[i].addedNodes.length; j++) {
            var node = changes[i].addedNodes[j];
            if (node.nodeType === 1 && node.matches && node.matches("article.card")) {
              addListingSaves();
              return;
            }
          }
        }
      });
      for (var li = 0; li < listingContainers.length; li++) observer.observe(listingContainers[li], { childList: true });
    }
    window.addEventListener("storage", function (event) {
      if (!event.key || event.key === SAVED_KEY) { refreshListingSaves(); updateNavCount(); }
    });
    window.addEventListener("pageshow", refreshListingSaves);
    addListingSaves();
  }

})();

/* ---- UI Expert fixes Dec 25, 2026: hide past one-time class cards on static lists and refresh current counts ---- */
(function () {
  var DATA_URL = "/senior-tech-classes/data/classes.json";
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  var d = new Date();
  var today = d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  function isPast(start, end, recurring) {
    if (end && end >= today) return false;
    if (recurring === true || recurring === "true") return Boolean(end && end < today);
    return Boolean(start && start < today);
  }
  var cards = document.querySelectorAll("[data-default-cards] [data-class-card][data-start], [data-filter-results] [data-class-card][data-start]");
  for (var i = 0; i < cards.length; i++) {
    var card = cards[i];
    if (isPast(card.getAttribute("data-start"), card.getAttribute("data-end"), card.getAttribute("data-recurring"))) {
      card.hidden = true;
    }
  }
  var counters = document.querySelectorAll("[data-current-count]");
  if (!counters.length || !window.fetch) return;
  fetch(DATA_URL)
    .then(function (r) { return r.json(); })
    .then(function (payload) {
      var current = (payload.classes || []).filter(function (c) {
        return c.status !== "canceled" && !isPast(c.start_date, c.end_date, c.recurring);
      });
      for (var j = 0; j < counters.length; j++) {
        var el = counters[j];
        var key = el.getAttribute("data-current-count");
        var n;
        if (key === "all") n = current.length;
        else if (key === "free") n = current.filter(function (c) { return (c.cost || "").trim().toLowerCase() === "free"; }).length;
        else if (key.indexOf("metro:") === 0) n = current.filter(function (c) { return c.metro_slug === key.slice(6); }).length;
        else if (key.indexOf("topic:") === 0) n = current.filter(function (c) { return (c.topics || []).indexOf(key.slice(6)) !== -1; }).length;
        else continue;
        var suffix = el.getAttribute("data-count-suffix");
        if (suffix !== null) el.textContent = n + suffix;
        else if (el.tagName === "SPAN") el.textContent = "(" + n + ")";
        else el.textContent = String(n);
      }
    })
    .catch(function () {});
})();

/* ---- Noon improvements Dec 28, 2026: recently viewed classes (stored only in this browser) ---- */
(function () {
  var BASE = "/senior-tech-classes/";
  var KEY = "stc-recent-classes";
  var MAX = 8;
  function readRecent() {
    try {
      var list = JSON.parse(window.localStorage.getItem(KEY) || "[]");
      return Array.isArray(list) ? list.filter(function (s) { return typeof s === "string"; }) : [];
    } catch (e) { return []; }
  }
  function writeRecent(list) {
    try { window.localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {}
  }
  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function localToday() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }
  function isPast(c) {
    var today = localToday();
    if (c.end_date && c.end_date >= today) return false;
    if (c.recurring === true) return Boolean(c.end_date && c.end_date < today);
    return Boolean(c.start_date && c.start_date < today);
  }

  /* Record a visit on class detail pages */
  var actions = document.querySelector("[data-class-actions][data-slug]");
  if (actions) {
    var slug = actions.getAttribute("data-slug");
    var list = readRecent().filter(function (s) { return s !== slug; });
    list.unshift(slug);
    writeRecent(list.slice(0, MAX));
  }

  /* Show the list on the homepage and the saved-classes page */
  var box = document.querySelector("[data-recent-classes]");
  if (!box || !window.fetch) return;
  var listEl = box.querySelector("[data-recent-list]");
  var clearBtn = box.querySelector("[data-recent-clear]");
  fetch(BASE + "data/classes.json")
    .then(function (r) { return r.json(); })
    .then(function (payload) {
      var bySlug = {};
      (payload.classes || []).forEach(function (c) { bySlug[c.slug] = c; });
      function render() {
        var items = readRecent().map(function (s) { return bySlug[s]; }).filter(Boolean);
        if (!items.length) { box.hidden = true; listEl.innerHTML = ""; return; }
        listEl.innerHTML = items.map(function (c) {
          var href = BASE + "classes/" + encodeURIComponent(c.slug) + "/";
          var place = c.metro_slug === "online" ? "Online" : c.city + ", " + c.state;
          return "<li><a href=\"" + href + "\">" + escapeHtml(c.title) + "</a>" +
            '<span class="meta"> — ' + escapeHtml(c.schedule || c.start_date || "") + " · " + escapeHtml(place) +
            (c.status === "canceled" ? " · <strong>Canceled class</strong>" : isPast(c) ? " · <strong>Past class</strong>" : "") + "</span></li>";
        }).join("");
        box.hidden = false;
      }
      if (clearBtn) clearBtn.addEventListener("click", function () {
        writeRecent([]);
        render();
      });
      render();
    })
    .catch(function () {});
})();

/* ---- Noon Dec 29, 2026: relative date badge on class pages ("Starts today", "Starts in 5 days", "This class has ended") ---- */
(function () {
  var box = document.querySelector("[data-class-actions][data-slug]");
  if (!box || document.querySelector("[data-when-badge]")) return;
  var start = box.getAttribute("data-start") || "";
  var end = box.getAttribute("data-end") || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return;
  function dayNum(iso) { var p = iso.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
  var now = new Date();
  var today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
  var s = dayNum(start);
  var e = /^\d{4}-\d{2}-\d{2}$/.test(end) ? dayNum(end) : null;
  var text = "";
  var cls = "when-badge";
  if (e !== null && e < today) { text = "This class has ended."; cls += " is-past"; }
  else if (e === null && s < today) { text = "This class date has passed."; cls += " is-past"; }
  else if (s === today) text = "Starts today.";
  else if (s === today + 1) text = "Starts tomorrow.";
  else if (s > today) text = "Starts in " + (s - today) + " days.";
  else text = "Under way now. Check the official page for the next session.";
  var canceledNote = document.querySelector("[data-past-note]");
  if (canceledNote && /Canceled class/.test(canceledNote.textContent)) {
    text = "This class was canceled.";
    cls = "when-badge is-past";
  }
  if (!/is-past/.test(cls)) text += " Confirm with the provider before you go.";
  var p = document.createElement("p");
  p.className = cls;
  p.setAttribute("data-when-badge", "");
  p.textContent = text;
  box.parentNode.insertBefore(p, box);
})();

/* ---- Noon Dec 30, 2026: optional remembered metro area, stored only in this browser ---- */
(function () {
  var KEY = "stc-preferred-metro";
  var BASE = "/senior-tech-classes/";
  var names = {
    "atlanta": "Atlanta", "austin": "Austin", "boston": "Boston", "chicago": "Chicago",
    "denver": "Denver", "houston": "Houston", "los-angeles": "Los Angeles", "miami": "Miami",
    "minneapolis": "Minneapolis", "new-york": "New York", "online": "Online",
    "san-francisco": "San Francisco", "seattle": "Seattle", "washington": "Washington"
  };
  function known(s) { return Boolean(s && Object.prototype.hasOwnProperty.call(names, s)); }
  function get() {
    try { var s = window.localStorage.getItem(KEY); return known(s) ? s : ""; }
    catch (e) { return ""; }
  }
  var panel = document.querySelector("[data-filter-panel][data-index-url]");
  var select = panel ? document.getElementById("filter-metro") : null;
  var match = /^\/senior-tech-classes\/metros\/([^/]+)\/(?:page\/\d+\/)?(?:index\.html)?$/.exec(window.location.pathname);
  var pageMetro = match && known(match[1]) ? match[1] : "";
  if (!select && !pageMetro) return;

  var box = document.createElement("div");
  box.className = "preferred-metro no-print";
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "My preferred area");
  if (panel) panel.parentNode.insertBefore(box, panel);
  else {
    var heading = document.querySelector("main h1");
    var lede = heading && heading.nextElementSibling;
    if (!heading) return;
    var anchor = lede && lede.classList.contains("lede") ? lede : heading;
    anchor.parentNode.insertBefore(box, anchor.nextSibling);
  }

  function button(text, action) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "outline-button";
    b.textContent = text;
    b.addEventListener("click", action);
    box.appendChild(b);
    return b;
  }
  function announce(text) {
    render();
    var p = document.createElement("p");
    p.className = "form-note";
    p.setAttribute("role", "status");
    p.textContent = text;
    box.appendChild(p);
  }
  function render() {
    box.textContent = "";
    var preferred = get();
    var current = select ? select.value : pageMetro;
    if (preferred) {
      var span = document.createElement("span");
      var strong = document.createElement("strong");
      strong.textContent = "My area: " + names[preferred];
      span.appendChild(strong);
      box.appendChild(span);
      if (current !== preferred || !pageMetro) {
        var a = document.createElement("a");
        a.href = preferred === "online" ? BASE + "metros/online/" : BASE + "metros/" + preferred + "/";
        a.textContent = preferred === "online" ? "Browse online classes" : "Browse " + names[preferred] + " classes";
        box.appendChild(a);
      }
      button("Forget my area", function () {
        try {
          window.localStorage.removeItem(KEY);
          announce("Your preferred area is no longer remembered.");
          box.querySelector("button") && box.querySelector("button").focus();
        } catch (e) { announce("Your browser could not remove this setting."); }
      });
    }
    if (known(current) && current !== preferred) {
      button("Remember " + names[current] + " as my area", function () {
        try {
          window.localStorage.setItem(KEY, current);
          announce("Remembered in this browser only.");
          var link = box.querySelector("a, button");
          if (link) link.focus();
        } catch (e) { announce("Your browser could not remember this area. Check that browser storage is allowed."); }
      });
    }
    box.hidden = !box.childNodes.length;
  }
  if (select) {
    select.addEventListener("change", render);
    panel.addEventListener("stc-filters-ready", render);
    panel.addEventListener("click", function (event) {
      if (event.target.closest && event.target.closest("[data-filter-reset]")) setTimeout(render, 0);
    });
  }
  window.addEventListener("pageshow", render);
  window.addEventListener("storage", function (event) { if (!event.key || event.key === KEY) render(); });
  render();
})();

(function () {
  var d = new Date();
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  var today = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  var items = document.querySelectorAll("[data-provider-class]");
  for (var i = 0; i < items.length; i++) {
    var el = items[i], start = el.getAttribute("data-start"), end = el.getAttribute("data-end");
    var past = end ? end < today && (!start || start < today) : (el.getAttribute("data-recurring") !== "true" && Boolean(start && start < today));
    if (past) {
      var label = document.createElement("strong");
      label.textContent = " (Past class)";
      el.appendChild(label);
    }
  }
})();

/* ---- Noon Dec 31, 2026: optional remembered search, visitor time zone, and expired session links ---- */
(function () {
  var KEY = "stc-remembered-search";
  var FIELDS = [
    ["q", "filter-q", "Search"], ["metro", "filter-metro", "Metro area"],
    ["topic", "filter-topic", "Topic"], ["cost", "filter-cost", "Cost"],
    ["format", "filter-format", "Format"], ["when", "filter-when", "When"],
    ["day", "filter-day", "Day of the week"], ["time", "filter-time", "Time of day"]
  ];
  var panel = document.querySelector("[data-filter-panel][data-index-url]");
  var savedRoot = document.querySelector("[data-saved-page]");

  function clean(query) {
    if (typeof query !== "string" || !window.URLSearchParams) return "";
    var input = new URLSearchParams(query), output = new URLSearchParams();
    FIELDS.forEach(function (f) {
      var v = (input.get(f[0]) || "").trim();
      if (v) output.set(f[0], v.slice(0, 300));
    });
    if (!output.toString()) return "";
    if (output.get("metro") && output.get("metro") !== "online" && input.get("include_online") === "1") output.set("include_online", "1");
    return output.toString();
  }
  function read() {
    try {
      var v = JSON.parse(window.localStorage.getItem(KEY) || "null");
      if (!v || typeof v.query !== "string" || typeof v.label !== "string") return null;
      var query = clean(v.query);
      return query ? {query: query, label: v.label.slice(0, 1500)} : null;
    } catch (e) { return null; }
  }
  function current() {
    if (!panel || !window.URLSearchParams) return null;
    var params = new URLSearchParams(), labels = [];
    FIELDS.forEach(function (f) {
      var el = document.getElementById(f[1]);
      var v = el ? el.value.trim() : "";
      if (!v) return;
      params.set(f[0], v);
      var label = v;
      if (el.tagName === "SELECT" && el.selectedIndex >= 0) label = el.options[el.selectedIndex].textContent.trim();
      labels.push(f[2] + ": " + label);
    });
    var inc = document.getElementById("filter-include-online");
    if (inc && inc.checked && params.get("metro") && params.get("metro") !== "online") {
      params.set("include_online", "1");
      labels.push("Including online classes");
    }
    var query = clean(params.toString());
    return query ? {query: query, label: labels.join(" · ")} : null;
  }

  var box = null, status = null;
  if ((panel || savedRoot) && window.URLSearchParams) {
    box = document.createElement("div");
    box.className = "remembered-search no-print";
    box.setAttribute("data-remembered-search", "");
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "Remembered search");
    box.hidden = true;
    if (panel) panel.parentNode.insertBefore(box, panel.nextSibling);
    else {
      var anchor = savedRoot.querySelector("[data-saved-tools]");
      if (anchor) anchor.parentNode.insertBefore(box, anchor);
      else savedRoot.appendChild(box);
    }
    status = document.createElement("p");
    status.className = "form-note";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("data-remembered-search-status", "");
    box.parentNode.insertBefore(status, box.nextSibling);
  }

  function button(text, action, name) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "secondary";
    b.textContent = text;
    b.setAttribute("data-remembered-action", name);
    b.addEventListener("click", action);
    return b;
  }
  function focusControls() {
    var next = box.querySelector("a, button");
    if (next) next.focus();
    else {
      var search = document.getElementById("filter-q");
      if (search) search.focus();
      else {
        var heading = document.querySelector("main h1");
        if (heading) { heading.setAttribute("tabindex", "-1"); heading.focus(); }
      }
    }
  }
  function render() {
    if (!box) return;
    var saved = read(), now = current();
    box.textContent = "";
    if (saved) {
      var p = document.createElement("p");
      var strong = document.createElement("strong");
      strong.textContent = "My remembered search: ";
      p.appendChild(strong);
      p.appendChild(document.createTextNode(saved.label));
      box.appendChild(p);
      var actions = document.createElement("div");
      actions.className = "remembered-search-actions";
      if (!now || now.query !== saved.query) {
        var a = document.createElement("a");
        a.href = "/senior-tech-classes/classes/?" + saved.query;
        a.textContent = "Open my remembered search";
        actions.appendChild(a);
      }
      if (now && now.query !== saved.query) {
        actions.appendChild(button("Replace with this search", save, "save"));
      }
      actions.appendChild(button("Forget my remembered search", function () {
        try {
          window.localStorage.removeItem(KEY);
          render();
          status.textContent = "Your remembered search was removed.";
          focusControls();
        } catch (e) { status.textContent = "Your browser could not remove this search."; box.hidden = false; }
      }, "forget"));
      box.appendChild(actions);
    } else if (now) {
      box.appendChild(button("Remember this search", save, "save"));
    }
    if (saved || now) {
      var note = document.createElement("p");
      note.className = "form-note";
      note.textContent = "Your remembered search stays only in this browser on this device.";
      box.appendChild(note);
    }
    box.hidden = !saved && !now;
    status.hidden = !status.textContent;
  }
  function save() {
    var now = current();
    if (!now) return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(now));
      status.textContent = "Search remembered. You can open it again from Home, Classes, or Saved classes.";
      render();
      focusControls();
    } catch (e) {
      status.textContent = "Your browser could not remember this search. Check that browser storage is allowed.";
      status.hidden = false;
    }
  }
  if (box) {
    if (panel) {
      ["input", "change", "submit", "click"].forEach(function (name) {
        panel.addEventListener(name, function (event) {
          setTimeout(function () {
            if (event.isTrusted && (name === "input" || name === "change")) status.textContent = "";
            render();
          }, 0);
        });
      });
      panel.addEventListener("stc-filters-ready", render);
    }
    window.addEventListener("pageshow", render);
    window.addEventListener("storage", function (event) { if (!event.key || event.key === KEY) render(); });
    render();
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  var todayDate = new Date();
  var today = todayDate.getFullYear() + "-" + pad(todayDate.getMonth() + 1) + "-" + pad(todayDate.getDate());

  var local = document.querySelector("[data-local-time]");
  if (local && window.Intl && Intl.DateTimeFormat && local.getAttribute("data-start") >= today) {
    try {
      var date = new Date(local.getAttribute("data-local-time"));
      if (!isNaN(date.getTime())) {
        var formatted = new Intl.DateTimeFormat("en-US", {
          weekday: "long", month: "long", day: "numeric", year: "numeric",
          hour: "numeric", minute: "2-digit", timeZoneName: "short"
        }).format(date);
        var strong = document.createElement("strong");
        strong.textContent = "Start time in your device's time zone: ";
        local.appendChild(strong);
        var time = document.createElement("time");
        time.setAttribute("datetime", local.getAttribute("data-local-time"));
        time.textContent = formatted;
        local.appendChild(time);
        local.hidden = false;
      }
    } catch (e) { local.hidden = true; }
  }

  document.querySelectorAll("[data-other-sessions]").forEach(function (section) {
    var remaining = 0;
    section.querySelectorAll("[data-session-start]").forEach(function (li) {
      var start = li.getAttribute("data-session-start"), end = li.getAttribute("data-session-end");
      var ended = false;
      if (end && end >= today) ended = false;
      else if (li.getAttribute("data-session-recurring") === "true") ended = Boolean(end && end < today);
      else ended = Boolean(start && start < today);
      li.hidden = ended;
      if (!ended) remaining++;
    });
    section.hidden = remaining === 0;
  });
})();

/* ---- Noon Jan 1, 2027: homepage reminder of upcoming saved classes; expired cross-links ---- */
(function () {
  var BASE = "/senior-tech-classes/";
  function todayLocal() {
    var d = new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function isPast(start, end, recurring) {
    var today = todayLocal();
    if (end && end >= today) return false;
    if (recurring === true || recurring === "true") return Boolean(end && end < today);
    return Boolean(start && start < today);
  }
  document.querySelectorAll("[data-cross-start]").forEach(function (el) {
    if (isPast(el.getAttribute("data-cross-start"), el.getAttribute("data-cross-end"), el.getAttribute("data-cross-recurring"))) el.hidden = true;
  });

  var box = document.querySelector("[data-home-saved]");
  if (!box || !window.fetch) return;
  var body = box.querySelector("[data-home-saved-body]");
  var dataPromise = null;
  var sequence = 0;
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function saved() {
    try {
      var list = JSON.parse(window.localStorage.getItem("stc-saved-classes") || "[]");
      return Array.isArray(list) ? list.filter(function (x) { return typeof x === "string"; }) : [];
    } catch (e) { return []; }
  }
  function load() {
    if (!dataPromise) {
      dataPromise = fetch(BASE + "data/classes.json").then(function (r) {
        if (!r.ok) throw new Error("Class data unavailable");
        return r.json();
      }).catch(function (e) { dataPromise = null; throw e; });
    }
    return dataPromise;
  }
  function render() {
    var ticket = ++sequence;
    var list = saved();
    if (!list.length) { box.hidden = true; body.textContent = ""; return; }
    load().then(function (payload) {
      if (ticket !== sequence) return;
      var bySlug = {};
      (payload.classes || []).forEach(function (c) { bySlug[c.slug] = c; });
      var seen = {};
      var items = list.map(function (s) { return bySlug[s]; }).filter(function (c) {
        if (!c || seen[c.slug]) return false;
        seen[c.slug] = true;
        return true;
      });
      var upcoming = items.filter(function (c) {
        return c.status !== "canceled" && !isPast(c.start_date, c.end_date, c.recurring);
      }).sort(function (a, b) {
        var today = todayLocal();
        // Courses already under way come before courses that have not started.
        var ad = a.start_date < today ? today : a.start_date;
        var bd = b.start_date < today ? today : b.start_date;
        return ad.localeCompare(bd);
      });
      body.textContent = "";
      if (upcoming.length) {
        var ul = document.createElement("ul");
        ul.className = "recent-list";
        upcoming.slice(0, 3).forEach(function (c) {
          var li = document.createElement("li");
          var a = document.createElement("a");
          a.href = BASE + "classes/" + encodeURIComponent(c.slug) + "/";
          a.textContent = c.title;
          li.appendChild(a);
          var detail = document.createElement("span");
          detail.className = "meta home-saved-detail";
          var text = (c.schedule || c.start_date || "") + " · " + (c.format === "online" ? "Online" : [c.city, c.state].filter(Boolean).join(", "));
          if (!c.recurring && !c.end_date && c.start_date === todayLocal()) text = "Today: " + text;
          detail.textContent = " — " + text;
          li.appendChild(detail);
          ul.appendChild(li);
        });
        body.appendChild(ul);
        if (upcoming.length > 3) {
          var more = document.createElement("p");
          more.className = "form-note";
          more.textContent = "Showing 3 of " + upcoming.length + " upcoming saved classes.";
          body.appendChild(more);
        }
      } else {
        var none = document.createElement("p");
        none.textContent = "You have no upcoming saved classes. ";
        var browse = document.createElement("a");
        browse.href = BASE + "classes/";
        browse.textContent = "Browse current classes";
        none.appendChild(browse);
        none.appendChild(document.createTextNode("."));
        body.appendChild(none);
      }
      var unavailable = items.length - upcoming.length;
      if (unavailable) {
        var note = document.createElement("p");
        note.className = "form-note";
        note.textContent = unavailable + " saved " + (unavailable === 1 ? "class is past or canceled." : "classes are past or canceled.");
        body.appendChild(note);
      }
      box.hidden = false;
    }).catch(function () {
      if (ticket === sequence) box.hidden = true;
    });
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("[data-card-save]")) setTimeout(render, 0);
  });
  window.addEventListener("storage", function (e) {
    if (!e.key || e.key === "stc-saved-classes") render();
  });
  window.addEventListener("pageshow", render);
  render();
})();
