# Cadify

Cadify is an installable web app for preparing a quick arrival check-in in a messaging app.

## Live app

Open [Cadify on GitHub Pages](https://cadenceaofficial.github.io/homeping-pages/). The Pages-only source is in the public [homeping-pages repository](https://github.com/CadenceaOfficial/homeping-pages); this development repository remains private.

## Send a check-in

Choose Cadify notifications, WhatsApp, Telegram, or Messages in Settings. To set up Cadify notifications, the first family member taps **Create my household**, then privately shares the generated code with family members. Each family phone enters that code and enables notifications once. Cadify keeps each household separate; the server stores a one-way hash of each code. No account or email is required. On iPhone, add Cadify to the Home Screen before enabling notifications.

WhatsApp group check-ins open with the message prepared so you can select the group and tap **Send**. Opening a saved WhatsApp group invite link directly is also available, but WhatsApp does not support prefilled message text for a particular group through web links, so that route copies the text for pasting. Telegram public chats and WhatsApp contacts can open with a prepared message. Messages opens a text draft. Review the check-in and tap **Send** in the messaging app.

Cadify push uses a Cloudflare Worker and D1 database at the free-tier endpoint configured in the app. The original developer household code remains in a local-only ignored file for compatibility; public users create their own codes in the app. Private VAPID keys and the original household code are not committed to this repository.

Saved place, time, exact-location, and dark-theme settings are stored on the device. Exact location is off by default.
