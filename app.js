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
  pushServerUrl: "https://cadify-notifications.cadenceaofficial-ai.workers.dev",
  pushInviteCode: "",
  pushMemberName: "",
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
if (!["whatsapp", "telegram", "messages", "cadify"].includes(state.messagingApp)) state.messagingApp = "whatsapp";
if (!["group", "contact"].includes(state.recipientMode)) state.recipientMode = state.homeNumber ? "contact" : "group";
if (!["prefill", "direct"].includes(state.whatsappGroupMode)) state.whatsappGroupMode = "prefill";
let installPrompt = null;
let toastTimer;
let revealHouseholdCode = false;
let showServerSettings = false;
let currentScreen = "home";
let screenTransitionTimer;

const $ = (selector) => document.querySelector(selector);
const screens = ["home", "activity", "settings"];
const safeHistory = () => Array.isArray(state.history) ? state.history.slice(0, 30) : [];
if (!state.recipientMode) state.recipientMode = state.homeNumber ? "contact" : "group";

function readStoredState() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); }
  catch { return {}; }
}

function saveState() {
  persistState();
  render();
}

function persistState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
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
  const visibleFor = Math.min(7500, Math.max(3000, String(message).length * 32));
  toastTimer = setTimeout(() => toast.classList.remove("show"), visibleFor);
}

function setScreen(screen) {
  if (!screens.includes(screen)) return;
  if (screen === currentScreen) {
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  clearTimeout(screenTransitionTimer);
  for (const name of screens) {
    const panel = $(`#screen-${name}`);
    panel.classList.remove("leaving", "entering", "enter-forward", "enter-backward", "leave-forward", "leave-backward");
    panel.classList.toggle("active", name === screen);
  }
  const direction = screens.indexOf(screen) > screens.indexOf(currentScreen) ? "forward" : "backward";
  const outgoing = $(`#screen-${currentScreen}`);
  const incoming = $(`#screen-${screen}`);
  outgoing.classList.remove("active");
  outgoing.classList.add("leaving", `leave-${direction}`);
  incoming.classList.add("entering", `enter-${direction}`);
  currentScreen = screen;
  for (const name of screens) {
    const nav = $(`.nav-item[data-screen="${name}"]`);
    nav.classList.toggle("selected", name === screen);
    if (name === screen) nav.setAttribute("aria-current", "page");
    else nav.removeAttribute("aria-current");
  }
  screenTransitionTimer = setTimeout(() => {
    outgoing.classList.remove("leaving", "leave-forward", "leave-backward");
    incoming.classList.remove("entering", "enter-forward", "enter-backward");
  }, 720);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setToggle(button, value) {
  button.setAttribute("aria-checked", String(Boolean(value)));
}

function applyTheme() {
  document.documentElement.dataset.theme = state.darkTheme ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = state.darkTheme ? "#402E7A" : "#FBFFDC";
}

function activityMarkup(item) {
  const delivery = item.app === "Cadify" ? "Sent as a Cadify notification" : `Prepared for ${escapeHtml(item.app || "WhatsApp")} · review and tap Send`;
  return `<article class="activity-item"><span class="activity-symbol">↗</span><span class="activity-copy"><strong>${escapeHtml(item.message)}</strong><span>${delivery}</span></span><time class="activity-time">${escapeHtml(formatDateTime(item.at))}</time></article>`;
}

const appLabels = { whatsapp: "WhatsApp", telegram: "Telegram", messages: "Messages", cadify: "Cadify" };

function selectedTarget() {
  if (state.messagingApp === "cadify") return "Cadify family devices";
  if (state.messagingApp === "whatsapp") {
    if (state.recipientMode === "group") return state.whatsappGroupMode === "direct" ? state.whatsappGroupLink : "";
    return state.homeNumber;
  }
  if (state.messagingApp === "telegram") return state.recipientMode === "group" ? state.telegramGroup : state.telegramPerson;
  return state.recipientMode === "group" ? state.messagesGroup : state.messagesPerson;
}

function targetSummary() {
  if (state.messagingApp === "cadify") return "Cadify family devices";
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
  if (state.messagingApp === "cadify") {
    return `<div class="push-setup-fields">
      <label class="field-label" for="push-invite-code">Household setup code</label>
      <div class="household-code-row"><input class="text-input" id="push-invite-code" type="${revealHouseholdCode ? "text" : "password"}" maxlength="100" value="${escapeHtml(state.pushInviteCode)}" placeholder="Create a household or enter a family code" autocomplete="off" /><button class="secondary-button code-visibility" type="button" data-push-action="reveal-code">${revealHouseholdCode ? "Hide" : "Show"}</button></div>
      <div class="household-code-tools"><button class="secondary-button" type="button" data-push-action="create-household">Create my household</button><button class="secondary-button" type="button" data-push-action="copy-code" ${state.pushInviteCode ? "" : "disabled"}>Copy code</button></div>
      <p class="form-note">Create a private household, then share its code only with your family. Or enter a code they shared with you.</p>
      <label class="field-label" for="push-member-name">This phone’s name</label><input class="text-input" id="push-member-name" type="text" maxlength="40" value="${escapeHtml(state.pushMemberName || state.name)}" placeholder="e.g. Mum’s phone" autocomplete="off" />
      <div class="push-actions"><button class="secondary-button" type="button" data-push-action="enable">Enable on this phone</button><button class="secondary-button" type="button" data-push-action="disable">Turn off on this phone</button><button class="secondary-button" type="button" data-push-action="check">Check family phones</button></div>
      <p class="form-note push-status" id="push-status" aria-live="polite">Each family phone needs Cadify installed and notifications allowed.</p>
    </div>`;
  }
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
  if (state.messagingApp === "cadify") return "Cadify sends a phone notification to the family devices registered with this household. On iPhone, add Cadify to the Home Screen before enabling notifications.";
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
    const cadifyDelivery = state.messagingApp === "cadify";
    $("#family-card-value").textContent = destination;
    $("#connection-label").textContent = `${app} selected`;
    const waGroupPrefill = state.messagingApp === "whatsapp" && state.recipientMode === "group" && state.whatsappGroupMode === "prefill";
    const waGroupDirect = state.messagingApp === "whatsapp" && state.recipientMode === "group" && state.whatsappGroupMode === "direct";
    $("#messaging-help").textContent = cadifyDelivery
      ? "Register each family phone once. Cadify will notify the registered phones when you check in."
      : "Choose an app and save the person or family group. Your choice stays on this phone.";
    $("#privacy-note").textContent = cadifyDelivery ? "Only registered family phones" : "You choose the chat";
    $("#delivery-note").textContent = cadifyDelivery
      ? "Cadify sends a push notification to the household phones enabled for this app."
      : "Cadify prepares the check-in and opens your selected app. Review the message and tap Send there.";
    $("#arrival-description").textContent = cadifyDelivery
      ? "Send a Cadify notification to your registered family phones."
      : waGroupPrefill
      ? "Open WhatsApp with the check-in ready, then choose your family group."
      : target
        ? `Open ${destination} with your check-in.`
        : `Save a ${state.recipientMode === "group" ? "group" : "person"} in Settings to open it here.`;
    $("#button-hint").textContent = cadifyDelivery
      ? "Your family’s registered Cadify devices receive a phone notification."
      : waGroupPrefill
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
    $("#send-button").setAttribute("aria-label", cadifyDelivery ? "Send a Cadify arrival notification" : `Open ${destination} with an arrival update`);
    $("#messaging-app").value = state.messagingApp;
    $("#recipient-choice").hidden = cadifyDelivery;
    $("#sender-name-label").hidden = cadifyDelivery;
    $("#sender-name").hidden = cadifyDelivery;
    $("#save-target-label").textContent = cadifyDelivery ? "Save Cadify setup" : "Save destination";
    $("#server-settings-panel").hidden = !cadifyDelivery;
    $("#server-settings-body").hidden = !showServerSettings;
    $("#server-settings-toggle").setAttribute("aria-expanded", String(showServerSettings));
    $("#push-server-url").value = state.pushServerUrl || "";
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
  return (await makeCheckInData()).text;
}

async function makeCheckInData() {
  const mapUrl = await readPreciseLocation();
  const message = updateMessage({ withMap: Boolean(mapUrl) });
  return { message, mapUrl, text: mapUrl ? `${message}\n${mapUrl}` : message };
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

function cadifyApiBase() {
  const value = state.pushServerUrl.trim();
  if (!value) {
    if (location.hostname !== "cadenceaofficial.github.io") return location.origin;
    throw new Error("Add the Cadify notification server in Settings first.");
  }
  let url;
  try { url = new URL(value); } catch { throw new Error("Enter the full Cadify server address, starting with https://."); }
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("The Cadify server address must use HTTPS.");
  return url.origin;
}

async function cadifyApi(path, { method = "GET", body } = {}) {
  const base = cadifyApiBase();
  let response;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new Error("Cadify couldn’t reach the notification server. Check its address and internet connection.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `The notification server returned ${response.status}.`);
  return result;
}

function saveCadifySettings({ renderPage = true } = {}) {
  const serverInput = $("#push-server-url");
  const codeInput = $("#push-invite-code");
  const memberInput = $("#push-member-name");
  if (serverInput) state.pushServerUrl = serverInput.value.trim().replace(/\/+$/, "").slice(0, 180);
  if (codeInput) state.pushInviteCode = codeInput.value.trim().slice(0, 100);
  if (memberInput) state.pushMemberName = memberInput.value.trim().slice(0, 40);
  persistState();
  if (renderPage) render();
}

function decodeApplicationServerKey(value) {
  const padded = `${value}${"=".repeat((4 - value.length % 4) % 4)}`;
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

function setPushStatus(message, isError = false) {
  const status = $("#push-status");
  if (!status) return;
  status.textContent = message;
  status.classList.toggle("error", isError);
}

async function checkCadifyHousehold() {
  saveCadifySettings({ renderPage: false });
  if (!state.pushInviteCode) { setPushStatus("Enter your household setup code first.", true); return; }
  try {
    const config = await cadifyApi("/api/config");
    if (!config.pushReady) throw new Error("Push notifications aren’t configured on this server yet.");
    const status = await cadifyApi("/api/status", { method: "POST", body: { inviteCode: state.pushInviteCode } });
    setPushStatus(`${status.memberCount} family phone${status.memberCount === 1 ? "" : "s"} currently enabled.`);
  } catch (error) {
    setPushStatus(error.message, true);
  }
}

async function createCadifyHousehold() {
  saveCadifySettings({ renderPage: false });
  setPushStatus("Creating your private household…");
  try {
    const result = await cadifyApi("/api/households", { method: "POST", body: {} });
    if (typeof result.inviteCode !== "string" || result.inviteCode.length < 16) throw new Error("The server couldn’t create a household code. Try again.");
    state.pushInviteCode = result.inviteCode;
    revealHouseholdCode = true;
    persistState();
    render();
    setPushStatus("Household created. Save this code and share it only with your family.");
  } catch (error) {
    setPushStatus(error.message || "Cadify couldn’t create your household.", true);
  }
}

async function copyHouseholdCode() {
  saveCadifySettings({ renderPage: false });
  if (!state.pushInviteCode) { setPushStatus("Create a household or enter a family code first.", true); return; }
  try {
    await navigator.clipboard.writeText(state.pushInviteCode);
    setPushStatus("Household code copied. Share it privately with your family.");
  } catch {
    setPushStatus("Couldn’t copy the code. Show it and copy it manually.", true);
  }
}

async function enableCadifyNotifications() {
  saveCadifySettings({ renderPage: false });
  if (!state.pushInviteCode) { setPushStatus("Enter your household setup code first.", true); return; }
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    setPushStatus("This browser can’t receive Cadify push notifications. Install Cadify from a supported browser.", true);
    return;
  }
  try { cadifyApiBase(); }
  catch (error) { setPushStatus(error.message, true); return; }
  if (Notification.permission === "denied") {
    setPushStatus("Notifications are blocked for Cadify in this phone’s settings.", true);
    return;
  }
  try {
    const permissionPromise = Notification.permission === "granted" ? Promise.resolve("granted") : Notification.requestPermission();
    const permission = await permissionPromise;
    if (permission !== "granted") throw new Error("Allow notifications for Cadify to receive family updates.");
    const config = await cadifyApi("/api/config");
    if (!config.pushReady || !config.vapidPublicKey) throw new Error("Push notifications aren’t configured on this server yet.");
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeApplicationServerKey(config.vapidPublicKey),
      });
    }
    const result = await cadifyApi("/api/register", {
      method: "POST",
      body: {
        inviteCode: state.pushInviteCode,
        name: state.pushMemberName || "Family phone",
        subscription: subscription.toJSON(),
      },
    });
    setPushStatus(`This phone is enabled. ${result.memberCount} family phone${result.memberCount === 1 ? "" : "s"} registered.`);
  } catch (error) {
    setPushStatus(error.message || "Cadify couldn’t enable notifications on this phone.", true);
  }
}

async function disableCadifyNotifications() {
  saveCadifySettings({ renderPage: false });
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) { setPushStatus("Notifications aren’t enabled on this phone yet."); return; }
    await cadifyApi("/api/unregister", {
      method: "POST",
      body: { inviteCode: state.pushInviteCode, endpoint: subscription.endpoint },
    });
    await subscription.unsubscribe();
    setPushStatus("Cadify notifications are off on this phone.");
  } catch (error) {
    setPushStatus(error.message || "Cadify couldn’t turn off notifications.", true);
  }
}

async function sendCadifyNotification(checkIn) {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  const result = await cadifyApi("/api/arrived", {
    method: "POST",
    body: {
      inviteCode: state.pushInviteCode,
      message: checkIn.text,
      mapUrl: checkIn.mapUrl,
      appUrl: location.href,
      senderEndpoint: subscription?.endpoint || "",
    },
  });
  const sentCount = Number(result.sentCount) || 0;
  const failedCount = Number(result.failedCount) || 0;
  const memberCount = Number(result.memberCount) || 0;
  if (!sentCount) {
    if (failedCount > 0) {
      throw new Error(`Cadify found saved family phone registrations, but couldn’t deliver to them. On each receiving phone, open Settings → Cadify notifications and tap “Enable on this phone” again. Check that notifications are allowed and the phone has internet.`);
    }
    const onlyThisPhone = Boolean(subscription) && memberCount <= 1;
    if (onlyThisPhone) {
      throw new Error("Only this phone is enabled. Cadify doesn’t notify the phone sending the check-in. Enable notifications on at least one other family phone using the same household code.");
    }
    throw new Error("No other family phones are registered in this household yet. On each receiving phone, choose Cadify in Settings and tap “Enable on this phone” using the same household code.");
  }
  prepareHistory(checkIn.text);
  showToast(`Cadify notified ${sentCount} family phone${sentCount === 1 ? "" : "s"}.`);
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
    const checkIn = await makeCheckInData();
    if (state.messagingApp === "cadify") {
      await sendCadifyNotification(checkIn);
      return;
    }
    const text = checkIn.text;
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
  if (state.messagingApp === "cadify") {
    saveCadifySettings({ renderPage: false });
    if (!state.pushInviteCode) { showToast("Enter your household setup code first."); return; }
    try { cadifyApiBase(); }
    catch (error) { showToast(error.message); return; }
    saveState();
    showToast("Your Cadify notification setup is saved on this phone.");
    return;
  }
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
  $("#target-fields").addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); if (state.messagingApp === "cadify") saveCadifySettings(); else saveHomeChat(); } });
  $("#target-fields").addEventListener("click", (event) => {
    const pushButton = event.target.closest("[data-push-action]");
    if (pushButton) {
      if (pushButton.dataset.pushAction === "enable") void enableCadifyNotifications();
      else if (pushButton.dataset.pushAction === "disable") void disableCadifyNotifications();
      else if (pushButton.dataset.pushAction === "check") void checkCadifyHousehold();
      else if (pushButton.dataset.pushAction === "create-household") void createCadifyHousehold();
      else if (pushButton.dataset.pushAction === "copy-code") void copyHouseholdCode();
      else if (pushButton.dataset.pushAction === "reveal-code") { saveCadifySettings({ renderPage: false }); revealHouseholdCode = !revealHouseholdCode; render(); }
      return;
    }
    const button = event.target.closest("[data-whatsapp-group-mode]");
    if (!button) return;
    state.whatsappGroupMode = button.dataset.whatsappGroupMode;
    saveState();
  });
}
$("#server-settings-toggle").addEventListener("click", () => {
  saveCadifySettings({ renderPage: false });
  showServerSettings = !showServerSettings;
  render();
  if (showServerSettings) $("#push-server-url").scrollIntoView({ behavior: "smooth", block: "center" });
});
$("#push-server-url").addEventListener("input", () => {
  state.pushServerUrl = $("#push-server-url").value.trim().replace(/\/+$/, "").slice(0, 180);
  persistState();
});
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
