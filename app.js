const STORAGE_KEY = "homeping-whatsapp-v1";
const defaults = {
  name: "",
  homeNumber: "",
  whatsappGroupLink: "",
  whatsappGroupMode: "prefill",
  whatsappGroupModeVersion: 2,
  telegramPerson: "",
  telegramGroup: "",
  messagesPerson: "",
  messagesGroup: "",
  messagingApp: "whatsapp",
  recipientMode: "group",
  place: "",
  includePlace: true,
  includeTime: true,
  shareLocation: false,
  darkTheme: false,
  history: [],
};
const storedState = readStoredState();
let state = { ...defaults, ...storedState };
// Switch older installs from opening a group invite link to the prefilled
// WhatsApp chat picker, which avoids the extra copy-and-paste step.
if (storedState.whatsappGroupMode === "direct" && !storedState.whatsappGroupModeVersion) state.whatsappGroupMode = "prefill";
state.whatsappGroupModeVersion = 2;
if (!["whatsapp", "telegram", "messages"].includes(state.messagingApp)) state.messagingApp = "whatsapp";
if (!["group", "contact"].includes(state.recipientMode)) state.recipientMode = state.homeNumber ? "contact" : "group";
if (!["prefill", "direct"].includes(state.whatsappGroupMode)) state.whatsappGroupMode = "prefill";
let installPrompt = null;
let toastTimer;

const $ = (selector) => document.querySelector(selector);
const screens = ["home", "activity", "settings"];
const safeHistory = () => Array.isArray(state.history) ? state.history.slice(0, 30) : [];
if (!state.recipientMode) state.recipientMode = state.homeNumber ? "contact" : "group";

function readStoredState() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); }
  catch { return {}; }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  render();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

function formatClock(date = new Date()) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

function formatDateTime(value) {
  const date = new Date(value);
  return `${new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(date)} · ${formatClock(date)}`;
}

function updateMessage({ withMap = false } = {}) {
  const who = state.name.trim();
  const parts = [who ? `${who} reached` : "I reached"];
  if (state.includePlace && state.place.trim()) parts.push(state.place.trim());
  if (state.includeTime) parts.push(`at ${formatClock()}`);
  let message = `${parts.join(" ")}.`;
  if (withMap) message += " I’ve shared a map pin too.";
  return message;
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3000);
}

function setScreen(screen) {
  for (const name of screens) {
    $(`#screen-${name}`).classList.toggle("active", name === screen);
    const nav = $(`.nav-item[data-screen="${name}"]`);
    nav.classList.toggle("selected", name === screen);
    if (name === screen) nav.setAttribute("aria-current", "page");
    else nav.removeAttribute("aria-current");
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setToggle(button, value) {
  button.setAttribute("aria-checked", String(Boolean(value)));
}

function applyTheme() {
  document.documentElement.dataset.theme = state.darkTheme ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = state.darkTheme ? "#16252d" : "#f6f8fb";
}

function activityMarkup(item) {
  return `<article class="activity-item"><span class="activity-symbol">↗</span><span class="activity-copy"><strong>${escapeHtml(item.message)}</strong><span>Prepared for ${escapeHtml(item.app || "WhatsApp")} · review and tap Send</span></span><time class="activity-time">${escapeHtml(formatDateTime(item.at))}</time></article>`;
}

const appLabels = { whatsapp: "WhatsApp", telegram: "Telegram", messages: "Messages" };

function selectedTarget() {
  if (state.messagingApp === "whatsapp") {
    if (state.recipientMode === "group") return state.whatsappGroupMode === "direct" ? state.whatsappGroupLink : "";
    return state.homeNumber;
  }
  if (state.messagingApp === "telegram") return state.recipientMode === "group" ? state.telegramGroup : state.telegramPerson;
  return state.recipientMode === "group" ? state.messagesGroup : state.messagesPerson;
}

function targetSummary() {
  const app = appLabels[state.messagingApp] || appLabels.whatsapp;
  const target = selectedTarget().trim();
  if (state.messagingApp === "whatsapp") {
    if (state.recipientMode === "group") return state.whatsappGroupMode === "direct" && target ? `${app} family group` : `${app} group`;
    return target ? `+${target}` : `${app} contact`;
  }
  if (state.messagingApp === "telegram") {
    const username = target.replace(/^https?:\/\/(?:www\.)?t\.me\//i, "").replace(/^@/, "");
    return target ? `${app} ${username.startsWith("+") || username.startsWith("joinchat/") ? "group" : `@${username}`}` : `${app} ${state.recipientMode === "group" ? "group" : "chat"}`;
  }
  return target ? `${state.recipientMode === "group" ? "Messages group" : "Messages"}` : `Choose ${state.recipientMode === "group" ? "a group" : "a number"}`;
}

function recipientFieldMarkup() {
  const isGroup = state.recipientMode === "group";
  if (state.messagingApp === "whatsapp") {
    if (isGroup) {
      return `<div class="route-choice" role="group" aria-label="WhatsApp group opening"><button class="choice-button ${state.whatsappGroupMode === "prefill" ? "active" : ""}" type="button" data-whatsapp-group-mode="prefill" aria-pressed="${state.whatsappGroupMode === "prefill"}"><span class="choice-mark">✓</span><span><strong>Message ready</strong><small>Choose the group in WhatsApp</small></span></button><button class="choice-button ${state.whatsappGroupMode === "direct" ? "active" : ""}" type="button" data-whatsapp-group-mode="direct" aria-pressed="${state.whatsappGroupMode === "direct"}"><span class="choice-mark">↗</span><span><strong>Open saved group</strong><small>Use an invite link</small></span></button></div>${state.whatsappGroupMode === "direct" ? `<label class="field-label" for="target-value">WhatsApp group invite link</label><input class="text-input" id="target-value" type="url" inputmode="url" maxlength="220" value="${escapeHtml(state.whatsappGroupLink)}" placeholder="https://chat.whatsapp.com/…" autocomplete="off" />` : ""}`;
    }
    return `<label class="field-label" for="target-value">Person’s WhatsApp number</label><input class="text-input" id="target-value" type="tel" inputmode="tel" maxlength="220" value="${escapeHtml(state.homeNumber)}" placeholder="e.g. 919876543210" autocomplete="off" />`;
  }
  if (state.messagingApp === "telegram") {
    const value = isGroup ? state.telegramGroup : state.telegramPerson;
    return `<label class="field-label" for="target-value">${isGroup ? "Telegram group username or invite link" : "Telegram username"}</label><input class="text-input" id="target-value" type="text" inputmode="text" maxlength="220" value="${escapeHtml(value)}" placeholder="${isGroup ? "@familygroup or https://t.me/+…" : "@username"}" autocomplete="off" />`;
  }
  const value = isGroup ? state.messagesGroup : state.messagesPerson;
  return `<label class="field-label" for="target-value">${isGroup ? "Group phone numbers" : "Phone number"}</label><input class="text-input" id="target-value" type="tel" inputmode="tel" maxlength="260" value="${escapeHtml(value)}" placeholder="${isGroup ? "919876543210, 919876543211" : "e.g. 919876543210"}" autocomplete="off" />`;
}

function recipientHelp() {
  if (state.messagingApp === "whatsapp" && state.recipientMode === "group" && state.whatsappGroupMode === "prefill") return "WhatsApp opens with the check-in already filled in. Choose your family group there, then tap Send. This avoids copying and pasting.";
  if (state.messagingApp === "whatsapp" && state.recipientMode === "group") return "A group invite link opens that group directly. WhatsApp can’t fill a draft for one specific group, so Cadify copies the text for you to paste.";
  if (state.messagingApp === "whatsapp") return "Use the full phone number with country code digits. WhatsApp opens this chat with the check-in ready to send.";
  if (state.messagingApp === "telegram" && state.recipientMode === "group") return "A public group username opens with the check-in ready. A private invite link opens the group and copies the check-in for you to paste.";
  if (state.messagingApp === "telegram") return "Enter the person’s Telegram username, with or without @. The chat opens with the check-in ready.";
  if (state.messagingApp === "messages" && state.recipientMode === "group") return "Enter country-code phone numbers separated by commas. Group texts and prefilled text depend on your phone; SMS charges may apply.";
  return "Use the full phone number with country code. Your phone opens a text draft; prefilled text support and SMS charges depend on your phone plan.";
}

function render() {
  const hasMessagingSettings = Boolean($("#messaging-app"));
  if (!hasMessagingSettings) state.messagingApp = "whatsapp";
  const history = safeHistory();
  const app = appLabels[state.messagingApp] || appLabels.whatsapp;
  const target = selectedTarget().trim();
  const destination = targetSummary();
  $("#today-label").textContent = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date()).toUpperCase();
  $("#place-preview").textContent = state.place.trim() || "Add a place";
  $("#place-card-value").textContent = state.place.trim() || "Add a place";
  $("#connection-dot").classList.add("online");
  if (hasMessagingSettings) {
    $("#family-card-value").textContent = destination;
    $("#connection-label").textContent = `${app} selected`;
    const waGroupPrefill = state.messagingApp === "whatsapp" && state.recipientMode === "group" && state.whatsappGroupMode === "prefill";
    const waGroupDirect = state.messagingApp === "whatsapp" && state.recipientMode === "group" && state.whatsappGroupMode === "direct";
    $("#arrival-description").textContent = waGroupPrefill
      ? "Open WhatsApp with the check-in ready, then choose your family group."
      : target
        ? `Open ${destination} with your check-in.`
        : `Save a ${state.recipientMode === "group" ? "group" : "person"} in Settings to open it here.`;
    $("#button-hint").textContent = waGroupPrefill
      ? "WhatsApp opens with the check-in filled in. Choose your group, then tap Send."
      : waGroupDirect && target
        ? "Your saved group opens directly. Paste the copied check-in and tap Send."
        : waGroupDirect
          ? "Add the WhatsApp group invite link in Settings first."
          : !target
            ? "Choose a destination in Settings first."
            : state.messagingApp === "telegram" && state.recipientMode === "group" && /(?:t\.me\/(?:\+|joinchat\/))/i.test(target)
              ? "Your group opens directly. Paste the copied check-in and tap Send."
              : state.messagingApp === "messages"
                ? "Your message draft opens in Messages. Review it, then tap Send."
                : `Your ${app} chat opens with the check-in ready. Tap Send there.`;
    $("#send-button").setAttribute("aria-label", `Open ${destination} with an arrival update`);
    $("#messaging-app").value = state.messagingApp;
    $("#target-fields").innerHTML = recipientFieldMarkup();
    $("#recipient-note").textContent = recipientHelp();
  } else {
    $("#family-card-value").textContent = state.recipientMode === "group" ? "Family WhatsApp group" : state.homeNumber ? `+${state.homeNumber}` : "Choose a contact";
    $("#connection-label").textContent = "WhatsApp is ready";
    $("#arrival-description").textContent = state.recipientMode === "group" ? "Open your family group in WhatsApp with the check-in ready." : "Open a WhatsApp chat with your check-in ready to send.";
    $("#button-hint").textContent = state.recipientMode === "group" ? "Choose WhatsApp, then your family group. Tap Send there." : state.homeNumber ? "Your saved WhatsApp chat opens. Tap Send there." : "Choose a contact in WhatsApp, then tap Send.";
    $("#contact-fields").hidden = state.recipientMode !== "contact";
    $("#recipient-note").textContent = state.recipientMode === "group" ? "Choose your family group in WhatsApp, then tap Send." : "Enter one person’s number to open that WhatsApp chat directly.";
    $("#home-number").value = state.homeNumber || "";
  }
  $("#sender-name").value = state.name || "";
  $("#group-mode").classList.toggle("active", state.recipientMode === "group");
  $("#group-mode").setAttribute("aria-pressed", String(state.recipientMode === "group"));
  $("#contact-mode").classList.toggle("active", state.recipientMode === "contact");
  $("#contact-mode").setAttribute("aria-pressed", String(state.recipientMode === "contact"));
  $("#place-input").value = state.place || "";
  setToggle($("#place-toggle"), state.includePlace);
  setToggle($("#time-toggle"), state.includeTime);
  setToggle($("#location-toggle"), state.shareLocation);
  setToggle($("#theme-toggle"), state.darkTheme);
  const latest = history.slice(0, 2);
  $("#recent-list").innerHTML = latest.length ? latest.map(activityMarkup).join("") : '<div class="empty-state">Your prepared check-ins will show up here.</div>';
  $("#activity-list").innerHTML = history.length ? history.map(activityMarkup).join("") : '<div class="empty-state">No check-ins yet. Your messaging app will let you review and send each one.</div>';
}

async function readPreciseLocation() {
  if (!state.shareLocation) return null;
  if (!("geolocation" in navigator)) throw new Error("This browser can’t read location. Turn off exact location or use the saved place.");
  const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60_000 }));
  const lat = Number(position.coords.latitude.toFixed(4));
  const lon = Number(position.coords.longitude.toFixed(4));
  return `https://www.google.com/maps?q=${lat},${lon}`;
}

async function makeCheckInText() {
  const mapUrl = await readPreciseLocation();
  const message = updateMessage({ withMap: Boolean(mapUrl) });
  return mapUrl ? `${message}\n${mapUrl}` : message;
}

function prepareHistory(text) {
  state.history = [{ message: text, at: new Date().toISOString(), app: appLabels[state.messagingApp] || "WhatsApp" }, ...safeHistory()].slice(0, 30);
  saveState();
}

async function copyCheckIn(text) {
  if (!navigator.clipboard?.writeText) return false;
  try { await navigator.clipboard.writeText(text); return true; }
  catch { return false; }
}

function normalizedTelegramTarget(value) {
  const raw = value.trim();
  if (!raw) return "";
  if (/^@?[A-Za-z0-9_]{5,32}$/.test(raw)) return raw.replace(/^@/, "");
  let url;
  try { url = new URL(raw); } catch { throw new Error("Enter a Telegram username or a t.me invite link."); }
  if (url.protocol !== "https:" || !["t.me", "www.t.me", "telegram.me", "www.telegram.me"].includes(url.hostname.toLowerCase())) throw new Error("Use a Telegram username or a link from t.me.");
  const path = url.pathname.replace(/^\//, "");
  if (/^(?:\+[A-Za-z0-9_-]+|joinchat\/[A-Za-z0-9_-]+)$/.test(path)) return `https://t.me/${path}`;
  if (/^[A-Za-z0-9_]{5,32}$/.test(path)) return path;
  throw new Error("That Telegram link doesn’t look like a chat or group link.");
}

function messageRoute(text) {
  const target = selectedTarget().trim();
  const group = state.recipientMode === "group";
  if (state.messagingApp === "whatsapp") {
    if (!group && state.homeNumber) return { url: `https://wa.me/${state.homeNumber}?text=${encodeURIComponent(text)}`, copy: false };
    if (group && state.whatsappGroupMode === "direct") {
      if (!state.whatsappGroupLink) throw new Error("Add the WhatsApp group invite link in Settings, or switch to Message ready.");
      return { url: state.whatsappGroupLink, copy: true };
    }
    if (group) return { url: `https://wa.me/?text=${encodeURIComponent(text)}`, copy: false };
    return { url: `https://wa.me/?text=${encodeURIComponent(text)}`, copy: false };
  }
  if (state.messagingApp === "telegram") {
    const telegramTarget = normalizedTelegramTarget(target);
    if (!telegramTarget) throw new Error(`Add a Telegram ${group ? "group" : "username"} in Settings first.`);
    if (telegramTarget.startsWith("https://t.me/")) return { url: telegramTarget, copy: true };
    return { url: `https://t.me/${telegramTarget}?text=${encodeURIComponent(text)}`, copy: false };
  }
  const recipients = target.split(/[,;]+/).map((part) => part.replace(/\D/g, "")).filter(Boolean);
  if (!recipients.length) throw new Error(`Add a phone number in Settings first.`);
  return { url: `sms:${recipients.map((number) => `+${number}`).join(",")}?body=${encodeURIComponent(text)}`, copy: false };
}

async function openCheckIn() {
  try {
    const text = await makeCheckInText();
    const route = messageRoute(text);
    if (route.copy) {
      const copied = await copyCheckIn(text);
      if (!copied) showToast("Your group is opening. Clipboard access is unavailable, so copy the check-in from Cadify first.");
    }
    prepareHistory(text);
    window.location.assign(route.url);
  } catch (error) {
    if (error.code === 1 && state.shareLocation) showToast("Location wasn’t shared. Try again or turn off exact location in Settings.");
    else if (error.code === 3 && state.shareLocation) showToast("Location took too long. Try again or turn off exact location in Settings.");
    else showToast(error.message || `Couldn’t open ${appLabels[state.messagingApp] || "your messaging app"}.`);
  }
}

$("#send-button").addEventListener("click", openCheckIn);

function saveHomeChat() {
  if (state.messagingApp === "whatsapp" && state.recipientMode === "group" && state.whatsappGroupMode === "prefill") {
    state.name = $("#sender-name").value.trim().slice(0, 40);
    saveState();
    showToast("WhatsApp will open with the check-in ready. Choose your family group there.");
    return;
  }
  if (!$("#target-value")) {
    const number = $("#home-number").value.replace(/\D/g, "");
    if (number && (number.length < 7 || number.length > 15)) { showToast("Enter a phone number with country code, or leave it blank to choose a chat."); return; }
    state.name = $("#sender-name").value.trim().slice(0, 40);
    state.homeNumber = number;
    saveState();
    showToast(number ? "Your WhatsApp chat is saved." : "You’ll choose a WhatsApp chat each time.");
    return;
  }
  const raw = $("#target-value").value.trim();
  let value = raw;
  if (state.messagingApp === "whatsapp" && state.recipientMode === "contact") {
    value = raw.replace(/\D/g, "");
    if (value && (value.length < 7 || value.length > 15)) { showToast("Enter a phone number with country code digits."); return; }
    state.homeNumber = value;
  } else if (state.messagingApp === "whatsapp") {
    try {
      const url = new URL(raw);
      if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "chat.whatsapp.com" || url.pathname === "/") throw new Error();
      value = `${url.origin}${url.pathname}`;
    } catch { showToast("Enter a WhatsApp group invite link from chat info."); return; }
    state.whatsappGroupLink = value;
  } else if (state.messagingApp === "telegram") {
    if (!raw) { showToast(`Enter a Telegram ${state.recipientMode === "group" ? "group" : "username"}.`); return; }
    try { value = normalizedTelegramTarget(raw); }
    catch (error) { showToast(error.message); return; }
    if (state.recipientMode === "group") state.telegramGroup = value;
    else state.telegramPerson = value;
  } else {
    const numbers = raw.split(/[,;]+/).map((part) => part.replace(/\D/g, "")).filter(Boolean);
    if (!numbers.length || numbers.some((number) => number.length < 7 || number.length > 15)) {
      showToast(state.recipientMode === "group" ? "Enter country-code numbers separated by commas." : "Enter a phone number with country code digits.");
      return;
    }
    value = numbers.join(", ");
    if (state.recipientMode === "group") state.messagesGroup = value;
    else state.messagesPerson = value;
  }
  state.name = $("#sender-name").value.trim().slice(0, 40);
  saveState();
  showToast("Your messaging destination is saved on this phone.");
}
$("#save-home-chat").addEventListener("click", saveHomeChat);
if ($("#messaging-app")) $("#messaging-app").addEventListener("change", () => { state.messagingApp = $("#messaging-app").value; saveState(); });
$("#group-mode").addEventListener("click", () => { state.recipientMode = "group"; saveState(); });
$("#contact-mode").addEventListener("click", () => { state.recipientMode = "contact"; saveState(); });
if ($("#target-fields")) {
  $("#target-fields").addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); saveHomeChat(); } });
  $("#target-fields").addEventListener("click", (event) => {
    const button = event.target.closest("[data-whatsapp-group-mode]");
    if (!button) return;
    state.whatsappGroupMode = button.dataset.whatsappGroupMode;
    saveState();
  });
}
$("#sender-name").addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); saveHomeChat(); } });

function savePlace() {
  state.place = $("#place-input").value.trim().slice(0, 70);
  saveState();
  showToast(state.place ? "Your saved place is updated." : "Place removed.");
}
$("#save-place").addEventListener("click", savePlace);
$("#place-input").addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); savePlace(); } });
$("#place-toggle").addEventListener("click", () => { state.includePlace = !state.includePlace; saveState(); });
$("#time-toggle").addEventListener("click", () => { state.includeTime = !state.includeTime; saveState(); });
$("#location-toggle").addEventListener("click", () => { state.shareLocation = !state.shareLocation; saveState(); });
$("#theme-toggle").addEventListener("click", () => { state.darkTheme = !state.darkTheme; applyTheme(); saveState(); });
for (const button of document.querySelectorAll(".nav-item")) button.addEventListener("click", () => setScreen(button.dataset.screen));
for (const button of [$("#profile-button"), $("#home-settings"), $("#family-card"), $("#setup-cta")]) button.addEventListener("click", () => setScreen("settings"));
for (const button of [$("#destination-card"), $("#edit-place")]) button.addEventListener("click", () => { setScreen("settings"); setTimeout(() => $("#place-input").focus(), 100); });
for (const button of document.querySelectorAll("[data-go='activity']")) button.addEventListener("click", () => setScreen("activity"));

const INSTALLED_FLAG = "cadify-installed-v1";

function isStandaloneMode() {
  const modes = ["standalone", "fullscreen", "minimal-ui", "window-controls-overlay"];
  return navigator.standalone === true || modes.some((mode) => window.matchMedia?.(`(display-mode: ${mode})`).matches);
}

function isInstalledMode() {
  try { return isStandaloneMode() || localStorage.getItem(INSTALLED_FLAG) === "true"; }
  catch { return isStandaloneMode(); }
}

function markInstalled() {
  try { localStorage.setItem(INSTALLED_FLAG, "true"); } catch {}
}

function syncInstallButton() {
  const installed = isInstalledMode();
  if (installed) {
    markInstalled();
    installPrompt = null;
  }
  $("#install-button").hidden = installed || !installPrompt;
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  if (isStandaloneMode()) {
    markInstalled();
    syncInstallButton();
    return;
  }
  try { localStorage.removeItem(INSTALLED_FLAG); } catch {}
  installPrompt = event;
  syncInstallButton();
});
window.addEventListener("appinstalled", () => {
  markInstalled();
  installPrompt = null;
  syncInstallButton();
});
for (const mode of ["standalone", "fullscreen", "minimal-ui", "window-controls-overlay"]) {
  window.matchMedia?.(`(display-mode: ${mode})`).addEventListener?.("change", syncInstallButton);
}
$("#install-button").addEventListener("click", async () => {
  if (isInstalledMode()) { syncInstallButton(); return; }
  if (!installPrompt) { showToast("Use your browser menu to add Cadify to your home screen."); return; }
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  $("#install-button").hidden = true;
});

function init() {
  applyTheme();
  syncInstallButton();
  render();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
}

init();
