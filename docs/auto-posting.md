# Sketch: automatic posting of highlight reels

Status: design sketch, not built yet.

## Goal

When a reel finishes exporting, Highlighter can post it to social media
without you downloading it and uploading it again by hand. Posting can be
**one tap** (you press *Post*) or **automatic** (it posts on a schedule or as
soon as the reel is ready).

## Start from what Highlighter already is

Highlighter runs on your own computer and promises that *nothing is uploaded
to the internet*. So posting has to be:

- **Off by default.** It only works for accounts you connect yourself.
- **Local.** Login tokens are kept in `data/`, the same way the PIN is.
  There's no Highlighter server and no cloud database.
- **Reviewed first by default.** These are most likely youth matches with
  children on camera. Default to *unlisted/private* where the platform has it,
  and have automatic mode post only reels you've ticked as OK to share.

This means none of the "$20 startup" stack is needed (Vercel, Supabase, Clerk
and so on). The existing Flask app, a background thread and a JSON file are
enough.

## Where each platform lets you post

This is the part that decides what's possible. The platforms only allow
posting through their official APIs, and each has its own limits:

| Platform | Can post via API? | Catch |
|---|---|---|
| **YouTube** | Yes, `videos.insert` (resumable upload) | Until Google audits the app, uploads stay **private**. Free quota is about 6 uploads a day. Easiest one to build first. |
| **Facebook Page** | Yes, Graph API `/{page-id}/videos` | **Pages only.** The API can't post to a personal profile, and the Groups API has been shut down. Needs a Meta developer app. |
| **Instagram** | Yes, Content Publishing API (Reels) | Needs a Business or Creator account linked to a Facebook Page. Reels must be 9:16, so the export needs a vertical crop option. |
| **TikTok** | Yes, Content Posting API | Until TikTok audits the app, posts are **private only**. |
| **WhatsApp** | **No** | There's no API for personal chats, groups or Status. Use the phone's share sheet instead (phase 0). |

## Phases

### Phase 0: "Share" from the phone (no accounts, smallest change)

When a reel is ready, the phone page shows **Share…**. This opens Android's
share sheet (`navigator.share({files: [reel]})`), so the reel goes straight to
WhatsApp, Facebook, Instagram and so on, using the apps already signed in on
the phone.

- Catch: browsers only allow `navigator.share` on HTTPS pages, and the phone
  currently opens `http://192.168.x.x:5000`. So this needs either a local
  HTTPS certificate or a fallback to the current *Save to phone*, then share
  from the gallery.
- No posting, so no tokens to look after. This covers most of what people
  actually want.

### Phase 1: post queue + YouTube

New module `highlighter/posting.py`:

```
posting.py
  class Destination          # one connected account
  class PostJob              # one reel going to one destination
  connect_youtube()          # OAuth with a redirect to http://localhost:5000
  upload_youtube(job)        # resumable upload, resumes after a crash
  poster_thread()            # loop: take due jobs, upload, record result
```

State is kept in two JSON files, like the existing `meta.json` and `clips.json`:

```jsonc
// data/destinations.json  (tokens: readable only by this user)
[{ "id": "yt-1", "platform": "youtube", "name": "Club channel",
   "refresh_token": "…", "default_privacy": "unlisted" }]

// data/posts.json
[{ "id": "p-8f2c", "reel": "exports/reel-2026-12-14.mp4",
   "destination": "yt-1",
   "title": "U12s v Rovers: 3 goals, 5 saves",   // made from the clip tags
   "post_at": "2026-12-14T18:00:00",              // null = now
   "status": "queued|uploading|posted|failed",
   "progress": 0.4, "url": null, "error": null }]
```

New API endpoints in `app.py`:

| Endpoint | Purpose |
|---|---|
| `GET  /api/destinations` | List connected accounts (never return tokens) |
| `GET  /connect/<platform>` → `/oauth/callback` | Connect an account (computer only, not phone) |
| `DELETE /api/destinations/<id>` | Disconnect |
| `POST /api/posts` | `{reel, destination, title, post_at}` → queue it |
| `GET  /api/posts` | Status for the UI (progress bar, link once posted) |
| `DELETE /api/posts/<id>` | Cancel a queued post |

UI: the export-finished panel gets a **Post to…** button. The button lets you
pick an account, edit the suggested title, and choose *now* or a time.

Rules:
- Connecting accounts is allowed **only from the computer** (`is_local()`),
  never from a phone on the Wi-Fi.
- The scheduler only runs while Highlighter is open. If the computer is off
  at the scheduled time, the post goes out when Highlighter next starts, and
  the UI says so.

### Phase 2: Facebook Page + Instagram

- One Meta developer app covers both. It needs the `pages_manage_posts`
  permission (Page) and `instagram_content_publish` (Instagram).
- Add a **9:16 vertical** option to `export.py`, cropped around the goal
  mouth. Instagram Reels and TikTok need this.
- Instagram publishing is two steps: create a media container, then publish
  it once Instagram has processed the video.

### Phase 3: automatic mode

Per destination, an optional rule:

```jsonc
{ "auto": true,
  "when": "after_export",        // or "daily_at": "19:00"
  "only_tags": ["goal", "save"], // only reels that contain these
  "privacy": "unlisted" }
```

When `run_export` finishes, it calls `posting.on_reel_ready(path, clips)`.
That function checks the rules and queues `PostJob`s. The title and
description come from the tags, for example *"⚽ 3 goals · 🧤 5 saves ·
14 Dec 2026"*.

## Risks and open questions

- **App review:** YouTube, Meta and TikTok all review apps before letting
  them post publicly. For one club's channel, running in "development/testing"
  mode with your own account added as a tester is usually enough.
- **Large files:** reels are small (tens of MB), but always upload the reel,
  never the original video.
- **Token safety:** a leaked `destinations.json` lets someone post as you.
  Option: store tokens in the OS keychain (`keyring` package) instead.
- **Consent:** whose videos are these, and who agreed to them going online?
  That's worth deciding before turning on automatic mode.

## Suggested order

1. Phase 0 (Share button). Biggest win for the least work.
2. Phase 1 with YouTube, unlisted. Proves the queue/token/upload design.
3. Vertical export, then Facebook Page and Instagram.
4. Automatic rules last, once the manual path is trusted.
