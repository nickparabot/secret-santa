// Secret Santa front end. One page, three views chosen by path:
//   /            create a draw
//   /o/:token    organizer page (links + who has opened, never the pairings)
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
const SVG = "http://www.w3.org/2000/svg";
const icon = (name) => {
  const s = document.createElementNS(SVG, "svg");
  s.setAttribute("class", "ico");
  s.setAttribute("aria-hidden", "true");
  const u = document.createElementNS(SVG, "use");
  u.setAttribute("href", `#i-${name}`);
  s.append(u);
  return s;
};
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  toastTimer = setTimeout(() => (t.hidden = true), 2600);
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
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function metaItems(draw) {
  const items = [];
  if (draw.budget) items.push(el("li", {}, icon("wallet"), `Budget ${draw.budget}`));
  if (draw.date) items.push(el("li", {}, icon("calendar-blank"), formatDate(draw.date)));
  return items;
}

function showView(id) {
  for (const v of document.querySelectorAll(".view")) v.hidden = v.id !== id;
  $("#top-cta").hidden = id === "view-home";
}

function showError(title, body) {
  $("#err-title").textContent = title;
  $("#err-body").textContent = body;
  showView("view-error");
  document.title = `${title} · Secret Santa`;
}

function setFieldError(input, errEl, message) {
  if (!errEl) return;
  errEl.textContent = message || "";
  errEl.hidden = !message;
  if (input) input.setAttribute("aria-invalid", message ? "true" : "false");
}

// ------------------------------------------------------------------ gift (shared by demo + participant)
function openGift(gift) {
  gift.classList.add("is-open");
  const wrap = $(".gift-wrap", gift);
  wrap.setAttribute("aria-hidden", "true");
  wrap.tabIndex = -1;
}
function closeGift(gift) {
  gift.classList.remove("is-open");
  const wrap = $(".gift-wrap", gift);
  wrap.removeAttribute("aria-hidden");
  wrap.tabIndex = 0;
}

// ------------------------------------------------------------------ home / create
function initHome() {
  showView("view-home");
  const demo = $("#demo-gift");
  $(".gift-wrap", demo).addEventListener("click", () => {
    openGift(demo);
    setTimeout(() => closeGift(demo), 4200);
  });

  const people = [];
  const apart = []; // pairs of names
  const input = $("#f-person");
  const list = $("#people-list");
  const peopleErr = $("#f-people-err");

  const render = () => {
    list.replaceChildren(
      ...people.map((name) =>
        el("li", { class: "chip" }, el("span", { text: name }),
          el("button", { type: "button", "aria-label": `Remove ${name}`, onclick: () => remove(name) }, icon("x"))),
      ),
    );
    $("#people-empty").hidden = people.length > 0;
    $("#people-count").textContent = `${people.length} ${people.length === 1 ? "person" : "people"}`;
    for (const sel of [$("#f-apart-a"), $("#f-apart-b")]) {
      const prev = sel.value;
      sel.replaceChildren(el("option", { value: "", text: "Choose someone" }), ...people.map((n) => el("option", { value: n, text: n })));
      if (people.includes(prev)) sel.value = prev;
    }
    $("#apart-fieldset").hidden = people.length < 3;
    $("#apart-list").replaceChildren(
      ...apart.map(([a, b], i) =>
        el("li", {}, el("span", { text: `${a} and ${b} won't draw each other` }),
          el("button", { type: "button", "aria-label": `Stop keeping ${a} and ${b} apart`, onclick: () => { apart.splice(i, 1); render(); } }, icon("x"))),
      ),
    );
  };
  const remove = (name) => {
    people.splice(people.indexOf(name), 1);
    for (let i = apart.length - 1; i >= 0; i--) if (apart[i].includes(name)) apart.splice(i, 1);
    render();
  };
  const addNames = (raw) => {
    const names = raw.split(/[\n,;]+/).map((s) => s.replace(/\s+/g, " ").trim().slice(0, 40)).filter(Boolean);
    const skipped = [];
    for (const n of names) {
      if (people.some((p) => p.toLocaleLowerCase() === n.toLocaleLowerCase())) skipped.push(n);
      else if (people.length < 200) people.push(n);
    }
    setFieldError(input, peopleErr, skipped.length ? `${skipped.join(", ")} ${skipped.length === 1 ? "is" : "are"} already on the list. Add a surname or initial if it's someone else.` : "");
    render();
    return names.length - skipped.length;
  };
  const addFromInput = () => {
    if (!input.value.trim()) { input.focus(); return; }
    addNames(input.value);
    input.value = "";
    input.focus();
  };
  $("#add-person").addEventListener("click", addFromInput);
  $("#f-title").addEventListener("input", (e) => e.target.value.trim() && setFieldError(e.target, $("#f-title-err"), ""));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); addFromInput(); }
  });
  input.addEventListener("paste", (e) => {
    const text = e.clipboardData && e.clipboardData.getData("text");
    if (text && /[\n,;]/.test(text)) {
      e.preventDefault();
      const n = addNames(text);
      if (n) toast(`Added ${n} ${n === 1 ? "name" : "names"}`);
    }
  });

  $("#add-apart").addEventListener("click", () => {
    const a = $("#f-apart-a").value;
    const b = $("#f-apart-b").value;
    const err = $("#f-apart-err");
    if (!a || !b || a === b) return setFieldError(null, err, "Pick two different people.");
    if (apart.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) return setFieldError(null, err, "Those two are already kept apart.");
    setFieldError(null, err, "");
    apart.push([a, b]);
    $("#f-apart-a").value = "";
    $("#f-apart-b").value = "";
    render();
  });

  const form = $("#create-form");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (input.value.trim()) addNames(input.value), (input.value = "");
    const title = $("#f-title");
    const formErr = $("#create-error");
    formErr.hidden = true;
    setFieldError(title, $("#f-title-err"), title.value.trim() ? "" : "Give your draw a name, like “Family Christmas 2026”.");
    setFieldError(input, peopleErr, people.length < 3 ? "Add at least 3 people." : "");
    setFieldError($("#f-date"), $("#f-date-err"), "");
    const firstBad = form.querySelector('[aria-invalid="true"]');
    if (firstBad) { firstBad.focus(); return; }

    const btn = $("#create-submit");
    btn.disabled = true;
    btn.lastChild.textContent = "Drawing names…";
    try {
      const res = await api("/draws", {
        method: "POST",
        body: {
          title: title.value,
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
      setFieldError(title, $("#f-title-err"), errs.title);
      setFieldError($("#f-date"), $("#f-date-err"), errs.date);
      setFieldError(input, peopleErr, errs.people);
      setFieldError(null, $("#f-apart-err"), errs.keepApart);
      formErr.textContent = err.message;
      formErr.hidden = false;
      formErr.scrollIntoView({ block: "center", behavior: reduceMotion() ? "auto" : "smooth" });
    } finally {
      btn.disabled = false;
      btn.lastChild.textContent = "Draw names";
    }
  });

  render();
}

// ------------------------------------------------------------------ organizer
function initOrganizer(token) {
  showView("view-organizer");
  const base = location.origin;
  const canShare = Boolean(navigator.share) && matchMedia("(pointer: coarse)").matches;
  let state = null;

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
      if (err.status === 409) await load();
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

  const render = () => {
    const d = state.draw;
    document.title = `${d.title} · Organizer · Secret Santa`;
    $("#org-title").textContent = d.title;
    $("#org-meta").replaceChildren(...metaItems(d), el("li", {}, icon("users-three"), `${state.people.length} people`));
    $("#org-note").textContent = d.note;
    $("#org-note").hidden = !d.note;
    const p = $("#org-progress");
    p.replaceChildren(
      state.opened === state.people.length
        ? el("span", {}, el("strong", { text: "Everyone" }), " has unwrapped their name. You're all set.")
        : el("span", {}, el("strong", { text: `${state.opened} of ${state.people.length}` }), " have unwrapped their name so far."),
    );

    $("#org-people").replaceChildren(
      ...state.people.map((person) => {
        const url = `${base}/p/${person.link}`;
        const actions = [
          el("a", { class: "btn btn-small", href: `https://wa.me/?text=${encodeURIComponent(shareText(person))}`, target: "_blank", rel: "noopener noreferrer", "aria-label": `Send ${person.name} their link on WhatsApp` }, icon("whatsapp-logo"), "WhatsApp"),
          el("button", {
            class: "btn btn-small btn-ghost", type: "button", "aria-label": `Copy ${person.name}'s link`,
            onclick: async () => {
              if (canShare) {
                try { await navigator.share({ title: `Secret Santa: ${state.draw.title}`, text: shareText(person) }); return; } catch (e) { if (e.name === "AbortError") return; }
              }
              toast((await copyText(shareText(person))) ? `Copied ${person.name}'s message and link` : "Couldn't copy. Long-press the link instead.");
            },
          }, icon(canShare ? "share-network" : "copy"), canShare ? "Share" : "Copy"),
        ];
        if (!state.locked) {
          actions.push(el("button", {
            class: "btn btn-small btn-ghost person-remove", type: "button", "aria-label": `Remove ${person.name}`,
            onclick: () => { if (confirm(`Remove ${person.name}? The names will be re-drawn.`)) mutate(`/people/${person.id}`, { method: "DELETE" }, `Removed ${person.name}. Names re-drawn.`); },
          }, icon("trash")));
        }
        return el("li", { class: "person" },
          el("div", { class: "person-top" },
            el("span", { class: "person-name", text: person.name }),
            el("span", { class: `state${person.opened ? " is-opened" : ""}`, text: person.opened ? "Unwrapped" : "Not yet" })),
          el("div", { class: "person-actions" }, actions),
        );
      }),
    );

    const lockedMsg = $("#org-locked");
    lockedMsg.hidden = !state.locked;
    lockedMsg.replaceChildren(icon("lock-simple"), el("span", { text: `${state.opened} ${state.opened === 1 ? "person has" : "people have"} unwrapped their name, so who's in the draw is locked. You can still edit the details below. To change people, delete this draw and start a new one.` }));
    $("#org-editors").hidden = state.locked;

    const nameOf = Object.fromEntries(state.people.map((x) => [x.id, x.name]));
    for (const sel of [$("#o-apart-a"), $("#o-apart-b")]) {
      sel.replaceChildren(el("option", { value: "", text: "Choose someone" }), ...state.people.map((x) => el("option", { value: x.id, text: x.name })));
    }
    $("#o-apart-list").replaceChildren(
      ...state.keepApart.map(([a, b]) =>
        el("li", {}, el("span", { text: `${nameOf[a]} and ${nameOf[b]} won't draw each other` }),
          el("button", { type: "button", "aria-label": `Stop keeping ${nameOf[a]} and ${nameOf[b]} apart`, onclick: () => mutate("/keep-apart", { method: "DELETE", body: { a, b } }, "Removed. Names re-drawn.") }, icon("x"))),
      ),
    );

    $("#d-title").value = d.title;
    $("#d-budget").value = d.budget;
    $("#d-date").value = d.date;
    $("#d-note").value = d.note;
  };

  const load = async () => {
    state = await api(`/organizer/${token}`);
    render();
  };

  $("#copy-org").onclick = async () => toast((await copyText(`${base}/o/${token}`)) ? "Organizer link copied. Keep it somewhere safe." : "Couldn't copy. Bookmark this page instead.");
  const addPerson = async () => {
    const i = $("#o-person");
    if (!i.value.trim()) return i.focus();
    if (await mutate("/people", { method: "POST", body: { name: i.value } }, `Added ${i.value.trim()}. Names re-drawn.`)) i.value = "";
  };
  $("#o-add-person").onclick = addPerson;
  $("#o-person").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); addPerson(); } };
  $("#o-add-apart").onclick = () => {
    const a = $("#o-apart-a").value;
    const b = $("#o-apart-b").value;
    if (!a || !b || a === b) return fail(new Error("Pick two different people."));
    mutate("/keep-apart", { method: "POST", body: { a, b } }, "Kept apart. Names re-drawn.");
  };
  $("#o-redraw").onclick = () => mutate("/redraw", { method: "POST" }, "Names re-drawn. Same links, new pairings.");
  $("#details-form").onsubmit = (e) => {
    e.preventDefault();
    mutate("", { method: "PATCH", body: { title: $("#d-title").value, budget: $("#d-budget").value, date: $("#d-date").value, note: $("#d-note").value } }, "Details saved");
  };
  $("#o-delete").onclick = async () => {
    if (!confirm("Delete this draw for everyone? All links and wishlists stop working.")) return;
    try {
      await api(`/organizer/${token}`, { method: "DELETE" });
      showError("Draw deleted", "Every link and wishlist for that draw has been removed.");
    } catch (err) { fail(err); }
  };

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
  showView("view-person");
  const gift = $("#p-gift");
  const wrapBtn = $("#p-unwrap");
  let data = null;

  const fillRecipient = (r) => {
    $("#p-recipient").textContent = r.name;
    const wish = $("#p-recipient-wish");
    wish.replaceChildren(
      r.wishlist
        ? el("div", { class: "wish-box" }, el("span", { class: "wish-title", text: "Their wishlist" }), r.wishlist)
        : el("p", { class: "wish-empty", text: `${r.name} hasn't written a wishlist yet. Check back closer to the day.` }),
    );
  };

  const render = () => {
    const d = data.draw;
    document.title = `${d.title} · Secret Santa`;
    $("#p-hi").textContent = `Hi ${data.me.name}, this is your link.`;
    $("#p-title").textContent = d.title;
    $("#p-meta").replaceChildren(...metaItems(d), el("li", {}, icon("users-three"), `${data.size} people`));
    $("#p-note").textContent = d.note;
    $("#p-note").hidden = !d.note;
    $("#p-wishlist").value = data.me.wishlist;
    if (data.revealed && data.recipient) {
      fillRecipient(data.recipient);
      $("#p-unwrap-label").textContent = "Tap to see again";
    }
  };

  wrapBtn.addEventListener("click", async () => {
    if (gift.classList.contains("is-busy")) return;
    if (!data.recipient) {
      gift.classList.add("is-busy");
      try {
        const res = await api(`/p/${token}/reveal`, { method: "POST" });
        data = res;
        fillRecipient(res.recipient);
      } catch (err) {
        toast(err.message);
        return;
      } finally {
        gift.classList.remove("is-busy");
      }
    }
    openGift(gift);
    $("#p-hide").hidden = false;
  });
  $("#p-hide").addEventListener("click", () => {
    closeGift(gift);
    $("#p-unwrap-label").textContent = "Tap to see again";
    $("#p-hide").hidden = true;
    wrapBtn.focus();
  });

  $("#wish-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = $("#wish-status");
    const btn = $("#wish-save");
    btn.disabled = true;
    status.textContent = "Saving…";
    try {
      const res = await api(`/p/${token}/wishlist`, { method: "PUT", body: { wishlist: $("#p-wishlist").value } });
      $("#p-wishlist").value = res.wishlist;
      status.textContent = res.wishlist ? "Saved. Your Santa will see it." : "Saved. Your wishlist is empty.";
    } catch (err) {
      status.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });
  $("#p-wishlist").addEventListener("input", () => ($("#wish-status").textContent = "Not saved yet"));

  $("#p-loading").hidden = false;
  $("#p-body").hidden = true;
  api(`/p/${token}`)
    .then((res) => {
      data = res;
      render();
      $("#p-loading").hidden = true;
      $("#p-body").hidden = false;
    })
    .catch((err) => showError(err.status === 404 ? "That link doesn't work" : "Couldn't load your draw", err.message));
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
