'use strict';
// The iPhone project, as far as it can be checked without a Mac: every file is part of the Xcode project, the page and the Swift
// code agree on names, and the version is the same as Android's. It does not compile the Swift code.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app='ios/App/App/';
const project=read('ios/App/App.xcodeproj/project.pbxproj'),plist=read(app+'Info.plist'),plugin=read(app+'NearbyPlugin.swift');

// 1. Each Swift file is listed, grouped and compiled, and every id in the project is used the way it was defined.
const swift=fs.readdirSync(path.join(root,app)).filter(f=>f.endsWith('.swift'));assert.ok(swift.length>=5);
for(const f of swift){const ref=project.match(new RegExp(`(\\w{24}) /\\* ${f} \\*/ = \\{isa = PBXFileReference`))?.[1];assert.ok(ref,f+' is in the project');
 const built=project.match(new RegExp(`(\\w{24}) /\\* ${f} in Sources \\*/ = \\{isa = PBXBuildFile; fileRef = ${ref} `))?.[1];assert.ok(built,f+' is built');
 assert.ok(project.includes(`\t\t\t\t${ref} /* ${f} */,\n`),f+' is in the folder list');assert.ok(project.includes(`\t\t\t\t${built} /* ${f} in Sources */,\n`),f+' is compiled')}
const ids=[...project.matchAll(/^\t\t(\w{24})(?: \/\*.*?\*\/)? = \{/gm)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length,'no id twice');
assert.equal(project.split('{').length,project.split('}').length);assert.equal(project.split('(').length,project.split(')').length);

// 2. Every function the page may call exists in Swift and is announced to the page, and the other way round.
const listed=[...plugin.matchAll(/CAPPluginMethod\(name: "(\w+)"/g)].map(m=>m[1]).sort(),written=[...plugin.matchAll(/@objc func (\w+)\(_ call: CAPPluginCall\)/g)].map(m=>m[1]).sort();
assert.deepEqual(listed,written);assert.deepEqual(listed,['buzz','saveFile','scanCode','send','start','sweep']);
const java=[...read('android/app/src/main/java/com/pokemonrift/game/NearbyPlugin.java').matchAll(/@PluginMethod\s+public (?:synchronized )?void (\w+)\(/g)].map(m=>m[1]);
assert.equal(java.length,3);for(const m of java)assert.ok(listed.includes(m),'Android has '+m);
assert.match(plugin,/jsName = "Nearby"/);assert.match(read(app+'LanSocket.swift'),/port: UInt16 = 47777/);
for(const code of['LOCAL_NETWORK','DENIED'])assert.ok((plugin+read(app+'LanSocket.swift')).includes(`"${code}"`)&&(read('public/js/online.js')+read('public/js/qr.js')).includes(`'${code}'`),code);
assert.match(read(app+'Base.lproj/Main.storyboard'),/customClass="RiftViewController" customModule="App"/);assert.match(read(app+'RiftViewController.swift'),/registerPluginInstance\(NearbyPlugin\(\)\)/);

// 3. iOS closes an app that uses the camera or the network without saying why.
for(const k of['NSCameraUsageDescription','NSLocalNetworkUsageDescription'])assert.match(plist,new RegExp(`<key>${k}</key>\\s*<string>[^<]{10,}</string>`));
assert.equal(plist.split('<dict>').length,plist.split('</dict>').length);assert.equal((plist.match(/<key>/g)||[]).length,new Set(plist.match(/<key>[^<]+/g)).size,'no key twice');

// 4. One version everywhere.
const gradle=read('android/app/build.gradle'),name=gradle.match(/versionName "([^"]+)"/)[1],code=gradle.match(/versionCode (\d+)/)[1];
assert.deepEqual([...new Set(project.match(/MARKETING_VERSION = [^;]+/g))],['MARKETING_VERSION = '+name]);assert.deepEqual([...new Set(project.match(/CURRENT_PROJECT_VERSION = [^;]+/g))],['CURRENT_PROJECT_VERSION = '+code]);
assert.ok(read('public/index.html').includes(`v${name}<`));

// 5. The app icon: 1024 by 1024, without transparency.
const icon=fs.readFileSync(path.join(root,app,'Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'));assert.deepEqual([icon.readUInt32BE(16),icon.readUInt32BE(20),icon[25]],[1024,1024,2]);
// 6. The styles stay within what the oldest supported iPhone system (16.4) can draw.
assert.doesNotMatch(read('public/css/app.css'),/light-dark\(/);
console.log('iPhone project: 6 checks passed (the Swift code itself is only compiled on a Mac)');
