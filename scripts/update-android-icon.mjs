import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const candidates = [
  "D:\\AddaBuzz Project\\public\\app-icon.jpg",
  "C:\\Users\\Niaz SK\\Downloads\\9281437794561903307.jpg",
  // Rendered artwork (public/app-icon.svg -> public/app-icon.png)
  "D:\\AddaBuzz Project\\public\\app-icon.png",
];

const sourcePath = candidates.find((p) => fs.existsSync(p));
if (!sourcePath) {
  console.error("Source icon not found. Place the image at one of:", candidates);
  process.exit(1);
}

const densities = {
  "mipmap-mdpi": 48,
  "mipmap-hdpi": 72,
  "mipmap-xhdpi": 96,
  "mipmap-xxhdpi": 144,
  "mipmap-xxxhdpi": 192,
};

// Adaptive foreground canvas is 108dp; the art sits in the 66dp safe zone.
const foregroundDensities = {
  "drawable-mdpi": 108,
  "drawable-hdpi": 162,
  "drawable-xhdpi": 216,
  "drawable-xxhdpi": 324,
  "drawable-xxxhdpi": 432,
};

const resRoot = path.resolve("android/app/src/main/res");

for (const [folder, size] of Object.entries(densities)) {
  const dir = path.join(resRoot, folder);
  fs.mkdirSync(dir, { recursive: true });

  // Square / squircle launcher icon
  await sharp(sourcePath)
    .resize(size, size, { fit: "cover" })
    .png()
    .toFile(path.join(dir, "ic_launcher.png"));

  // Round launcher icon with circular alpha mask
  const circleMask = Buffer.from(
    `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`
  );

  await sharp(sourcePath)
    .resize(size, size, { fit: "cover" })
    .composite([{ input: circleMask, blend: "dest-in" }])
    .png()
    .toFile(path.join(dir, "ic_launcher_round.png"));
}

for (const [folder, size] of Object.entries(foregroundDensities)) {
  const dir = path.join(resRoot, folder);
  fs.mkdirSync(dir, { recursive: true });
  const inner = Math.round(size * 0.66);
  const offset = Math.round((size - inner) / 2);
  const art = await sharp(sourcePath).resize(inner, inner, { fit: "cover" }).png().toBuffer();
  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: art, left: offset, top: offset }])
    .png()
    .toFile(path.join(dir, "ic_launcher_foreground.png"));
}

console.log("Updated all launcher icons from:", sourcePath);
