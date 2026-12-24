(function () {
  var form = document.querySelector("[data-signup-form]");
  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var note = document.querySelector("[data-signup-note]");
      if (note) {
        note.hidden = false;
        note.textContent = "Signups are not open yet. This form does not store or send your email.";
      }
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
      escapeHtml(item.city) + ", " + escapeHtml(item.state) + "</span><span>" +
      escapeHtml(item.schedule || item.start_date || "") + "</span></p>" +
      "<p>Last checked " + escapeHtml(item.last_checked) + ".</p></article>"
    );
  }

  function matches(item) {
    var q = value("filter-q");
    var metro = value("filter-metro");
    var topic = value("filter-topic");
    var cost = value("filter-cost");
    var format = value("filter-format");
    var hay = [item.title, item.provider, item.city, item.metro, item.venue, item.description].join(" ").toLowerCase();
    if (q && hay.indexOf(q) === -1) return false;
    if (metro && item.metro_slug !== metro) return false;
    if (topic && (item.topics || []).indexOf(topic) === -1) return false;
    if (cost && costKey(item) !== cost) return false;
    if (format && item.format !== format) return false;
    return true;
  }

  function active() {
    return value("filter-q") || value("filter-metro") || value("filter-topic") || value("filter-cost") || value("filter-format");
  }

  function apply() {
    if (!classes) return;
    if (!active()) {
      if (results) {
        results.hidden = true;
        results.innerHTML = "";
      }
      if (defaults) defaults.hidden = false;
      if (count) count.textContent = "";
      if (empty) empty.hidden = true;
      return;
    }
    var matched = classes.filter(matches);
    if (defaults) defaults.hidden = true;
    if (results) {
      results.hidden = false;
      results.innerHTML = matched.slice(0, 25).map(cardHtml).join("");
    }
    if (count) {
      count.textContent = matched.length + " matching classes" + (matched.length > 25 ? ". Showing the first 25." : "");
    }
    if (empty) empty.hidden = matched.length !== 0;
  }

  function start() {
    panel.addEventListener("input", apply);
    panel.addEventListener("change", apply);
    panel.addEventListener("submit", function (event) {
      event.preventDefault();
      apply();
    });
  }

  if (!indexUrl || !results) {
    if (count) count.textContent = "Open All classes to browse every listing.";
    return;
  }

  fetch(indexUrl)
    .then(function (response) { return response.json(); })
    .then(function (payload) {
      classes = payload.classes || [];
      start();
    })
    .catch(function () {
      if (count) count.textContent = "Search could not load the class list. Open All classes to browse every listing.";
    });
})();
