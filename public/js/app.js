import * as api from "./backend.js";
import { EVENT, BRANCHES } from "./config.js";
import { creatureSVG, eggSVG, creatureName, hash } from "./creature.js";
import { downloadPass } from "./passimage.js";

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// Builds elements with text nodes only, so names typed by students can't inject HTML.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  Object.assign(el, props);
  el.append(...children.filter((c) => c !== null && c !== undefined));
  return el;
}
// Only ever used with SVG made by creature.js.
function art(svg, className) {
  const el = h("span", { className });
  el.innerHTML = svg;
  return el;
}

const state = {
  user: null, isOrg: false, pass: undefined, regs: [], wall: [],
  view: "pass", filter: "all", query: "", hatchNow: false,
};
let streams = [];
let wallStream = null;

const startsAt = new Date(EVENT.starts);
const whenText = new Intl.DateTimeFormat("en-IN", {
  weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit",
}).format(startsAt);
const timeOf = (stamp) =>
  stamp ? stamp.toDate().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }).replace(" ", "\u00a0") : "";

/* ---------- static content ---------- */
$$("[data-event='name']").forEach((el) => (el.textContent = EVENT.name));
$$("[data-event='when']").forEach((el) => (el.textContent = whenText));
$$("[data-event='venue']").forEach((el) => (el.textContent = EVENT.venue));
BRANCHES.forEach((b) => $("#regForm select").append(h("option", { value: b }, b)));
$("#lockEgg").innerHTML = eggSVG("front-door");
if (/Mac|iPhone|iPad/.test(navigator.platform)) $("#kbd").textContent = "⌘K";
if (/FBAN|FBAV|Instagram|Line\/|; wv\)/.test(navigator.userAgent)) {
  $("#lockHint").textContent = "Google sign-in is blocked inside this app. Open the link in Chrome or Safari.";
}

function tick() {
  const now = new Date();
  const time = now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
  $("#clock").textContent = `${now.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}  ${time}`;
  $("#lockTime").textContent = time;
  $("#lockDate").textContent = now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
}
tick();
setInterval(tick, 10000);

/* ---------- theme ---------- */
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
}
let savedTheme = null;
try { savedTheme = localStorage.getItem("theme"); } catch { /* storage blocked */ }
setTheme(savedTheme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
$("#themeBtn").onclick = () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  setTheme(next);
  try { localStorage.setItem("theme", next); } catch { /* storage blocked */ }
};

/* ---------- notifications and errors ---------- */
function toast(title, body, action) {
  const el = h("div", { className: "toast" }, h("div", {}, h("strong", {}, title), h("p", {}, body)));
  if (action) {
    el.append(h("button", { className: "btn", onclick: () => { el.remove(); action.run(); } }, action.label));
  }
  $("#toasts").append(el);
  while ($("#toasts").children.length > 3) $("#toasts").firstElementChild.remove();
  setTimeout(() => el.remove(), 6000);
}

function explain(error) {
  const known = {
    "auth/popup-blocked": "Your browser blocked the sign-in window. Allow pop-ups and try again.",
    "auth/unauthorized-domain": "Add this domain under Firebase > Authentication > Settings > Authorized domains.",
    "auth/operation-not-allowed": "Turn on Google sign-in under Firebase > Authentication > Sign-in method.",
    "auth/network-request-failed": "No connection. Check your internet and try again.",
    "permission-denied": "Firebase refused this. Check that the security rules are deployed.",
    "unavailable": "No connection to the database. Check your internet and try again.",
    "resource-exhausted": "Today's free Firebase quota is used up. It resets tomorrow.",
  };
  return known[error.code] || error.message;
}

function onStreamError(error) {
  console.error(error);
  toast("Live updates stopped", `${explain(error)} Reload the page to reconnect.`);
}

/* ---------- which screen is showing ---------- */
function render() {
  const { user, view, pass } = state;
  const inLobby = user && view === "lobby";

  $("#lock").hidden = !api.configured || !!user;
  $("#win").hidden = api.configured && (!user || inLobby);
  $("#lobby").hidden = !inLobby;
  document.body.classList.toggle("in-lobby", !!inLobby);
  $$(".signed-in").forEach((el) => (el.hidden = !user));
  $$(".org-only").forEach((el) => (el.hidden = !state.isOrg));
  $$("[data-view]").forEach((b) => b.setAttribute("aria-current", String(b.dataset.view === view)));

  const showPass = user && view === "pass";
  const showDesk = user && view === "desk" && state.isOrg;
  $("#setup").hidden = api.configured;
  $("#loading").hidden = !(showPass && pass === undefined);
  $("#register").hidden = !(showPass && pass === null);
  $("#pass").hidden = !(showPass && pass);
  $("#desk").hidden = !showDesk;
  $("#win").classList.toggle("wide", !!showDesk);
  $("#winTitle").textContent = !api.configured ? "Setup" : showDesk ? "Check-in desk" : pass ? "My pass" : "Registration";

  if (showPass && pass) renderPass();
  if (showDesk) renderDesk();
  renderLobby();
  renderCrowd();
}

function go(view) {
  if (view === "desk" && !state.isOrg) return;
  state.view = view;
  if (view === "lobby" && !wallStream) {
    wallStream = api.watchWall((wall) => { state.wall = wall; renderLobby(); renderCrowd(); }, onStreamError);
  } else if (view !== "lobby" && wallStream) {
    wallStream();
    wallStream = null;
  }
  render();
}
$$("[data-view]").forEach((b) => (b.onclick = () => go(b.dataset.view)));

$$("[data-light]").forEach((b) => {
  b.onclick = () => {
    if (b.dataset.light === "zoom") $("#win").classList.toggle("zoomed");
    else if (state.user) go("lobby");
  };
});

/* ---------- sign in and out ---------- */
function reset() {
  streams.forEach((stop) => stop());
  streams = [];
  if (wallStream) wallStream();
  wallStream = null;
  Object.assign(state, { isOrg: false, pass: undefined, regs: [], wall: [], view: "pass", filter: "all", query: "", hatchNow: false });
  $("#regForm").reset();
  delete $("#regForm").dataset.for;
  delete $("#hatchery").dataset.state;
  $("#search").value = "";
  $("#rows").replaceChildren();
  $("#toasts").replaceChildren();
  $("#spot").close();
}

async function onUser(user) {
  reset();
  state.user = user;
  render();
  if (!user) return;

  prepareForm(user);
  let isOrg = false;
  try {
    isOrg = await api.isOrganizer(user);
  } catch (error) {
    toast("Couldn't check organizer access", explain(error));
  }
  if (state.user !== user) return; // signed out while we were waiting

  state.isOrg = isOrg;
  if (isOrg) state.view = "desk";
  streams.push(api.watchMyPass(user.uid, onPass, onStreamError));
  if (isOrg) streams.push(api.watchRegistrations(onRegs, onStreamError));
  render();
}

$("#signInBtn").onclick = async () => {
  try {
    await api.signIn();
  } catch (error) {
    if (!["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(error.code)) {
      toast("Sign-in didn't work", explain(error));
    }
  }
};
$("#signOutBtn").onclick = () => api.signOutUser();

/* ---------- registration ---------- */
function prepareForm(user) {
  const form = $("#regForm");
  if (form.dataset.for === user.uid) return;
  form.dataset.for = user.uid;
  form.elements.name.value = user.displayName || "";
  form.elements.email.value = user.email;
  $("#registerEgg").innerHTML = eggSVG(user.uid);
}

$("#regForm").onsubmit = async (event) => {
  event.preventDefault();
  const form = event.target;
  const name = form.elements.name.value.trim().replace(/\s+/g, " ");
  const roll = form.elements.roll.value.toUpperCase().replace(/\s+/g, "");
  const branch = form.elements.branch.value;
  const fail = (message) => {
    $("#regError").textContent = message;
    $("#regError").hidden = false;
  };

  $("#regError").hidden = true;
  if (name.length < 2) return fail("Enter your full name.");
  if (!/^[A-Z0-9-]{3,30}$/.test(roll)) return fail("Roll number can use letters, numbers and hyphens, at least 3 characters.");

  $("#regBtn").disabled = true;
  $("#regBtn").textContent = "Getting your pass…";
  try {
    await api.register(state.user, { name, roll, branch });
    toast("You're registered", "Show your pass at the venue.");
  } catch (error) {
    fail(error.code === "permission-denied"
      ? `Couldn't register. Roll number ${roll} may already be taken. Check it, or ask an organizer.`
      : explain(error));
  } finally {
    $("#regBtn").disabled = false;
    $("#regBtn").textContent = "Get my pass";
  }
};

/* ---------- pass and hatching ---------- */
function onPass(pass) {
  const before = state.pass;
  state.pass = pass;
  if (before?.status === "registered" && pass?.status === "checked_in") {
    state.hatchNow = true;
    if (state.view !== "pass") toast("You're checked in", "Open My pass to watch your egg hatch.");
  }
  render();
}

function renderPass() {
  const { pass, user } = state;
  const arrived = pass.status === "checked_in";
  $$("[data-f]").forEach((el) => (el.textContent = pass[el.dataset.f]));
  $("#passStatus").textContent = arrived ? "Checked In" : "Registered";
  $("#passStatus").className = `status ${arrived ? "in" : "wait"}`;
  $("#passText").textContent = arrived
    ? `You hatched a ${creatureName(user.uid)}. Checked in at ${timeOf(pass.checkedInAt)}.`
    : "Show this pass at the venue. Your egg hatches when an organizer checks you in.";

  const hatchery = $("#hatchery");
  const next = arrived ? "creature" : "egg";
  hatchery.setAttribute("aria-label", arrived ? "Your creature" : "Your egg");
  if (hatchery.dataset.state === next) return;
  hatchery.dataset.state = next;

  if (arrived && state.hatchNow) {
    state.hatchNow = false;
    hatchery.innerHTML = eggSVG(user.uid) + creatureSVG(user.uid);
    hatchery.classList.add("hatching");
    confetti(hatchery);
    setTimeout(() => {
      hatchery.classList.remove("hatching");
      if (hatchery.dataset.state === "creature") hatchery.querySelector(".egg-art")?.remove();
    }, 2300);
  } else {
    hatchery.classList.remove("hatching");
    hatchery.innerHTML = arrived ? creatureSVG(user.uid) : eggSVG(user.uid);
  }
}

$("#hatchery").onclick = () => {
  const el = $("#hatchery");
  const move = el.dataset.state === "egg" ? "shake" : "hop";
  el.classList.remove("shake", "hop", "hatching");
  if (el.dataset.state === "creature") el.querySelector(".egg-art")?.remove();
  void el.offsetWidth; // restart the animation
  el.classList.add(move);
};

function confetti(parent) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colors = ["#ff5f57", "#febc2e", "#28c840", "#0a84ff", "#bf5af2"];
  for (let i = 0; i < 36; i++) {
    const bit = h("i", { className: "confetti" });
    const angle = (i / 36) * Math.PI * 2;
    const reach = 80 + Math.random() * 90;
    bit.style.setProperty("--x", `${Math.cos(angle) * reach}px`);
    bit.style.setProperty("--y", `${Math.sin(angle) * reach}px`);
    bit.style.background = colors[i % colors.length];
    parent.append(bit);
    setTimeout(() => bit.remove(), 2200);
  }
}

$("#pngBtn").onclick = async () => {
  const { pass, user } = state;
  const arrived = pass.status === "checked_in";
  $("#pngBtn").disabled = true;
  try {
    await downloadPass({
      event: EVENT.name, when: whenText, venue: EVENT.venue, pass, arrived,
      art: arrived ? creatureSVG(user.uid) : eggSVG(user.uid),
      note: $("#passText").textContent,
    });
  } catch (error) {
    console.error(error);
    toast("Couldn't make the image", "Take a screenshot of your pass instead.");
  } finally {
    $("#pngBtn").disabled = false;
  }
};

/* ---------- organizer desk ---------- */
function onRegs(regs) {
  state.regs = regs;
  if (state.view === "desk") renderDesk();
  if ($("#spot").open) renderSpot();
  renderLobby();
  renderCrowd();
}

const matches = (reg, q) =>
  reg.name.toLowerCase().includes(q) || reg.roll.toLowerCase().includes(q.replace(/\s+/g, ""));

function inFilter(reg) {
  if (state.filter === "waiting") return reg.status === "registered";
  if (state.filter === "in") return reg.status === "checked_in";
  if (state.filter.startsWith("branch:")) return reg.branch === state.filter.slice(7);
  return true;
}

function filterButton(id, label, count) {
  const button = h("button", { onclick: () => { state.filter = id; renderDesk(); } },
    h("span", {}, label), h("span", { className: "muted" }, String(count)));
  button.setAttribute("aria-current", String(state.filter === id));
  return button;
}

function renderDesk() {
  const { regs } = state;
  const arrived = regs.filter((r) => r.status === "checked_in").length;
  const percent = regs.length ? Math.round((arrived / regs.length) * 100) : 0;
  $("#countIn").textContent = arrived;
  $("#countAll").textContent = regs.length;
  $("#countWait").textContent = regs.length - arrived;
  $("#barFill").style.width = `${percent}%`;
  $(".bar").setAttribute("aria-valuenow", percent);

  $("#filters").replaceChildren(
    filterButton("all", "Everyone", regs.length),
    filterButton("waiting", "Still to arrive", regs.length - arrived),
    filterButton("in", "Checked in", arrived),
  );
  const branches = [...new Set(regs.map((r) => r.branch))].sort();
  $("#branchFilters").replaceChildren(
    ...(branches.length ? [h("h4", {}, "Branches")] : []),
    ...branches.map((b) => filterButton(`branch:${b}`, b, regs.filter((r) => r.branch === b).length)),
  );

  const q = state.query.trim().toLowerCase();
  const shown = regs.filter((r) => inFilter(r) && matches(r, q));
  $("#rows").replaceChildren(...shown.map(row));
  $("#empty").hidden = shown.length > 0;
  $("#empty").textContent = !regs.length
    ? "No one has registered yet. Share the link and registrations appear here live."
    : q ? `No one here matches "${state.query.trim()}". Try the roll number, or choose Everyone.`
    : "This list is empty.";
}

function row(reg) {
  const arrived = reg.status === "checked_in";
  const action = arrived
    ? h("div", { className: "done" }, h("span", { className: "muted" }, timeOf(reg.checkedInAt)),
        h("button", { className: "link", onclick: () => checkIn(reg, false) }, "Undo"))
    : h("button", { className: "btn primary", onclick: () => checkIn(reg, true) }, "Mark Checked In");
  return h("tr", {},
    h("td", { className: "name-cell" }, h("div", { className: "who" },
      art(arrived ? creatureSVG(reg.uid) : eggSVG(reg.uid), "avatar"),
      h("div", {}, h("strong", {}, reg.name), h("small", {}, reg.email)))),
    h("td", { className: "roll" }, reg.roll),
    h("td", { className: "branch" }, reg.branch),
    h("td", { className: "state" }, h("span", { className: `status ${arrived ? "in" : "wait"}` }, arrived ? "Checked In" : "Registered")),
    h("td", { className: "act" }, action));
}

async function checkIn(reg, arrived) {
  // Show the notification right away; Firestore syncs even if the venue Wi-Fi drops briefly.
  const saved = api.setCheckedIn(reg, arrived);
  if (arrived) {
    toast(`${reg.name} is checked in`, `Their egg hatched into a ${creatureName(reg.uid)}.`,
      { label: "Undo", run: () => checkIn(reg, false) });
  }
  try {
    await saved;
  } catch (error) {
    toast(`Couldn't update ${reg.name}`, error.code === "permission-denied"
      ? "Someone else may have just changed it. Check the list."
      : explain(error));
  }
}

$("#search").oninput = (e) => { state.query = e.target.value; renderDesk(); };

$("#csvBtn").onclick = () => {
  // A leading quote stops spreadsheet apps from running a typed name as a formula.
  const cell = (v) => `"${String(v).replace(/^([=+\-@\t\r])/, "'$1").replaceAll('"', '""')}"`;
  const date = (s) => (s ? s.toDate().toLocaleString("en-IN") : "");
  const lines = [
    ["Name", "Roll number", "Branch", "Email", "Status", "Registered at", "Checked in at"],
    ...state.regs.map((r) => [r.name, r.roll, r.branch, r.email,
      r.status === "checked_in" ? "Checked In" : "Registered", date(r.createdAt), date(r.checkedInAt)]),
  ].map((l) => l.map(cell).join(","));
  const url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv" }));
  h("a", { href: url, download: "attendance.csv" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/* ---------- quick check-in (Ctrl/Cmd + K) ---------- */
let spotIndex = 0;
let spotHits = [];

function renderSpot() {
  const q = $("#spotInput").value.trim().toLowerCase();
  spotHits = q
    ? state.regs.filter((r) => matches(r, q))
        .sort((a, b) => (a.status === "checked_in") - (b.status === "checked_in"))
        .slice(0, 6)
    : [];
  spotIndex = Math.min(spotIndex, Math.max(spotHits.length - 1, 0));
  $("#spotList").replaceChildren(...spotHits.map((reg, i) => {
    const arrived = reg.status === "checked_in";
    const item = h("li", { onclick: () => pick(reg), className: i === spotIndex ? "active" : "" },
      art(arrived ? creatureSVG(reg.uid) : eggSVG(reg.uid), "avatar"),
      h("div", {}, h("strong", {}, reg.name), h("small", {}, reg.roll)),
      h("span", { className: arrived ? "status in" : "btn primary" }, arrived ? "Checked In" : "Mark Checked In"));
    return item;
  }));
  if (q && !spotHits.length) $("#spotList").append(h("li", { className: "none" }, "No match"));
}

function pick(reg) {
  if (!reg || reg.status === "checked_in") return;
  $("#spot").close();
  checkIn(reg, true);
}

function openSpot() {
  if (!state.isOrg || $("#spot").open) return;
  $("#spotInput").value = "";
  spotIndex = 0;
  renderSpot();
  $("#spot").showModal();
}
$("#spotBtn").onclick = openSpot;
$("#spotInput").oninput = () => { spotIndex = 0; renderSpot(); };
$("#spotInput").onkeydown = (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    const step = e.key === "ArrowDown" ? 1 : -1;
    spotIndex = (spotIndex + step + spotHits.length) % (spotHits.length || 1);
    renderSpot();
  } else if (e.key === "Enter") {
    e.preventDefault();
    pick(spotHits[spotIndex]);
  }
};
$("#spot").onclick = (e) => { if (e.target === $("#spot")) $("#spot").close(); };
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && state.isOrg) {
    e.preventDefault();
    openSpot();
  }
});

/* ---------- lobby and creatures ---------- */
function renderLobby() {
  if (state.view !== "lobby" || !state.user) return;
  const total = state.isOrg
    ? state.regs.filter((r) => r.status === "checked_in").length
    : state.wall.length;
  const capped = !state.isOrg && total >= 60;
  $("#lobbyTitle").textContent = !total ? "No one has hatched yet"
    : capped ? "The lobby is packed"
    : `${total} ${total === 1 ? "person has" : "people have"} hatched`;
  $("#lobbyText").textContent = !total
    ? "Creatures appear here as organizers check people in."
    : capped ? "Showing the 60 latest arrivals." : "Can you find yours?";
}

function crowdList() {
  if (!state.user) return [];
  if (state.view === "lobby") return state.wall;
  if (state.isOrg) {
    return state.regs.filter((r) => r.status === "checked_in").slice(0, 30)
      .map((r) => ({ uid: r.uid, first: r.name.split(" ")[0] }));
  }
  return state.pass?.status === "checked_in"
    ? [{ uid: state.user.uid, first: state.pass.name.split(" ")[0] }]
    : [];
}

// Keeps existing creatures in place so their walk doesn't restart on every update.
function renderCrowd() {
  const crowd = $("#crowd");
  const wanted = new Map(crowdList().map((c) => [c.uid, c]));
  [...crowd.children].forEach((el) => {
    if (wanted.has(el.dataset.uid)) wanted.delete(el.dataset.uid);
    else el.remove();
  });
  wanted.forEach(({ uid, first }) => {
    const n = hash(uid);
    const taken = new Set([...crowd.children].map((el) => Number(el.dataset.slot)));
    let slot = 0;
    while (taken.has(slot)) slot++;
    const walker = h("div", { className: `walker lane-${slot % 3}` },
      h("div", { className: "bob" }, art(creatureSVG(uid), "body"), h("span", { className: "tag" }, first)));
    walker.dataset.uid = uid;
    walker.dataset.slot = slot;
    walker.style.setProperty("--x", `${3 + ((slot * 0.618034 + 0.08) % 1) * 86}%`);
    walker.style.setProperty("--walk", `${((n >>> 5) % 2 ? 1 : -1) * (30 + ((n >>> 11) % 70))}px`);
    walker.style.setProperty("--time", `${7 + ((n >>> 17) % 8)}s`);
    crowd.append(walker);
  });
}

$("#fullBtn").onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
};

$("#fullBtn").hidden = !document.documentElement.requestFullscreen;

/* ---------- start ---------- */
if (api.configured) api.watchUser(onUser);
else render();
