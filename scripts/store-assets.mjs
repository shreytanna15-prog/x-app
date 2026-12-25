// Builds Play Store assets: cropped phone screenshots, 512px icon, 1024x500 feature graphic.
// Usage: node scripts/store-assets.mjs [rawDir] [--top=PX] [--bottom=PX]
// --top / --bottom trim the device status bar and navigation bar (in raw pixels).
import { mkdir, readdir, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const outDir = path.join(root, "store-assets");
const shotsOut = path.join(outDir, "screenshots");
const args = process.argv.slice(2);
const rawDir = args.find((a) => !a.startsWith("--")) ?? path.join(os.tmpdir(), "erudite-shots", "raw");
const numArg = (name) => Number(args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? 0);
const trimTop = numArg("top");
const trimBottom = numArg("bottom");

const TARGET_W = 1080;
const MAX_H = TARGET_W * 2; // Play rejects screenshots whose long side exceeds 2x the short side.
const BG = "#FBF7F4";
const INK = "#0B0D10";

async function processScreenshots() {
  await mkdir(shotsOut, { recursive: true });
  const files = (await readdir(rawDir)).filter((f) => f.toLowerCase().endsWith(".png")).sort();

  for (const file of files) {
    const input = path.join(rawDir, file);
    const meta = await sharp(input).metadata();
    const trimmed = await sharp(input)
      .extract({ left: 0, top: trimTop, width: meta.width, height: meta.height - trimTop - trimBottom })
      .resize({ width: TARGET_W })
      .toBuffer({ resolveWithObject: true });
    const excess = Math.max(0, trimmed.info.height - MAX_H);

    await sharp(trimmed.data)
      .extract({ left: 0, top: excess, width: TARGET_W, height: trimmed.info.height - excess })
      .png({ compressionLevel: 9 })
      .toFile(path.join(shotsOut, file));
  }

  return files.length;
}

async function buildIcon() {
  await sharp(path.join(root, "assets/images/icon.png"))
    .resize(512, 512)
    .ensureAlpha()
    .png()
    .toFile(path.join(outDir, "icon-512.png"));
}

async function buildFeatureGraphic() {
  const width = 1024;
  const height = 500;
  const logoSize = 360;
  const logo = await sharp(path.join(root, "assets/images/splash-icon.png"))
    .resize(logoSize, logoSize)
    .png()
    .toBuffer();

  const text = Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <text x="468" y="262" font-family="Georgia, 'Times New Roman', serif" font-size="96" font-weight="700" fill="${INK}">Erudite</text>
      <text x="472" y="322" font-family="Segoe UI, Arial, sans-serif" font-size="34" fill="#3A3F47">Share ideas. Connect deeper.</text>
    </svg>`);

  await sharp({ create: { width, height, channels: 4, background: BG } })
    .composite([
      { input: logo, left: 70, top: Math.round((height - logoSize) / 2) },
      { input: text, left: 0, top: 0 },
    ])
    .png()
    .toFile(path.join(outDir, "feature-graphic.png"));
}

async function report() {
  const entries = [
    ...(await readdir(shotsOut).catch(() => [])).map((f) => path.join(shotsOut, f)),
    path.join(outDir, "icon-512.png"),
    path.join(outDir, "feature-graphic.png"),
  ];

  for (const file of entries) {
    const meta = await sharp(file).metadata();
    const { size } = await stat(file);
    console.log(`${path.relative(root, file)}  ${meta.width}x${meta.height}  ${(size / 1024).toFixed(0)} KB`);
  }
}

await mkdir(outDir, { recursive: true });
const count = await processScreenshots().catch((error) => {
  console.warn(`Skipping screenshots: ${error.message}`);
  return 0;
});
await buildIcon();
await buildFeatureGraphic();
console.log(`Processed ${count} screenshots.`);
await report();
