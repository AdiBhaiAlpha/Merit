// Exports the complete Next.js website into ./out for bundling inside the Android APK.
// Keeps normal SSR/Vercel files (app/api, proxy.js) untouched by restoring them in finally.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const stashDir = path.join(root, '.export-stash');
const moved = [];
const created = [];

function moveAside(rel) {
  const src = path.join(root, rel);
  if (!fs.existsSync(src)) return;
  const dst = path.join(stashDir, rel.replace(/[\\/]/g, '__'));
  fs.mkdirSync(stashDir, { recursive: true });
  fs.renameSync(src, dst);
  moved.push([dst, src]);
}

function addStaticLayout(relDir, paramName) {
  const file = path.join(root, relDir, 'layout.jsx');
  if (fs.existsSync(file)) return;
  const content = `export function generateStaticParams() { return [{ ${paramName}: '_' }]; }\nexport default function StaticRouteLayout({ children }) { return children; }\n`;
  fs.writeFileSync(file, content, 'utf8');
  created.push(file);
}

try {
  moveAside('app/api');
  moveAside('proxy.js');
  addStaticLayout('app/post/[id]', 'id');
  addStaticLayout('app/profile/[username]', 'username');
  addStaticLayout('app/messages/[id]', 'id');
  addStaticLayout('app/legal/[doc]', 'doc');
  addStaticLayout('app/marketplace/[id]', 'id');

  // Clear stale .next/types from dynamic routes before export
  fs.rmSync(path.join(root, 'out'), { recursive: true, force: true });
  fs.rmSync(path.join(root, '.next/types'), { recursive: true, force: true });

  const env = { ...process.env, NEXT_EXPORT: '1' };
  const res = spawnSync('npx', ['next', 'build'], { stdio: 'inherit', env, shell: process.platform === 'win32' });
  if (res.status !== 0) {
    process.exitCode = res.status || 1;
  } else {
    // APK binaries must never be bundled into the Android app itself. They exceed
    // Vercel's per-file deployment limit and are distributed from external storage.
    const exportedDownloads = path.join(root, 'out', 'downloads');
    if (fs.existsSync(exportedDownloads)) {
      for (const file of fs.readdirSync(exportedDownloads)) {
        if (file.toLowerCase().endsWith('.apk')) {
          fs.rmSync(path.join(exportedDownloads, file), { force: true });
        }
      }
    }

    // Also copy dynamic shell pages to clean fallback names so SPA routing is instant.
    const copies = [
      ['out/post/_/index.html', 'out/post/index.html'],
      ['out/profile/_/index.html', 'out/profile-shell.html'],
      ['out/messages/_/index.html', 'out/messages-shell.html'],
    ];
    for (const [srcRel, dstRel] of copies) {
      const src = path.join(root, srcRel);
      const dst = path.join(root, dstRel);
      if (fs.existsSync(src)) {
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(src, dst);
      }
    }
    console.log('✓ Static export ready at ./out');
  }
} finally {
  for (const file of created) {
    try { fs.unlinkSync(file); } catch {}
  }
  for (const [dst, src] of moved.reverse()) {
    try { fs.renameSync(dst, src); } catch {}
  }
  try { fs.rmSync(stashDir, { recursive: true, force: true }); } catch {}
}
