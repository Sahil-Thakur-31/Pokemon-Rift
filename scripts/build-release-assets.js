// Minifies the game's JS for the hardened "share" release build only.
// Run AFTER `npx cap sync android` (which copies public/ into android/app/src/main/assets/public verbatim).
// This then overwrites just the .js files in that android copy with minified versions, so the
// shared APK's assets are much harder to read. The dev source in public/ is never touched.
//
// toplevel mangling is OFF on purpose: these are classic <script> files sharing one global scope
// (no bundler/modules), so a name declared at the top level of one file is read by other files.
// Renaming those would break cross-file calls. Only names local to a function/block are mangled.
const fs = require('fs'), path = require('path');
const { minify } = require('terser');

const root = path.join(__dirname, '..');
const htmlSrc = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const assetsDir = path.join(root, 'android/app/src/main/assets/public');

async function main() {
  const files = [...htmlSrc.matchAll(/<script src="([^"]+\.js)"><\/script>/g)].map(m => m[1]);
  if (!files.length) throw new Error('No <script src> files found in index.html');
  let totalBefore = 0, totalAfter = 0;
  for (const rel of files) {
    const srcPath = path.join(assetsDir, rel);
    const code = fs.readFileSync(srcPath, 'utf8');
    const out = await minify(code, {
      compress: { passes: 2 },
      mangle: { toplevel: false },
      format: { comments: false },
    });
    if (out.error) throw out.error;
    fs.writeFileSync(srcPath, out.code, 'utf8');
    totalBefore += code.length;
    totalAfter += out.code.length;
    console.log(`${rel}: ${code.length} -> ${out.code.length} bytes`);
  }
  console.log(`Total: ${totalBefore} -> ${totalAfter} bytes (${(100 - totalAfter / totalBefore * 100).toFixed(1)}% smaller)`);
}
main().catch(e => { console.error(e); process.exit(1); });
