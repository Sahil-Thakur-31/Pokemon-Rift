# Pokémon Rift

Turn-based Pokémon battles on a battlefield that changes every few turns. Play the computer, or friends on the same Wi-Fi.
The game works offline; there is no sign-in and nothing to host.

| Part | Where | What it does |
|---|---|---|
| Game | `public/` | `index.html` is the page shell. Code is in `js/`, styles in `css/app.css`, game data in `pokemon.js`, `pokedex.js` and `levelup.js`, pictures in `art/`. |
| Android app | `android/` | Capacitor wrapper around `public/`, plus a small plugin (`NearbyPlugin.java`) that finds other phones on the Wi-Fi and saves backup files. |
| iPhone app | `ios/` | The same wrapper for iOS 16.4 and later. `NearbyPlugin.swift` does what the Java one does, plus vibration and the QR camera. |
| Local server | `server/server.js` | Serves the game to a browser and lets browsers find players nearby (`/nearby`). |

The scripts in `public/js` are plain `<script>` files that share one scope, in the order `index.html` lists them. A new file has to
be added to `index.html` and to the list in `sw.js`.

## What's in the game

- **Battle**: single, double and triple, 1 to 6 Pokémon a side, Easy, Normal and Hard. On Hard the rival thinks a turn ahead and
  doesn't announce its move (Rules → Advanced rules → "Announce on Hard too" changes that).
- **Rivals**: six trainers with their own plan, who remember how you play. Ghosts copy friends you have battled.
- **Rift Run**: seven battles in a row; what faints is gone. **Rift Tower**: an endless climb where nothing heals between floors.
- **Daily Rift**: one puzzle a day, the same for everyone. **Rift Quiz**: guess the Pokémon.
- **Draft**: ban and pick from a shared pool. **Rift Cup**: a knockout cup for 2 to 8 players on the same Wi-Fi.
- **Replays and coach**: watch any saved battle again, take over from any turn, and see what you could have done better.
- **Badges** for goals in every mode; many unlock a trainer title.
- **Pokédex, type dictionary and team coverage**.
- **Damage calculator, speed list and battle guide** (More): the calculator uses the battle engine itself. Teams go in and out as
  Pokémon Showdown text (Team → Share, and My teams → Add from code).

It uses its own rules engine, written to follow the Generation 9 rules, with 78 held items. Some rare interactions can still
differ from the console games.

## Playing with friends

Everyone joins the same Wi-Fi (or one phone's hotspot) and opens **Friends**. Phones find each other on their own. The challenger's
rules count for both. Both need the same version of the game.

- Each turn has a time limit. If the other player leaves or stops choosing, **Claim the win** appears.
- If the app closes during a battle, open it again within three hours and choose **Rejoin**.
- **Official stats only** (Rules → Advanced rules) ignores base stats and types changed in the team builder.

In a browser, players find each other through the local server. Two tabs count as two players, which is handy for trying things out.

## Saves and backup

Teams, records and progress are kept only on the device. **More → Settings → Save a backup** writes them to one file, and
**Restore a backup** reads it on another phone. Restoring replaces what is there. The new phone keeps its own player id.

## Run in a browser

Needs Node 22.13 or newer.

```powershell
npm install
npm start
```

Open http://localhost:8080. The server also prints a `Same Wi-Fi` address that phones and other computers can open.

The server stores nothing. A `data/` folder left from an older version (it had accounts) is not used any more; never commit or publish it.

## Tests

```powershell
npm test
```

This runs everything side by side in about half a minute. Add names to run only some: `npm test ai modes`.

| Name | Checks |
|---|---|
| `pokemon`, `moves`, `items` | Data, battle rules, special moves, held items |
| `ai` | The computer trainer's choices, its items, the "Official stats" rule |
| `modes`, `tower` | Rift Run, Daily Rift, Draft, Rift Cup, replays, Rift Tower |
| `online` | Battles between two players: lost packets, rejoining, claiming a win |
| `tools` | The damage calculator against real turns, the speed list, Showdown text, the battle guide |
| `settings` | Badges, titles, backup and restore, first-time guide |
| `server` | The local server |
| `ios` | The iPhone project's files, names, permissions and version. It can't compile the Swift code; only a Mac can |

When the battle rules, or the rules sent with a challenge, change, raise the number in `BATTLE_VERSION` (`public/js/data.js`). Phones with different
numbers don't battle each other. `RECORD_OK` next to it lists the versions whose saved battles still play back the same.

## Build the Android app

Needs JDK 17 and the Android SDK (platform 35). `android/local.properties` points to the SDK.

```powershell
npm install
npm run android:apk
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. For a new version, raise `versionCode` and `versionName` in
`android/app/build.gradle`, the version in `public/index.html`, and `CACHE` in `public/sw.js`.

Release builds are signed with `android/keystore/`, which is deliberately not in git. **Keep a copy of that folder somewhere else.** Without it,
an installed release can never be updated.

Google Play asks for Android 16 (API level 36) for new apps and updates since 31 August 2026. The project targets 35. Moving to 36 needs SDK
platform 36 and a newer Android Gradle Plugin (8.9 or later).

## Build the iPhone app

This needs a Mac with Xcode 16 and CocoaPods. Windows can't build it.

```sh
npm install
npm run ios:sync
open ios/App/App.xcworkspace
```

In Xcode, choose the App target → Signing & Capabilities → your team, connect the iPhone and press Run. With a free Apple ID the app
stops opening after 7 days until it is installed again. The paid Apple Developer Program lasts a year.

Without a Mac: `.github/workflows/ios.yml` builds the app on a GitHub Mac when someone starts it by hand (Actions → iPhone app). It gives
an unsigned `.ipa`, which has to be signed with an Apple ID before it can be installed. Use a private repository; see Rights below.

For a new version, raise `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` in `ios/App/App.xcodeproj/project.pbxproj` along with Android's.

How the iPhone finds other players: iOS only lets an app send to the whole Wi-Fi at once with a permission Apple gives to paid accounts on
request. The game does without it. It sends a tiny packet to each address on the network, and a phone that hears it answers directly. On
very large networks it only tries the 254 addresses closest to its own. The player has to allow Local Network when iOS asks.

## Updating the Pokémon data

`public/pokemon.js`, `public/pokedex.js` and `public/art/` are made from a data pack that is not in the project:

```powershell
npm run pokemon:import -- "C:\path\to\pokemon-data"
npm run pokemon:extras -- "C:\path\to\pokemon-data"
node scripts/hd-art.js
node scripts/hd-back.js
npm test
```

`hd-art.js` and `hd-back.js` shrink pictures in a browser: open the address they print and leave the page open until it finishes.
`npm run icons` redraws the app icons.

## Rights

Pokémon names, characters and artwork belong to Nintendo, Creatures Inc. and GAME FREAK inc. This is an unofficial fan project, not
connected to or approved by them. It is fine to keep for yourself, but publishing it (an app store, a public website) could lead to a takedown.
A public version would need original creatures, names and pictures.
