<div align="center">

<img src="public/icon.svg" alt="Drift Music logo" width="120">

# Drift Music

**Music that didn't exist until you pressed play.**

An original composition, written live on your device from its own randomness,<br>
mathematics and probability. No AI.

### [▶ Listen now at music.ujjawalsaini.com](https://music.ujjawalsaini.com)

[Install it on Android and play offline](#install-it-on-android-and-play-offline)

</div>

Press play and Drift Music starts writing: a chord, a rhythm, a melody, a player's touch, bar after
bar, for as long as you listen. There are no songs inside. Only short recordings of single
instrument notes are downloaded; your own device works out the music as you hear it.

![Drift Music playing solo piano](docs/screenshot.png)

## The idea

Music for long hours of work has two problems. Playlists loop until you notice them, and
AI-generated music needs huge models trained on other people's recordings.

Drift Music takes a third way. How people write, play and hear music has been measured for decades:
which notes follow which, how far a pianist slows at the end of a phrase, how late a jazz soloist
lands on the beat. This project turns those findings into small, readable rules, and lets seeded
random numbers choose between the possibilities.

- **No AI model** composes or plays anything. No training data, no server, no account.
- **It does not loop.** In simulated 8-hour sessions, no four-bar passage or whole track came back.
- **It is repeatable.** The same style, seed and intensity always write the same music, so you can share a tune as a link.
- **It is light.** The composer is about 40 kB compressed and writes a bar in well under a millisecond.

## How it makes music

```mermaid
flowchart LR
  A[Random seed] --> B[Form and chords] --> C[Rhythm and melody] --> D[Accompaniment] --> E[Human touch] --> F[Real instruments]
  G["1/f noise: slow drift of mood"] --> B
  G --> C
```

| Step | The mathematics behind it |
|---|---|
| **Mood** | 1/f "pink" noise drifts energy, density and register: small changes often, big ones rarely |
| **Form** | A grammar grows sections from phrases, and phrases from one-bar ideas. Themes return now and then |
| **Chords** | Weighted probabilities choose the next chord (a Markov chain); voice leading joins them smoothly |
| **Rhythm** | Euclid's algorithm spreads notes evenly; a syncopation score rejects rhythms too plain or too busy |
| **Melody** | Each possible note gets a probability, and the likeliest wins, with a little chance added |
| **Touch** | Phrases breathe in tempo and loudness. Each player sits slightly before or behind the beat |
| **Sound** | Recorded instruments, retuned by 2<sup>n/12</sup>, in a computed room where the piano's strings ring along |

The heart of it is the melody. A note *n* is likely when it is near the middle of the tune's range
*c*, near the previous note *p*, and common in the key:

$$P(n) \propto e^{-\frac{(n-c)^2}{2 \cdot 29}} \cdot e^{-\frac{(n-p)^2}{2 \cdot 7.2}} \cdot K(n)$$

The numbers 29, 7.2 and *K* were measured by David Temperley on more than six thousand folk songs.

### Watch it think

Open **Live score** while a tune plays to see the notes arrive and read the actual rules, formulas
and probabilities behind the bar you are hearing.

![The Live score explaining a jazz tune](docs/live-score.png)

## What you can play

| | |
|---|---|
| **Calm** | Ambient, Sleep, Deep focus, Music box, Meditation |
| **Piano** | Solo piano, Nocturne, Sonata, Piano journey, Waltz, Electric piano |
| **Beats** | Lofi, Jazz trio, Synthwave, Chiptune |
| **Strings and winds** | Strings and violin, Acoustic guitar, Cello, Chamber orchestra |
| **World** | Indian classical, with real raga rules |

You can pause a tune and carry on with it later, or stop and get a new one.
**Shuffle** (in the top bar) plays a different style for each new tune, from the groups and styles you tick:
all the piano ones, everything except World, or just Waltz and Solo piano.

You also get three intensities, automatic tune changes, a mixer for every instrument, rain, vinyl,
waves, wind, fire and birdsong (computed too, not recorded), a sleep timer, a Pomodoro timer, and favourites.

## Install it on Android, and play offline

There are three ways. The two app downloads have every sound inside and never use the internet.

### From F-Droid

<a href="https://fdroid.ujjawalsaini.com/"><img src="docs/badge_fdroid.png" alt="Get it on F-Droid" height="71"></a>

Drift Music is in its own F-Droid repository. In F-Droid, add a repository, then scan this code or
paste the address:

<img src="docs/fdroid-qr.png" alt="QR code of the F-Droid repository address" width="220">

```
https://fdroid.ujjawalsaini.com/fdroid/repo?fingerprint=480B2F98C3E21DAE79925CE7D3271B26B9A2DC50C6D9E6E2DEE7D3425ADFEE2E
```

Then refresh, search for **Drift Music** and install it. F-Droid offers you each new version.

### From GitHub, with Obtainium

<a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/spignelon/driftmusic"><img src="docs/badge_obtainium.png" alt="Get it on Obtainium" height="48"></a>

With [Obtainium](https://github.com/ImranR98/Obtainium) installed, tap the badge, or choose **Add App**
and paste `https://github.com/spignelon/driftmusic`. It keeps the app up to date. You can also download
the APK from [Releases](https://github.com/spignelon/driftmusic/releases/latest) and open it on your phone.

### From the browser, with no app store

**Install the web app**

1. Open [music.ujjawalsaini.com](https://music.ujjawalsaini.com) in Chrome.
2. Tap the **⋮** menu, then **Add to Home screen** (some versions say **Install app**).
3. Tap **Install**, and open Drift Music from its new icon.

**Save all the sounds**, for flights, trains and anywhere without internet

1. In the app, tap the gear icon to open **Settings**.
2. Tap **Download for offline** (about 25 MB).
3. Wait for **✓ Every style is saved**. All 20 styles now play without internet.

If the download is cut off, it carries on by itself the next time you open the app online. The web
app updates itself when it is open and online, and saves the sounds an update adds.

On a computer, Chrome and Edge offer to install it from the address bar, and the same download
button is under **Settings**.

### Good to know

- **Screen off:** the music keeps playing, with pause and next tune on the lock screen.
- **The app and the web app are separate:** favourites saved in one don't appear in the other.
- **The app needs** Android 8 or newer, with an up-to-date Android System WebView.
- **If the music stops in the background:** some phones close background apps strictly. In Android's
  settings, set the battery use of Drift Music (or Chrome, for the web app) to **Unrestricted**.

## The research behind it

The rules come from published work on melody, swing, groove, piano performance and repetition.
**[REFERENCES.md](REFERENCES.md)** lists every source, what was taken from it, where it is in the
code, and how much of it was read.

## Run it yourself

Needs [Node.js](https://nodejs.org/) 22.12 or newer.

```sh
npm install
npm run dev     # opens on http://localhost:5173
npm test        # checks the composer
```

`npm run build` makes a static site in `dist/` that any web host can serve. For Cloudflare Workers,
run `npx wrangler login`, then `npm run deploy`.

The composer is in [`src/engine/`](src/engine/), in plain JavaScript. The interface is Svelte.
The Android app in [`android/`](android/) is a small shell around the same code.
To add a style or an instrument, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

The code is under the [GNU GPL v3](LICENSE). The recordings keep their own licences: CC BY 3.0 for
the grand and electric pianos, CC0 for the rest. See [public/CREDITS.md](public/CREDITS.md).
