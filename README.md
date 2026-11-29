# Cadify

Cadify is an installable web app for preparing a quick arrival check-in in a messaging app.

## Live app

Open [Cadify on GitHub Pages](https://cadenceaofficial.github.io/homeping-pages/). The Pages-only source is in the public [homeping-pages repository](https://github.com/CadenceaOfficial/homeping-pages); this development repository remains private.

## Send a check-in

Choose Cadify notifications, WhatsApp, Telegram, or Messages in Settings. Cadify sends a push notification to registered family phones; each phone opts in once. On iPhone, add Cadify to the Home Screen before enabling notifications. The household setup code is stored locally in `.cadify-invite-code` and must only be shared with family members.

WhatsApp group check-ins open with the message prepared so you can select the group and tap **Send**. Opening a saved WhatsApp group invite link directly is also available, but WhatsApp does not support prefilled message text for a particular group through web links, so that route copies the text for pasting. Telegram public chats and WhatsApp contacts can open with a prepared message. Messages opens a text draft. Review the check-in and tap **Send** in the messaging app.

Cadify push uses a Cloudflare Worker and D1 database at the free-tier endpoint configured in the app. Private VAPID and household keys are stored as Worker secrets and are not committed to this repository.

Saved place, time, exact-location, and dark-theme settings are stored on the device. Exact location is off by default.
