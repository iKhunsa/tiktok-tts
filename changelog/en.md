## [1.13.1] — 2026-12-20

### Profile pictures
- TikTok pictures show up in overlays again: they now come from the live message itself.
- YouTube Super Chats show the picture too.

### Connection and account
- If Windows has no default browser, sign-in opens in Edge.
- Linking Twitch or Kick again now renews the connection; before, it did nothing.
- Settings has a new **Telemetry** panel: it shows the status and your installation ID, and lets you recover the credential with a support code.

### Fixes
- Fixed an unexpected crash when disconnecting YouTube.
- Fixed the error when dragging an overlay preview.
- Fixed errors when reading some TikTok messages.
- If the voice service does not respond, the app waits less and moves on to the next message.
- The update checker no longer fails when GitHub does not respond: it uses the last list it got.
- The bug report includes your linked channels, even if you are not connected.
- The follower overlay card now says which platforms send the alert.

### Voice
- Voice volume now goes up to 200%: the **Boost volume** button opens the 101 to 200% range (above 100% it may distort).

### Suggest ideas
- The suggestion form no longer asks for your Discord or email.
- Only the idea itself is required, with at least 40 characters; "What problem do you want to solve?" is now optional.
- If the idea is too short, a notice of our own under the field (in your language) replaces the browser one.

### Canvas editor and overlays
- Layers move with the arrow keys (10 at a time with Shift) and snap to alignment guides while dragging.
- New **Goals** category, with the follower goal (TikTok only).
- **Test** now shows alerts on the canvas, not just the sound.
- .epik designs are selected by the size of what they actually draw.
- Keyboard shortcuts for switching scenes respond more reliably.
- Closing the app no longer blanks the overlay open in OBS or leaves it on an error page.
- Hiding, removing or reordering a layer no longer reloads the others in OBS.
- Exporting a scene includes its GIFs and sounds, and an imported scene gets its OBS link right away.
- Fixes for undo, reset, delete and moving layers, and for closing the editor.

## [1.13.0] — 2026-12-15

### Winter Season
- New winter season, active from December 1 to January 15: a button in the title bar, a welcome announcement and its own event window.
- **Mission Pass**: 9 missions that earn coins: follow TikLiveTTS on TikTok, subscribe on YouTube, join Discord, stream for 4 and 8 hours, use 3 different skins, stream to several platforms at once, have the TTS read 100 chat messages and play 15 songs requested by chat.
- Following on TikTok is really verified in a window inside the app, even if you didn’t follow us yet. YouTube and Discord open in your browser and count when you press the button.
- **Lucky Drop**, **Mystery Ball** and **Shop** with the gingerbread collection: Snow globe, Light tree, Gingerbread chat and Gingerbread cassette.
- **Coin Bank**: buy coins with Polar. Your balance and purchases are tied to your account.

### Overlay settings
- Each overlay’s settings now live in 5 accordions: General, Appearance, Animations, Position and Advanced.
- New **Basic / Advanced** mode in every overlay.
- The unified **canvas editor** is now available to everyone.

### Voice settings
- Reorganized into 5 tabs: Voice, Alerts and phrases, Filters, Shortcuts and Donations.
- New design for the **Language filters**.

### Store, chat and plans
- **Browser** as a store plugin you can add to the sidebar, and a Browser button in the live chat quick actions.
- Redesigned subscriptions modal and chat Pro banner.

### Connection and account
- TikTok: if you type a display name instead of the @username, the app rejects it and tells you; a channel that isn’t live is reported as such; it retries on its own if the first connection drops.
- Kick: linking now asks for the channel read permission that was missing.
- No more phantom sign-outs, and there is now a limit on sign-in attempts.
- The welcome tutorial starts after you sign in or sign up.
- If an update is interrupted, the app recreates the missing shortcuts on its own.

### One OBS link for all your scenes
- **Copy link for OBS** now lets you choose between **“All my scenes in one source”** (recommended), which shows the active scene and switches with a keyboard shortcut without touching OBS, and **“This scene only”**.
- Give each scene a keyboard shortcut by right-clicking it. The first time you copy the link a step-by-step guide appears, and you can replay it with **“Watch tutorial”**.
- Saved shortcuts are ready every time you open the app, without entering the editor, and they accept several modifier keys (for example **Ctrl+Shift+1**).

### Transitions between scenes
- New **“Scene transitions”** accordion in the editor, with 56 transitions: slides, zoom, spins, wipes, 34 OBS-style ones (Clock, Watercolor, Zigzag…), **fade to color** and **stinger** with an image or video.
- Adjust the duration, the color and **reverse animation**, and see the **preview** in a floating card next to the accordion.
- Pick the stinger from your **Media** library (or upload it right there) or use a video URL.

### Scenes and editor
- Each scene keeps its own layout. Export scenes to one file (or one per scene) and import them into another account.
- An overlay placed over a full-screen photo or video can now be selected and moved, and dragging no longer lags.
- **Cover canvas** fits a GIF or an image to the whole canvas, and the overall size no longer has a cap.
- Customizable **keyboard and mouse overlay**: add or remove keys (up to 20), change their width, use presets (WASD, MOBA, FPS…) or save your own, and put the mouse on the left.

### Fixes
- The Polar payment window closes by itself when it finishes.
- The Lucky Drop shows the wallpaper you won.
- Google’s confirmation page no longer promises to close by itself.
- The TikTok **share** alert now shows the profile picture.
- Shortcuts with **Shift + number** (Shift+1) can now be assigned, and a rejected shortcut change no longer leaves the scene without a shortcut.
- Fixed texts that showed “?” in several languages.

### Videos de YouTube
- [Watch the update video](https://youtu.be/ghTy9olrfiw)

## [1.12.0] — 2026-10-21

### Sign-in and sign-up
- Redesigned sign-in screen, with a background image and new copy.
- **Sign in**: continue with Google in one click, or choose **“Email”** to use your email and password on the same card.
- **Create account**: sign-up is Google-only and asks for a **unique nickname**, your creator name, that nobody else can use.

### “My account” window
- Clicking your email or **My account** in the account menu now opens its own window with a side menu, instead of switching screens.
- **Profile**: change your photo and banner, edit your nickname with one click, link Google, sign out or delete your account, all in one place.
- **Billing**: your plan and renewal date, your payment method, your invoice history with PDF download and the option to cancel your plan, all on one screen.
- **Accessibility**: text size (Normal, Medium, Large, Extra large), reduce motion in overlays, slow TTS voice and high contrast. Changes apply instantly.
- **Help** takes you straight to our Discord.
- The window adapts to the app size, grows when maximized and doesn’t cover the window buttons.

### Changes
- Accessibility settings move from Advanced settings to **My account → Accessibility**.

## [1.11.2] — 2026-10-09

### Chat moderation
- New **Rust Chat Guard** engine, on by default in observe mode (it doesn't block anything, it only logs what it would have filtered).
- New **«Chat moderation»** block in Settings: level, languages, allowed words, blocked words and engine status.
- The filter's languages **follow the TTS voice language** automatically.
- **Blocked messages** popup from the queue badge (blocked, words and TTS queue).
- Unified blocked-words management, **saved per account** (migrates on its own from the old format).
- The filter respects the guard's verdicts, and moderation actions are saved instantly.
- New **nonsense-text filter** (random keyboard mashing like «asdfghjkl;»): if someone sends several in a row, the message shows in chat but isn't read aloud. It's on by default and you can switch it to «Only warn» or «Off» in Settings > «Chat moderation». It never mutes anyone: that's your call. Messages with real words, laughter (`jajaja`, `wkwkwk`, `ㅋㅋㅋ`), emotes or links are not flagged.
- In the blocked messages popup, nonsense-text messages have a **«Mute user»** button in case you want to cut off the spammer.
- **Import blocked words** from a `.json` file, with a 3-step wizard: «Format» (example ready to copy), «Import» (drag or choose the file) and «Confirm» (how many are new, plus a preview). The words are added to your current list, not replacing it.

### OBS overlays
- New **TikTok viewers overlay** with customization, preview and a test button.
- Chat, Top Likers and **Top Donors** with full settings from «Customize»; avatars, roles (moderator/subscriber) and a ring with a platform bubble on the avatar.
- **Preview with sample data** without being connected (chat with all 4 platforms, pinned alerts).
- Simplified Follow/Share alerts and an accent color in Top Likers. The custom background is removed.

### Channels
- **TikTok with a persistent session per account**: log in/out inside «Add channel», expired-session notice and a tutorial explaining the login.
- Much more stable reconnection: recovers when the room changes, watches two signals so quiet lives don't trigger reconnects, and retries Twitch and YouTube after silences.
- Channel connection retries are kept between attempts.
- Faster startup (the TikTok client only loads when it's used).

### Account and plans
- **Delete account** button in your profile, with password and confirmation by typing the word.
- **Monthly / yearly** toggle and interval change from your account; the plans popup and checkout open on monthly.
- Pro upgrade banner under the «Reading» bar (Free plan only), rotating banner in chat and a discount code modal.
- Redesigned **donation** and **Pro cancellation** modals; demo videos for Pro features; **Clips** becomes a Pro feature with its own demo.
- The upgrade button opens the plan comparison; the popup no longer appears at startup.
- Paywall for the mobile panel, and a mobile panel with a Pro badge and account menu.

### Legal and privacy
- **Terms and Privacy Policy v2.1** (with English translation).
- The installer asks you to accept them on every install and update; without accepting them, no telemetry, analytics or error reporting starts.
- The terms are shown when you sign up.

### Interface
- **Voice & audio** redesigned into 3 cards that adapt to the window width.
- **Keyboard shortcuts in tabs**: TTS and chat, Music and General.
- SVG icons instead of symbols in Settings, press feedback and Channels with unified styles.
- Event effects and a failed-connection notice.
- What's new with an embedded YouTube video.
- Simpler **MCP** agent connection (clearer snippets).
- You can now close the window without shutting the app down. If you turn on **Minimize to tray on close** in Settings, pressing the X hides TikLiveTTS in the system tray (next to the clock) and it keeps reading the chat. To close it completely, right-click its icon and choose **Exit**. It's off by default, so the X keeps closing the app like before until you turn it on.
- New **Open when Windows starts** option: TikLiveTTS launches on its own when you turn on your PC, so it's ready when you start your live.

### Fixes
- Queue badge with clear text, repainted when the language loads.
- The Pro banner shows again every time the app opens.
- Corrupted text (mojibake) fixed in all 10 languages, and new keys translated.
- The channels tutorial pointed at a hidden element; the TikTok login didn't disappear after signing in.
- Platform chips in the chat overlay showed their checked state wrong.
- Default sidebar on a fresh install (chat, overlays, clips, moderation).
- Soundpad validates the received list better; simulated chat message with a unique id.
- TTS: audio that gets stuck is cut off and text length is limited.
- `--user-data-dir` is respected when given explicitly.
- Several icon, modal and state tweaks across the interface.
- Importing blocked words no longer accepts files with an invalid format: a broken JSON or one that isn't a list of words is rejected with a clear notice, instead of a generic error or filling the list with junk text.
- Smarter TikLiveTTS voice announcements: the first one plays at 15 minutes and the next ones at most every 25 minutes, and only when there are people in your live. If your live is empty, they wait for an audience instead of playing anyway. Before, they could repeat too often or take ages to play. With the Pro plan they don't play.
- The voice no longer reads long numbers in nicknames: `pablito434435433453` is read as «pablito», and accounts without a real name (`user14423423…`, `usuario14423423…`) are read as «user», in the app's language. This applies to chat and to join, follow, gift, like and share announcements. Names with few digits (`lu15`, `pablo2024`) are read as before, and on screen, in OBS and in rankings the nickname is still shown in full.
- Music bot: requesting a song with a YouTube link (`!p https://youtu.be/...`) plays that song again. Before, the link was lost and the bot searched for the word «link», so a different song played. In chat and in the voice the link is still shown as «link».
- Music bot: the YouTube engine now gets fixes the same day they are released, instead of waiting weeks for the next stable version, so requests stop failing much sooner when YouTube changes something. If an engine update was left halfway because music was playing, it finishes applying by itself the next time you open the app.
- Kick: chat connects again. Kick changed the system it uses for its live chat and the app could no longer read it: connecting failed. It now uses Kick's new system, still without needing an account or login, and the connection keeps itself alive for the whole stream.

### Videos de YouTube
- [Watch the what's new video](https://www.youtube.com/watch?v=TNSqxGlOCyE)
