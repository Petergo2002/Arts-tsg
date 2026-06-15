import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const sourceDirectory = path.resolve("public/pokemon/cherry");
const outputDirectory = path.resolve("public/pokemon/cherry-transparent");
const framePattern = /^ezgif-frame-\d{3}\.jpg$/;

const frameNames = (await readdir(sourceDirectory))
  .filter((name) => framePattern.test(name))
  .sort((left, right) =>
    left.localeCompare(right, undefined, { numeric: true }),
  );

if (frameNames.length === 0) {
  throw new Error(`No JPG frames found in ${sourceDirectory}`);
}

await mkdir(outputDirectory, { recursive: true });

const isNeutralBackground = (red, green, blue) => {
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const chroma = maximum - minimum;

  return chroma <= 38;
};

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
  const backgroundMask = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  let queueStart = 0;
  let queueEnd = 0;

  const isBackgroundAt = (pixelIndex) => {
    const offset = pixelIndex * 3;
    return isNeutralBackground(
      data[offset],
      data[offset + 1],
      data[offset + 2],
    );
  };

  const enqueue = (pixelIndex) => {
    if (backgroundMask[pixelIndex] === 0 && isBackgroundAt(pixelIndex)) {
      backgroundMask[pixelIndex] = 1;
      queue[queueEnd++] = pixelIndex;
    }
  };

  for (let x = 0; x < info.width; x += 1) {
    enqueue(x);
    enqueue((info.height - 1) * info.width + x);
  }

  for (let y = 1; y < info.height - 1; y += 1) {
    enqueue(y * info.width);
    enqueue(y * info.width + info.width - 1);
  }

  while (queueStart < queueEnd) {
    const pixelIndex = queue[queueStart++];
    const x = pixelIndex % info.width;
    const y = Math.floor(pixelIndex / info.width);

    if (x > 0) enqueue(pixelIndex - 1);
    if (x < info.width - 1) enqueue(pixelIndex + 1);
    if (y > 0) enqueue(pixelIndex - info.width);
    if (y < info.height - 1) enqueue(pixelIndex + info.width);
  }

  const mask = Buffer.alloc(pixelCount);

  for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex += 1) {
    const x = pixelIndex % info.width;
    const y = Math.floor(pixelIndex / info.width);
    const isCornerMark = x > info.width * 0.84 && y > info.height * 0.72;

    mask[pixelIndex] =
      backgroundMask[pixelIndex] === 1 || isCornerMark ? 0 : 255;
  }

  const softenedMask = await sharp(mask, {
    raw: {
      width: info.width,
      height: info.height,
      channels: 1,
    },
  })
    .erode(1)
    .blur(0.6)
    .extractChannel(0)
    .raw()
    .toBuffer();
  const output = Buffer.alloc(pixelCount * 4);

  for (
    let pixelIndex = 0, sourceOffset = 0, outputOffset = 0;
    pixelIndex < pixelCount;
    pixelIndex += 1
  ) {
    const red = data[sourceOffset++];
    const green = data[sourceOffset++];
    const blue = data[sourceOffset++];
    output[outputOffset++] = red;
    output[outputOffset++] = green;
    output[outputOffset++] = blue;
    output[outputOffset++] = softenedMask[pixelIndex];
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
