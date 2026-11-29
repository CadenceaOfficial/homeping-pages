const STORAGE_KEY = "homeping-whatsapp-v1";
const defaults = {
  name: "",
  homeNumber: "",
  recipientMode: "group",
  place: "",
  includePlace: true,
  includeTime: true,
  shareLocation: false,
  darkTheme: false,
  history: [],
};
let state = { ...defaults, ...readStoredState() };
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
  return `<article class="activity-item"><span class="activity-symbol">↗</span><span class="activity-copy"><strong>${escapeHtml(item.message)}</strong><span>Prepared for WhatsApp · you still need to tap Send</span></span><time class="activity-time">${escapeHtml(formatDateTime(item.at))}</time></article>`;
}

function render() {
  const history = safeHistory();
  $("#today-label").textContent = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date()).toUpperCase();
  $("#place-preview").textContent = state.place.trim() || "Add a place";
  $("#place-card-value").textContent = state.place.trim() || "Add a place";
  $("#family-card-value").textContent = state.recipientMode === "group" ? "Family WhatsApp group" : state.homeNumber ? `+${state.homeNumber}` : "Choose a contact";
  $("#connection-dot").classList.add("online");
  $("#connection-label").textContent = "WhatsApp is ready";
  $("#arrival-description").textContent = state.recipientMode === "group" ? "Open your family group in WhatsApp with the check-in ready." : "Open a WhatsApp chat with your check-in ready to send.";
  $("#button-hint").textContent = state.recipientMode === "group"
    ? "Choose WhatsApp, then your family group. Tap Send there."
    : state.homeNumber
      ? "Your saved WhatsApp chat opens. Tap Send there."
      : "Choose a contact in WhatsApp, then tap Send.";
  $("#group-mode").classList.toggle("active", state.recipientMode === "group");
  $("#group-mode").setAttribute("aria-pressed", String(state.recipientMode === "group"));
  $("#contact-mode").classList.toggle("active", state.recipientMode === "contact");
  $("#contact-mode").setAttribute("aria-pressed", String(state.recipientMode === "contact"));
  $("#contact-fields").hidden = state.recipientMode !== "contact";
  $("#recipient-note").textContent = state.recipientMode === "group"
    ? "The share sheet opens. Choose WhatsApp, select your family group, then tap Send."
    : "Enter one person’s number to open that WhatsApp chat directly.";
  $("#sender-name").value = state.name || "";
  $("#home-number").value = state.homeNumber || "";
  $("#place-input").value = state.place || "";
  setToggle($("#place-toggle"), state.includePlace);
  setToggle($("#time-toggle"), state.includeTime);
  setToggle($("#location-toggle"), state.shareLocation);
  setToggle($("#theme-toggle"), state.darkTheme);
  const latest = history.slice(0, 2);
  $("#recent-list").innerHTML = latest.length ? latest.map(activityMarkup).join("") : '<div class="empty-state">Your prepared check-ins will show up here.</div>';
  $("#activity-list").innerHTML = history.length ? history.map(activityMarkup).join("") : '<div class="empty-state">No check-ins yet. WhatsApp will let you review and send each one.</div>';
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

async function openWhatsApp() {
  try {
    const text = await makeCheckInText();
    if (state.recipientMode === "group" && navigator.share) {
      try {
        await navigator.share({ title: "Cadify check-in", text });
        state.history = [{ message: text.split("\n")[0], at: new Date().toISOString() }, ...safeHistory()].slice(0, 30);
        saveState();
        showToast("Check-in shared. Make sure to tap Send in WhatsApp.");
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    const target = state.recipientMode === "contact" && state.homeNumber
      ? `https://wa.me/${state.homeNumber}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    state.history = [{ message: text.split("\n")[0], at: new Date().toISOString() }, ...safeHistory()].slice(0, 30);
    saveState();
    window.location.assign(target);
  } catch (error) {
    if (error.code === 1 && state.shareLocation) showToast("Location wasn’t shared. Try again or turn off exact location in Settings.");
    else if (error.code === 3 && state.shareLocation) showToast("Location took too long. Try again or turn off exact location in Settings.");
    else showToast(error.message || "Couldn’t open WhatsApp.");
  }
}

$("#send-button").addEventListener("click", openWhatsApp);

function saveHomeChat() {
  const number = $("#home-number").value.replace(/\D/g, "");
  if (number && (number.length < 7 || number.length > 15)) {
    showToast("Enter a phone number with country code, or leave it blank to choose a chat.");
    return;
  }
  state.name = $("#sender-name").value.trim().slice(0, 40);
  state.homeNumber = number;
  saveState();
  showToast(number ? "Your WhatsApp chat is saved." : "You’ll choose a WhatsApp chat each time.");
}
$("#save-home-chat").addEventListener("click", saveHomeChat);
for (const input of [$("#sender-name"), $("#home-number")]) input.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); saveHomeChat(); } });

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
$("#group-mode").addEventListener("click", () => { state.recipientMode = "group"; saveState(); });
$("#contact-mode").addEventListener("click", () => { state.recipientMode = "contact"; saveState(); });

async function shareUpdate() {
  try {
    const text = await makeCheckInText();
    if (navigator.share) await navigator.share({ title: "Cadify check-in", text });
    else if (navigator.clipboard) { await navigator.clipboard.writeText(text); showToast("Update copied. Paste it into WhatsApp."); }
    else showToast("Use the I’m here button to open WhatsApp.");
  } catch (error) {
    if (error.name !== "AbortError") showToast(error.message || "Couldn’t open the share menu.");
  }
}
$("#share-button").addEventListener("click", shareUpdate);

for (const button of document.querySelectorAll(".nav-item")) button.addEventListener("click", () => setScreen(button.dataset.screen));
for (const button of [$("#profile-button"), $("#home-settings"), $("#family-card"), $("#setup-cta")]) button.addEventListener("click", () => setScreen("settings"));
for (const button of [$("#destination-card"), $("#edit-place")]) button.addEventListener("click", () => { setScreen("settings"); setTimeout(() => $("#place-input").focus(), 100); });
for (const button of document.querySelectorAll("[data-go='activity']")) button.addEventListener("click", () => setScreen("activity"));

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  $("#install-button").hidden = false;
});
$("#install-button").addEventListener("click", async () => {
  if (!installPrompt) { showToast("Use your browser menu to add Cadify to your home screen."); return; }
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  $("#install-button").hidden = true;
});

function init() {
  applyTheme();
  render();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
}

init();
