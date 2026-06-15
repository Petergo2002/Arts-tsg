import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const sourceDirectory = path.resolve(
  "public/pokemon/charizardgreenscreen",
);
const outputDirectory = path.resolve(
  "public/pokemon/charizardgreenscreen-transparent",
);
const framePattern = /^ezgif-frame-\d{3}\.jpg$/;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const smoothstep = (minimum, maximum, value) => {
  const progress = clamp((value - minimum) / (maximum - minimum), 0, 1);
  return progress * progress * (3 - 2 * progress);
};

const frameNames = (await readdir(sourceDirectory))
  .filter((name) => framePattern.test(name))
  .sort((left, right) =>
    left.localeCompare(right, undefined, { numeric: true }),
  );

if (frameNames.length === 0) {
  throw new Error(`No JPG frames found in ${sourceDirectory}`);
}

await mkdir(outputDirectory, { recursive: true });

for (const [frameIndex, frameName] of frameNames.entries()) {
  const inputPath = path.join(sourceDirectory, frameName);
  const outputPath = path.join(
    outputDirectory,
    frameName.replace(/\.jpg$/i, ".webp"),
  );
  const { data, info } = await sharp(inputPath)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const pixelCount = info.width * info.height;
  const output = Buffer.alloc(pixelCount * 4);
  const alphaMask = Buffer.alloc(pixelCount);

  for (
    let pixelIndex = 0, sourceOffset = 0, outputOffset = 0;
    pixelIndex < pixelCount;
    pixelIndex += 1
  ) {
    const red = data[sourceOffset++];
    const green = data[sourceOffset++];
    const blue = data[sourceOffset++];
    const x = pixelIndex % info.width;
    const y = Math.floor(pixelIndex / info.width);
    const greenDominance = green - Math.max(red, blue);
    const greenScreenStrength =
      green >= 78 ? smoothstep(24, 82, greenDominance) : 0;
    const isCornerMark = x > info.width * 0.84 && y > info.height * 0.72;
    const alpha = isCornerMark
      ? 0
      : Math.round((1 - greenScreenStrength) * 255);
    const spillLimit = Math.max(red, blue) + 6;
    const correctedGreen =
      alpha < 255 ? Math.min(green, spillLimit) : green;

    output[outputOffset++] = red;
    output[outputOffset++] = correctedGreen;
    output[outputOffset++] = blue;
    output[outputOffset++] = alpha;
    alphaMask[pixelIndex] = alpha;
  }

  const cleanedAlpha = await sharp(alphaMask, {
    raw: {
      width: info.width,
      height: info.height,
      channels: 1,
    },
  })
    .erode(1)
    .blur(0.45)
    .extractChannel(0)
    .raw()
    .toBuffer();

  for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex += 1) {
    output[pixelIndex * 4 + 3] = cleanedAlpha[pixelIndex];
  }

  await sharp(output, {
    raw: {
      width: info.width,
      height: info.height,
      channels: 4,
    },
  })
    .webp({ quality: 90, alphaQuality: 100, effort: 4 })
    .toFile(outputPath);

  console.log(
    `[${String(frameIndex + 1).padStart(3, "0")}/${frameNames.length}] ${path.basename(outputPath)}`,
  );
}

console.log(`Created ${frameNames.length} transparent frames.`);
