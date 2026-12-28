# Pokémon Rift

Turn-based 6v6 creature battles with a battlefield that changes every few turns.
Play the computer rival, or battle friends online with a room code.

The project has three parts:

| Part | Where | What it does |
|---|---|---|
| Game | `public/` | `index.html` is the page shell. Code is in `js/` (data, engine, ui, online, main, loaded in that order), styles in `css/app.css`, game data in `pokemon.js` and Pokémon pictures in `art/`. Works offline. |
| Battle server | `server/server.js` | Serves the web app and relays online rooms over WebSocket (`/ws`). |
| Android app | `android/` | Capacitor wrapper that turns `public/` into an APK. |

Online battles still use a shared random seed. The server now stores trainer accounts, teams, rules and mutual friendships in SQLite.

## Trainer accounts and friends

Run with Node 22.13 or newer. The server uses built-in SQLite. Start the server with npm start and open http://localhost:8080. The Windows shortcut in the output folder starts a loopback-only server on this PC. Leave it running while you play.

1. Choose Sign in → Create account. Enter a unique username and a password of 10–128 characters. Keep “Use my current team and rules” selected to copy your guest team. Guest startup always uses the preset even if an older local save exists. Old local friend codes must be exchanged again.
2. Signed-in changes to your six slots and rules save automatically. Check the save indicator before closing. Unsaved offline edits are held in memory until reconnect. A conflicting version prompts you to choose which save to keep. Guest edits are temporary.
3. In Online & friends, share your six-character trainer code. Send a request, then the recipient can accept or decline. Accepted friends can challenge each other. Removing a friend removes the connection on both sides.
4. Sign out from your username in the navigation before handing the device to someone else. Sessions use tab storage and expire after seven days at most. There is no password recovery service.

### Server and data

Your accounts exist on this server only. The default database is data/arena.sqlite outside the public folder. Stop the server before copying the entire data directory for a backup. Set ARENA_DATA_DIR to a private persistent directory when hosting. Do not commit, publish or put this directory in public. Passwords use individually salted scrypt hashes. Session tokens are stored as hashes on the server.

Local sign-in works on localhost. Remote account access, including the Android app, needs a trusted HTTPS address with WebSocket support at /ws. Set TLS_CERT_FILE and TLS_KEY_FILE for direct HTTPS, or use a TLS reverse proxy. Set TRUST_PROXY=1 only when a trusted proxy overrides X-Forwarded-Proto and the backend is inaccessible directly. Use HOST=127.0.0.1 for a local proxy or desktop-only server. HTTP over Wi-Fi supports guest room battles only. The APK's localhost refers to the phone, not the PC.

Run npm run accounts:test for temporary database and session tests, npm run pokemon:test for the battle and knockout tests, npm run moves:test for the rules of special moves, and npm run online:test for online battles between two players. None of them modifies real player data.

### Rejoining an online battle

If the app or page closes during an online battle, open it again and choose Rejoin, or type the same room code under Online & friends. The battle continues from the same turn. The save stays on the device for three hours and needs the same game version, server address and account (or guest). Battles also carry on after the server restarts, as long as it keeps the same data directory.

## Pokémon database

Select a Pokémon on Home to edit its slot. Browse Pokédex searches the 1,025 species and 326 alternate forms by name, number, type or generation. Tap a move to search its learnset. Swap slots with Move to, inspect type coverage and undo the last team edit. Default team restores Charizard, Sceptile, Swampert, Electivire, Sylveon and Lucario. Guests always begin with this lineup on launch, reload or sign-out. Guest edits are temporary. Choosing Default team while signed in saves the preset to the current account.

Earlier Pokémon saves use their database IDs. When a pre-Pokémon slot is loaded, it is replaced with the Pokémon for that slot on the default team. No server database rewrite is required. The next signed-in edit stores the converted team.

In a battle, move buttons show type effectiveness against the current opponent under Arena rules. Use the speed control or Skip animation to get to the next decision. Hard mode draws its rival team from stronger Pokémon. Both players need the same version for online play.

The offline web and Android builds include the data in public/pokemon.js and the pictures in public/art/ (the web app downloads each picture only when it is shown). The Pokédex text, shiny pictures (art/s), held-item icons (art/items) and sharp artwork (art/hd) and sharp back views for your own Pokémon in battle (art/hdb) come from the same folder. The Downloads folder is only needed for reimporting. To refresh the pack after editing the database, run the following in the project folder. scripts/hd-art.js and scripts/hd-back.js shrink the pictures in a browser: open http://localhost:8099 (front) or http://localhost:8098 (back) and wait for "Done".

```powershell
npm run pokemon:import -- "C:\Users\CEPL\Downloads\pokemon-data"
npm run pokemon:extras -- "C:\Users\CEPL\Downloads\pokemon-data"
node scripts/hd-art.js
node scripts/hd-back.js
npm run pokemon:test
npm run moves:test
npm run items:test
npm run android:apk
```

The importer uses species and variety rows, artwork, type effectiveness, ability and item records, move IDs, Showdown move definitions and random sets. It merges supported learnsets across games. Forms missing their own learnset inherit the base species pool. Smeargle uses sketchable moves. It never evaluates embedded TypeScript. Use matching builds on both sides for multiplayer.

This is the Pokémon Rift rules engine. It uses simplified effects, pooled learnsets, preset EVs, freely editable stats and nine held items. Alternate forms are selectable directly. Profile-only abilities have no battle effect. Multi-hit attacks combine damage. Signature effects, conditional moves, transformations and eligibility rules can differ from the console games. The importer omits unsupported status and variable-power moves, Z-Moves and Max Moves. Four species have a single supported move. Back views use a mirrored front sprite when unavailable. Credits and source licenses appear at the bottom of the game.

## Run the web app

```powershell
npm install
npm start
```

Open http://localhost:8080. The server also prints a `Same Wi-Fi` address that phones
and other computers on your network can open. The page can be installed as an app
from the browser menu (Install app / Add to Home screen).

In the Android app, type that address under **Online & friends**. Without `http://` or `https://`
in front, the game uses HTTP for this computer and home network addresses, and HTTPS for
everything else. Type `https://` yourself if your home server has a certificate.

## Play over the internet

Friends on other networks need the server on a public address. The project is set up for
[Railway](https://railway.com), and `Dockerfile` works on any host that runs containers.
The host needs:

- Permanent storage mounted at `/data`. Accounts are lost at every restart without it.
- The variable `TRUST_PROXY=1`. Sign-in is refused without it. The host must set `X-Real-IP`
  and `X-Forwarded-Proto` itself.
- One copy of the server only. Rooms are kept in its memory.

`.railwayignore` and `.dockerignore` limit the upload to `server/`, `public/` and the files
needed to build them. Accounts in `data/` on this PC are never uploaded.

Then everyone opens that address in a browser. In the Android app, open
**Online & friends** and enter the same address in **Server address**.
Everyone you play must use the same server.

## Build the Android APK

Needs JDK 17 and the Android SDK (platform 34, build-tools 34). On this PC the SDK is in
`C:\Users\CEPL\Android\Sdk`, and `android/local.properties` already points there. Then:

```powershell
npm install
npm run android:apk
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.
Copy it to a phone and open it to install (allow installs from this source when asked).

After changing anything in `public/`, run `npm run android:sync` (or `android:apk`) again.

## Other scripts

- `npm run icons`: redraws the app icons into `public/` and the Android project.
