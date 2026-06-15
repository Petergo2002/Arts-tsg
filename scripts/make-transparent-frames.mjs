import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const sourceDirectory = path.resolve("public/pokemon/zip charizard");
const outputDirectory = path.resolve("public/pokemon/charizard-transparent");
const framePattern = /^ezgif-frame-\d{3}\.jpg$/;

// The JPG compression shifts the intended #7f3b0e background toward this value.
const background = { red: 111, green: 72, blue: 39 };
const transparentDistance = 18;
const opaqueDistance = 58;
const seedDistance = 30;
const floodDistance = 68;
const contourCloseRadius = 14;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const frameNames = (await readdir(sourceDirectory))
  .filter((name) => framePattern.test(name))
  .sort((left, right) =>
    left.localeCompare(right, undefined, { numeric: true }),
  );

if (frameNames.length === 0) {
  throw new Error(`No JPG frames found in ${sourceDirectory}`);
}

await mkdir(outputDirectory, { recursive: true });

for (const [index, frameName] of frameNames.entries()) {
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
  const distances = new Uint16Array(pixelCount);
  const backgroundMask = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  let queueStart = 0;
  let queueEnd = 0;

  for (let pixelIndex = 0, sourceOffset = 0; pixelIndex < pixelCount; ) {
    const red = data[sourceOffset++];
    const green = data[sourceOffset++];
    const blue = data[sourceOffset++];
    const redDistance = red - background.red;
    const greenDistance = green - background.green;
    const blueDistance = blue - background.blue;
    const distance = Math.sqrt(
      redDistance ** 2 + greenDistance ** 2 + blueDistance ** 2,
    );
    distances[pixelIndex++] = Math.round(distance);
  }

  const enqueueSeed = (pixelIndex) => {
    if (
      backgroundMask[pixelIndex] === 0 &&
      distances[pixelIndex] <= seedDistance
    ) {
      backgroundMask[pixelIndex] = 1;
      queue[queueEnd++] = pixelIndex;
    }
  };

  for (let x = 0; x < info.width; x += 1) {
    enqueueSeed(x);
    enqueueSeed((info.height - 1) * info.width + x);
  }

  for (let y = 1; y < info.height - 1; y += 1) {
    enqueueSeed(y * info.width);
    enqueueSeed(y * info.width + info.width - 1);
  }

  const tryEnqueue = (pixelIndex) => {
    if (
      backgroundMask[pixelIndex] === 0 &&
      distances[pixelIndex] <= floodDistance
    ) {
      backgroundMask[pixelIndex] = 1;
      queue[queueEnd++] = pixelIndex;
    }
  };

  while (queueStart < queueEnd) {
    const pixelIndex = queue[queueStart++];
    const x = pixelIndex % info.width;
    const y = Math.floor(pixelIndex / info.width);

    if (x > 0) tryEnqueue(pixelIndex - 1);
    if (x < info.width - 1) tryEnqueue(pixelIndex + 1);
    if (y > 0) tryEnqueue(pixelIndex - info.width);
    if (y < info.height - 1) tryEnqueue(pixelIndex + info.width);
  }

  const strongForeground = Buffer.alloc(pixelCount);

  for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex += 1) {
    strongForeground[pixelIndex] =
      distances[pixelIndex] > floodDistance ? 255 : 0;
  }

  const closedForeground = await sharp(strongForeground, {
    raw: {
      width: info.width,
      height: info.height,
      channels: 1,
    },
  })
    .dilate(contourCloseRadius)
    .erode(contourCloseRadius)
    .raw()
    .toBuffer();
  const outsideMask = new Uint8Array(pixelCount);
  queueStart = 0;
  queueEnd = 0;

  const enqueueOutside = (pixelIndex) => {
    if (
      outsideMask[pixelIndex] === 0 &&
      closedForeground[pixelIndex] === 0
    ) {
      outsideMask[pixelIndex] = 1;
      queue[queueEnd++] = pixelIndex;
    }
  };

  for (let x = 0; x < info.width; x += 1) {
    enqueueOutside(x);
    enqueueOutside((info.height - 1) * info.width + x);
  }

  for (let y = 1; y < info.height - 1; y += 1) {
    enqueueOutside(y * info.width);
    enqueueOutside(y * info.width + info.width - 1);
  }

  while (queueStart < queueEnd) {
    const pixelIndex = queue[queueStart++];
    const x = pixelIndex % info.width;
    const y = Math.floor(pixelIndex / info.width);

    if (x > 0) enqueueOutside(pixelIndex - 1);
    if (x < info.width - 1) enqueueOutside(pixelIndex + 1);
    if (y > 0) enqueueOutside(pixelIndex - info.width);
    if (y < info.height - 1) enqueueOutside(pixelIndex + info.width);
  }

  const output = Buffer.alloc(pixelCount * 4);

  for (
    let pixelIndex = 0, sourceOffset = 0, outputOffset = 0;
    pixelIndex < pixelCount;
    pixelIndex += 1
  ) {
    output[outputOffset++] = data[sourceOffset++];
    output[outputOffset++] = data[sourceOffset++];
    output[outputOffset++] = data[sourceOffset++];

    const isProtectedInterior =
      closedForeground[pixelIndex] === 0 && outsideMask[pixelIndex] === 0;

    if (backgroundMask[pixelIndex] === 0 || isProtectedInterior) {
      output[outputOffset++] = 255;
      continue;
    }

    const alphaProgress =
      (distances[pixelIndex] - transparentDistance) /
      (opaqueDistance - transparentDistance);
    output[outputOffset++] = Math.round(clamp(alphaProgress, 0, 1) * 255);
  }

  await sharp(output, {
    raw: {
      width: info.width,
      height: info.height,
      channels: 4,
    },
  })
    .webp({ quality: 88, alphaQuality: 100, effort: 4 })
    .toFile(outputPath);

  console.log(
    `[${String(index + 1).padStart(3, "0")}/${frameNames.length}] ${path.basename(outputPath)}`,
  );
}

console.log(`Created ${frameNames.length} transparent frames.`);
