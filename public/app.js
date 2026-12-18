// Secret Santa front end. One page, three views chosen by path:
//   /            add names, set the details, draw
//   /o/:token    organizer page (links and who has opened, never the pairings)
//   /p/:token    participant page (unwrap your name, write your wishlist)
const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, "");
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) n.append(kid);
  return n;
};
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ------------------------------------------------------------------ small helpers
async function api(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
    });
  } catch {
    throw Object.assign(new Error("You seem to be offline. Check your connection and try again."), { status: 0 });
  }
  let data = {};
  try { data = await res.json(); } catch { /* non-JSON error page */ }
  if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong. Please try again."), { status: res.status, errors: data.errors || {} });
  return data;
}

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 3200);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = el("textarea", { class: "sr", readonly: true });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  return `${d.toLocaleDateString("en-GB", { weekday: "short" })} ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })} ${d.getFullYear()}`;
}

function daysLeft(iso) {
  if (!iso) return "";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(`${iso}T00:00:00`);
  const diff = Math.round((day - today) / 86400000);
  if (Number.isNaN(diff) || diff < 0) return "";
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return `${diff} days left`;
}

// ------------------------------------------------------------------ this device (localStorage only)
const LS_DRAWS = "secret-santa.draws";
const lsSent = (token) => `secret-santa.sent.${token}`;
function read(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: it just won't persist */ }
}
function savedDraws() {
  const list = read(LS_DRAWS, []);
  return Array.isArray(list) ? list.filter((d) => d && d.token && d.title) : [];
}
function saveDraw(token, title) {
  const list = savedDraws().filter((d) => d.token !== token);
  list.unshift({ token, title, at: Date.now() });
  write(LS_DRAWS, list.slice(0, 20));
}
function forgetDraw(token) {
  write(LS_DRAWS, savedDraws().filter((d) => d.token !== token));
  try { localStorage.removeItem(lsSent(token)); } catch { /* nothing to remove */ }
}
function sentPeople(token) {
  const list = read(lsSent(token), []);
  return new Set(Array.isArray(list) ? list : []);
}
function markSent(token, id) {
  const set = sentPeople(token);
  set.add(id);
  write(lsSent(token), [...set]);
}

// ------------------------------------------------------------------ views
function showView(name) {
  for (const v of document.querySelectorAll(".view")) v.hidden = v.id !== `view-${name}`;
}
function setFootLink(text, href) {
  const a = $("#foot-link");
  a.hidden = !text;
  a.textContent = text || "";
  if (href) a.href = href;
}
function showError(title, body) {
  $("#err-title").textContent = title;
  $("#err-body").textContent = body || "";
  showView("error");
  document.title = `${title} · Secret Santa`;
  setFootLink(null);
}
function setError(node, message) {
  if (!node) return;
  node.textContent = message || "";
  node.hidden = !message;
}

// In-page confirmation. Consequence in words, the verb repeated on the button, focus back afterwards.
function ask({ title, body, okLabel, cancelLabel = "Cancel", danger = true }) {
  return new Promise((resolve) => {
    const dlg = $("#dialog");
    const opener = document.activeElement;
    $("#dialog-title").textContent = title;
    $("#dialog-body").textContent = body;
    const ok = $("#dialog-ok");
    ok.textContent = okLabel;
    ok.className = `btn ${danger ? "btn-danger" : "btn-primary"}`;
    $("#dialog-cancel").textContent = cancelLabel;
    const done = () => {
      dlg.removeEventListener("close", done);
      resolve(dlg.returnValue === "ok");
      if (opener && typeof opener.focus === "function") opener.focus();
    };
    dlg.addEventListener("close", done);
    dlg.returnValue = "";
    dlg.showModal();
    $("#dialog-cancel").focus();
  });
}

// ------------------------------------------------------------------ home
function initHome() {
  showView("home");
  document.title = "Secret Santa: draw names, keep the secret";
  setFootLink(null);

  const people = [];
  const apart = [];
  let pick = [];
  const input = $("#f-person");
  const list = $("#people-list");
  const count = $("#people-count");
  const peopleErr = $("#people-err");
  const apartErr = $("#apart-err");
  const apartHint = $("#apart-hint");
  const titleField = $("#f-title");

  const renderRecall = () => {
    const draws = savedDraws();
    $("#recall").hidden = draws.length === 0;
    $("#recall-list").replaceChildren(
      ...draws.map((d) =>
        el("li", {},
          el("strong", { text: d.title }),
          el("a", { href: `/o/${d.token}` }, "Open"),
          el("button", {
            class: "link-btn", type: "button",
            onclick: () => { forgetDraw(d.token); renderRecall(); toast("Removed from this device."); },
          }, "Remove from this device"),
        ),
      ),
    );
  };

  const apartExists = (a, b) => apart.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

  const renderApart = () => {
    $("#apart-block").hidden = people.length < 2;
    $("#apart-pick").replaceChildren(
      ...people.map((name) =>
        el("button", {
          class: "tag tag-btn", type: "button", "aria-pressed": pick.includes(name) ? "true" : "false",
          "aria-label": name, onclick: () => tapApart(name),
        }, name),
      ),
    );
    $("#apart-list").replaceChildren(
      ...apart.map(([a, b]) =>
        el("li", { class: "pair-line" },
          el("span", { text: `${a} and ${b} won't draw each other` }),
          el("button", {
            class: "remove", type: "button", "aria-label": "Remove this pair",
            onclick: () => { apart.splice(apart.findIndex(([x, y]) => x === a && y === b), 1); renderApart(); },
          }, el("svg", { class: "ico", "aria-hidden": "true" }, el("use", { href: "#i-x" }))),
        ),
      ),
    );
    if (pick.length === 1) apartHint.textContent = `${pick[0]} selected. Now tap the second person.`;
    else if (!pick.length) apartHint.textContent = "";
  };

  const tapApart = (name) => {
    setError(apartErr, "");
    if (pick.includes(name)) {
      pick = pick.filter((n) => n !== name);
      renderApart();
      return;
    }
    pick.push(name);
    if (pick.length === 2) {
      const [a, b] = pick;
      if (apartExists(a, b)) setError(apartErr, "Those two are already kept apart.");
      else apart.push([a, b]);
      pick = [];
    }
    renderApart();
  };

  // Decorative kraft tags so an empty list still shows the product's one object.
  const emptyTag = (label) =>
    el("li", { class: "tag-row", "aria-hidden": "true" },
      el("span", { class: "tag tag-empty" }, label ? el("span", { class: "tag-name", text: label }) : null),
    );

  const renderPeople = () => {
    count.textContent = people.length === 0 ? "Nobody yet. You need at least 3 people." : people.length === 1 ? "1 person" : `${people.length} people`;
    list.replaceChildren(
      ...(people.length === 0 ? [emptyTag("Start with yourself"), emptyTag(), emptyTag()] : people.map((name) =>
        el("li", { class: "tag-row" },
          el("span", { class: "tag" }, el("span", { class: "tag-name", text: name })),
          el("button", {
            class: "remove", type: "button", "aria-label": `Remove ${name}`,
            onclick: () => removePerson(name),
          }, el("svg", { class: "ico", "aria-hidden": "true" }, el("use", { href: "#i-x" }))),
        ),
      )),
    );
    renderApart();
  };

  const removePerson = (name) => {
    people.splice(people.indexOf(name), 1);
    for (let i = apart.length - 1; i >= 0; i--) if (apart[i].includes(name)) apart.splice(i, 1);
    pick = pick.filter((n) => n !== name);
    renderPeople();
  };

  const addNames = (raw) => {
    const names = raw.split(/[\n,;]+/).map((s) => s.replace(/\s+/g, " ").trim().slice(0, 40)).filter(Boolean);
    const skipped = [];
    let over = false;
    let added = 0;
    for (const n of names) {
      if (people.some((p) => p.toLocaleLowerCase() === n.toLocaleLowerCase())) skipped.push(n);
      else if (people.length < 200) { people.push(n); added += 1; }
      else over = true;
    }
    if (skipped.length) {
      setError(peopleErr, `${skipped.join(", ")} ${skipped.length === 1 ? "is" : "are"} already on the list. Add a surname or initial if it's someone else.`);
    } else if (over) {
      setError(peopleErr, "That's more than 200 people. Split into smaller draws.");
    } else {
      setError(peopleErr, "");
    }
    renderPeople();
    return added;
  };

  const addFromInput = () => {
    if (!input.value.trim()) { input.focus(); return; }
    addNames(input.value);
    input.value = "";
    input.focus();
  };
  $("#add-person").addEventListener("click", addFromInput);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); addFromInput(); }
  });
  input.addEventListener("paste", (e) => {
    const text = e.clipboardData && e.clipboardData.getData("text");
    if (text && /[\n,;]/.test(text)) {
      e.preventDefault();
      const n = addNames(text);
      if (n > 0) toast(n === 1 ? "Added 1 name" : `Added ${n} names`);
    }
  });
  titleField.addEventListener("input", () => { if (titleField.value.trim()) setError($("#f-title-err"), ""); });

  // paste a list, as its own visible option
  const pastePanel = $("#paste-panel");
  const pasteOpen = $("#paste-open");
  const setPaste = (open) => {
    pastePanel.hidden = !open;
    pasteOpen.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) $("#paste-names").focus();
  };
  pasteOpen.addEventListener("click", () => setPaste(pastePanel.hidden));
  $("#paste-cancel").addEventListener("click", () => { $("#paste-names").value = ""; setPaste(false); });
  $("#paste-add").addEventListener("click", () => {
    const raw = $("#paste-names").value;
    if (!raw.trim()) { $("#paste-names").focus(); return; }
    const n = addNames(raw);
    if (n > 0) toast(n === 1 ? "Added 1 name" : `Added ${n} names`);
    $("#paste-names").value = "";
    setPaste(false);
  });

  $("#create-submit").addEventListener("click", async () => {
    if (input.value.trim()) { addNames(input.value); input.value = ""; }
    const formErr = $("#create-error");
    formErr.hidden = true;
    setError($("#f-title-err"), titleField.value.trim() ? "" : "Give your draw a name, like \"Family Christmas 2026\".");
    setError(peopleErr, people.length < 3 ? "Add at least 3 people." : "");
    if (!titleField.value.trim() || people.length < 3) {
      (titleField.value.trim() ? input : titleField).focus();
      return;
    }
    const btn = $("#create-submit");
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Drawing names…";
    try {
      const res = await api("/draws", {
        method: "POST",
        body: {
          title: titleField.value,
          budget: $("#f-budget").value,
          date: $("#f-date").value,
          note: $("#f-note").value,
          people,
          keepApart: apart.map(([a, b]) => [people.indexOf(a), people.indexOf(b)]),
        },
      });
      history.pushState({}, "", `/o/${res.organizer}?new=1`);
      route();
      window.scrollTo(0, 0);
    } catch (err) {
      const errs = err.errors || {};
      setError($("#f-title-err"), errs.title);
      setError(peopleErr, errs.people);
      setError(apartErr, errs.keepApart);
      formErr.textContent = err.message;
      formErr.hidden = false;
      formErr.scrollIntoView({ block: "center", behavior: reduceMotion() ? "auto" : "smooth" });
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  });

  renderRecall();
  renderPeople();
}

// ------------------------------------------------------------------ organizer
async function initOrganizer(token) {
  showView("organizer");
  setFootLink("Start another draw", "/");
  const base = location.origin;
  const orgUrl = `${base}/o/${token}`;
  let state = null;
  let editMode = false;
  let pick = [];

  const fail = (err) => {
    const box = $("#org-error");
    box.textContent = err.message;
    box.hidden = false;
  };

  const mutate = async (path, opts, okMsg) => {
    $("#org-error").hidden = true;
    try {
      state = await api(`/organizer/${token}${path}`, opts);
      render();
      if (okMsg) toast(okMsg);
      return true;
    } catch (err) {
      if (err.status === 409) await load().catch(() => {});
      fail(err);
      return false;
    }
  };

  const shareText = (p) => {
    const d = state.draw;
    const lines = [`Hi ${p.name}! You're in our Secret Santa: ${d.title}.`];
    if (d.budget) lines.push(`Budget: ${d.budget}.`);
    if (d.date) lines.push(`Gift exchange: ${formatDate(d.date)}.`);
    lines.push("", "Open your private link to see who you're buying for, and add your own wishlist. It's just for you, so keep it secret:", `${base}/p/${p.link}`);
    return lines.join("\n");
  };
  const toMyself = () => `Secret Santa: ${state.draw.title}. This is the organizer page, the only way back to the draw:\n${orgUrl}`;

  const sendLink = (p, sent) => el("a", {
    class: sent ? "btn btn-ghost" : "btn btn-primary",
    href: `https://wa.me/?text=${encodeURIComponent(shareText(p))}`,
    target: "_blank", rel: "noopener noreferrer",
    "aria-label": `Send ${p.name} their link on WhatsApp`,
    onclick: () => { markSent(token, p.id); setTimeout(render, 0); },
  }, sent ? "Send again" : "Send link");

  const copyLink = (p) => el("button", {
    class: "btn btn-ghost", type: "button", "aria-label": `Copy ${p.name}'s link`,
    onclick: async () => {
      const ok = await copyText(shareText(p));
      if (ok) { markSent(token, p.id); render(); }
      toast(ok ? `Copied ${p.name}'s message and link` : "Couldn't copy. Long-press the link instead.");
    },
  }, "Copy");

  const removeButton = (p) => el("button", {
    class: "btn btn-ghost person-remove", type: "button", "aria-label": `Remove ${p.name}`,
    onclick: async () => {
      const yes = await ask({
        title: `Remove ${p.name}?`,
        body: `The names are drawn again. ${p.name}'s link stops working.`,
        okLabel: `Remove ${p.name}`,
      });
      if (yes) await mutate(`/people/${p.id}`, { method: "DELETE" }, `Removed ${p.name}. Names redrawn.`);
    },
  }, el("svg", { class: "ico", "aria-hidden": "true" }, el("use", { href: "#i-trash" })), "Remove");

  const render = () => {
    const d = state.draw;
    document.title = `${d.title} · Organizer · Secret Santa`;
    $("#org-title").textContent = d.title;
    const meta = [];
    if (d.date) meta.push(el("span", { text: formatDate(d.date) }));
    if (d.budget) meta.push(el("span", { text: `Budget ${d.budget}` }));
    meta.push(el("span", { text: `${state.people.length} ${state.people.length === 1 ? "person" : "people"}` }));
    $("#org-meta").replaceChildren(...meta);
    $("#org-note").textContent = d.note;
    $("#org-note").hidden = !d.note;

    $("#org-wa").href = `https://wa.me/?text=${encodeURIComponent(toMyself())}`;

    const n = state.people.length;
    $("#org-progress").textContent = state.opened === n && n > 0 ? "Everyone has unwrapped their name." : `${state.opened} of ${n} unwrapped`;
    $("#org-meter").replaceChildren(...state.people.map((p, i) => el("i", { class: i < state.opened ? "on" : "" })));

    const sent = sentPeople(token);
    const rows = [...state.people];

    $("#org-people").replaceChildren(
      ...rows.map((p) =>
        el("li", { class: "person" },
          el("div", { class: "person-top" },
            el("span", { class: "tag" }, el("span", { class: "tag-name", text: p.name })),
          ),
          el("span", { class: `state ${p.opened ? "state-open" : sent.has(p.id) ? "state-sent" : ""}` },
            el("i", { class: "dot" }), p.opened ? "Unwrapped" : sent.has(p.id) ? "Sent" : "Not sent"),
          el("p", { class: `person-sub${p.wishlist ? " is-on" : ""}`, text: p.wishlist ? "Wishlist written" : "No wishlist yet" }),
          el("div", { class: "person-actions" },
            sendLink(p, sent.has(p.id) || p.opened),
            copyLink(p),
            editMode && !state.locked ? removeButton(p) : null,
          ),
        ),
      ),
    );
    $("#org-rule").hidden = state.locked;
    $("#org-edit").hidden = state.locked;
    $("#org-edit").textContent = editMode ? "Done editing" : "Edit the list";

    const locked = $("#org-locked");
    locked.hidden = !state.locked;
    locked.replaceChildren(
      el("strong", { text: "The list is locked." }),
      el("p", { text: `${state.opened} ${state.opened === 1 ? "person has" : "people have"} unwrapped their name. You can't add, remove, keep apart or redraw.` }),
      el("p", { text: "You can still edit the draw's details, or delete this draw." }),
    );

    for (const id of ["#o-add-block", "#o-apart-block", "#o-redraw-block"]) $(id).hidden = state.locked;

    const nameOf = Object.fromEntries(state.people.map((x) => [x.id, x.name]));
    $("#o-apart-pick").replaceChildren(
      ...state.people.map((p) =>
        el("button", {
          class: "tag tag-btn", type: "button", "aria-pressed": pick.includes(p.id) ? "true" : "false",
          "aria-label": p.name, onclick: () => tapApart(p.id),
        }, p.name),
      ),
    );
    $("#o-apart-hint").textContent = pick.length === 1 ? `${nameOf[pick[0]]} selected. Now tap the second person.` : "";
    $("#o-apart-list").replaceChildren(
      ...state.keepApart.map(([a, b]) =>
        el("li", { class: "pair-line" },
          el("span", { text: `${nameOf[a]} and ${nameOf[b]} won't draw each other` }),
          el("button", {
            class: "remove", type: "button", "aria-label": "Remove this pair",
            onclick: () => mutate("/keep-apart", { method: "DELETE", body: { a, b } }, "Pair removed. Names redrawn."),
          }, el("svg", { class: "ico", "aria-hidden": "true" }, el("use", { href: "#i-x" }))),
        ),
      ),
    );

    $("#d-title").value = d.title;
    $("#d-budget").value = d.budget;
    $("#d-date").value = d.date;
    $("#d-note").value = d.note;
  };

  const tapApart = (id) => {
    $("#org-error").hidden = true;
    if (pick.includes(id)) {
      pick = pick.filter((x) => x !== id);
      render();
      return;
    }
    pick.push(id);
    if (pick.length === 2) {
      const [a, b] = pick;
      pick = [];
      const exists = state.keepApart.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
      if (exists) { fail(new Error("Those two are already kept apart.")); render(); return; }
      mutate("/keep-apart", { method: "POST", body: { a, b } }, "Kept apart. Names redrawn.");
      return;
    }
    render();
  };

  const load = async () => {
    state = await api(`/organizer/${token}`);
    saveDraw(token, state.draw.title);
    render();
  };

  $("#org-copy").addEventListener("click", async () => {
    toast((await copyText(orgUrl)) ? "Organizer link copied. Keep it somewhere safe." : "Couldn't copy. Bookmark this page instead.");
  });
  $("#org-forget").addEventListener("click", async () => {
    const yes = await ask({
      title: "Remove this page from this device?",
      body: "The draw and the link keep working; you just won't find it here again.",
      okLabel: "Remove",
      cancelLabel: "Keep it",
    });
    if (!yes) return;
    forgetDraw(token);
    $("#org-device-line").hidden = true;
    $("#org-forget").hidden = true;
    toast("Removed from this device.");
  });
  $("#org-edit").addEventListener("click", () => { editMode = !editMode; render(); });

  const addPerson = async () => {
    const i = $("#o-person");
    if (!i.value.trim()) { i.focus(); return; }
    const name = i.value.trim();
    if (await mutate("/people", { method: "POST", body: { name } }, `Added ${name}. Names redrawn.`)) i.value = "";
  };
  $("#o-add-person").addEventListener("click", addPerson);
  $("#o-person").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addPerson(); } });

  $("#o-redraw").addEventListener("click", async () => {
    const yes = await ask({
      title: "Redraw everyone's names?",
      body: "Every pairing changes. The links stay the same, so nobody needs a new link. You can only do this before the first person unwraps.",
      okLabel: "Redraw names",
      danger: false,
    });
    if (yes) await mutate("/redraw", { method: "POST" }, "Names redrawn. Same links, new pairings.");
  });

  $("#d-save").addEventListener("click", () => {
    mutate("", { method: "PATCH", body: { title: $("#d-title").value, budget: $("#d-budget").value, date: $("#d-date").value, note: $("#d-note").value } }, "Details saved.");
  });

  $("#o-delete").addEventListener("click", async () => {
    const yes = await ask({
      title: `Delete ${state.draw.title}?`,
      body: "Every link stops working and every wishlist is deleted. This can't be undone.",
      okLabel: "Delete this draw",
    });
    if (!yes) return;
    try {
      await api(`/organizer/${token}`, { method: "DELETE" });
      forgetDraw(token);
      showError("Draw deleted", "Every link and wishlist has been removed.");
    } catch (err) { fail(err); }
  });

  $("#org-loading").hidden = false;
  $("#org-body").hidden = true;
  load()
    .then(() => {
      $("#org-loading").hidden = true;
      $("#org-body").hidden = false;
      if (new URLSearchParams(location.search).has("new")) {
        history.replaceState({}, "", `/o/${token}`);
        toast("Names drawn. Now send everyone their link.");
      }
    })
    .catch((err) => showError(err.status === 404 ? "We couldn't find that draw" : "Couldn't load your draw", err.message));
}

// ------------------------------------------------------------------ participant
function initPerson(token) {
  showView("person");
  setFootLink("Run your own Secret Santa", "/");
  const tag = $("#p-tag");
  const front = $("#p-front");
  const back = $("#p-back");
  const unwrapBtn = $("#p-unwrap");
  const hideBtn = $("#p-hide");
  const recipient = $("#p-recipient");
  const announce = $("#p-announce");
  const wishField = $("#p-wishlist");
  const wishStatus = $("#wish-status");
  let data = null;
  let savedWish = "";
  let opened = false;

  const theirWishlist = () => {
    const r = data.recipient;
    if (!r) return;
    $("#their-wish-panel").hidden = false;
    $("#their-wish-h").textContent = `${r.name}'s wishlist`;
    $("#their-wish").textContent = r.wishlist || `${r.name} hasn't written a wishlist yet. It will appear here when they do.`;
  };

  const fillRecipient = (r) => {
    recipient.textContent = r.name;
    const brief = [];
    const d = data.draw;
    if (d.budget) brief.push(el("li", { text: `Budget ${d.budget}` }));
    if (d.date) brief.push(el("li", { text: `Exchange ${formatDate(d.date)}` }));
    const left = daysLeft(d.date);
    if (left) brief.push(el("li", { text: left }));
    $("#p-brief").replaceChildren(...brief);
  };

  // The front of the tag. Before the reveal it is the identity check; once the name has been
  // seen (a return visit, or after "Cover it up") unwrapping again is just another look, and
  // the "Not X?" line no longer has anything to prevent.
  const syncFront = () => {
    const seen = Boolean(data.recipient);
    unwrapBtn.textContent = seen ? `I'm ${data.me.name}. See it again` : `I'm ${data.me.name}. Unwrap my name`;
    const guard = $("#p-guard");
    guard.textContent = seen ? "" : `Not ${data.me.name}? Close this page and tell your organizer.`;
    guard.hidden = seen;
  };

  const render = () => {
    const d = data.draw;
    document.title = `${d.title} · Secret Santa`;
    $("#p-title").textContent = d.title;
    $("#p-note").textContent = d.note;
    $("#p-note-wrap").hidden = !d.note;
    syncFront();
    wishField.value = data.me.wishlist;
    savedWish = data.me.wishlist;
    wishStatus.textContent = "";
  };

  const openTag = (instant) => {
    opened = true;
    if (instant) tag.classList.add("no-motion");
    tag.classList.add("is-open");
    front.inert = true;
    hideBtn.hidden = false;
    announce.textContent = `You're buying for ${data.recipient.name}.`;
    theirWishlist();
    if (instant) return;
    if (reduceMotion()) recipient.focus();
    else setTimeout(() => { if (opened) hideBtn.focus(); }, 660);
  };

  unwrapBtn.addEventListener("click", async () => {
    if (unwrapBtn.disabled) return;
    unwrapBtn.disabled = true;
    try {
      if (!data.recipient) {
        const res = await api(`/p/${token}/reveal`, { method: "POST" });
        data = { ...data, ...res };
      }
      fillRecipient(data.recipient);
      syncFront();
      openTag(false);
    } catch (err) {
      toast(err.message);
    } finally {
      unwrapBtn.disabled = false;
    }
  });

  hideBtn.addEventListener("click", () => {
    opened = false;
    announce.textContent = "";
    tag.classList.add("is-closing");
    tag.classList.remove("is-open");
    front.inert = false;
    hideBtn.hidden = true;
    unwrapBtn.focus();
    setTimeout(() => tag.classList.remove("is-closing"), 500);
  });

  wishField.addEventListener("input", () => {
    wishStatus.textContent = wishField.value === savedWish ? "" : "Unsaved changes";
  });
  $("#wish-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#wish-save");
    btn.disabled = true;
    wishStatus.textContent = "Saving…";
    try {
      const res = await api(`/p/${token}/wishlist`, { method: "PUT", body: { wishlist: wishField.value } });
      wishField.value = res.wishlist;
      savedWish = res.wishlist;
      wishStatus.textContent = res.wishlist ? "Saved. Your Santa will see this." : "Saved. Your wishlist is empty.";
    } catch {
      wishStatus.textContent = "Couldn't save. Try again.";
    } finally {
      btn.disabled = false;
    }
  });

  $("#p-loading").hidden = false;
  $("#p-body").hidden = true;
  api(`/p/${token}`)
    .then((res) => {
      data = res;
      render();
      if (data.revealed && data.recipient) {
        fillRecipient(data.recipient);
        openTag(true);
      }
      $("#p-loading").hidden = true;
      $("#p-body").hidden = false;
    })
    .catch((err) => showError("That link doesn't work", err.message));
}

// ------------------------------------------------------------------ router
function route() {
  const path = location.pathname;
  let m;
  if ((m = path.match(/^\/o\/([A-Za-z0-9_-]{16,64})\/?$/))) return initOrganizer(m[1]);
  if ((m = path.match(/^\/p\/([A-Za-z0-9_-]{16,64})\/?$/))) return initPerson(m[1]);
  if (path === "/" || path === "/index.html") return initHome();
  showError("Page not found", "That page doesn't exist. Start a new draw from the home page.");
}

window.addEventListener("popstate", () => location.reload());
route();
