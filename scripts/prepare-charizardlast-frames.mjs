import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const sourceDirectory = path.resolve("public/pokemon/charizardlast");
const outputDirectory = path.resolve(
  "public/pokemon/charizardlast-transparent",
);
const framePattern = /^ezgif-frame-\d{3}\.jpg$/;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const isBackgroundCandidate = (red, green, blue) => {
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const chroma = maximum - minimum;
  const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;

  return (
    (luminance <= 48 && chroma <= 35) ||
    (luminance >= 85 && chroma <= 32)
  );
};

const fillEnclosedBackgroundRegions = (
  data,
  info,
  backgroundMask,
  minimumRegionSize = 1800,
) => {
  const pixelCount = info.width * info.height;
  const visited = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  const region = new Int32Array(pixelCount);

  for (let start = 0; start < pixelCount; start += 1) {
    if (
      visited[start] === 1 ||
      backgroundMask[start] === 1
    ) {
      continue;
    }

    const offset = start * 3;
    if (
      !isBackgroundCandidate(
        data[offset],
        data[offset + 1],
        data[offset + 2],
      )
    ) {
      visited[start] = 1;
      continue;
    }

    let queueStart = 0;
    let queueEnd = 0;
    let regionSize = 0;
    queue[queueEnd++] = start;
    visited[start] = 1;

    while (queueStart < queueEnd) {
      const pixelIndex = queue[queueStart++];
      const x = pixelIndex % info.width;
      const y = Math.floor(pixelIndex / info.width);
      region[regionSize++] = pixelIndex;

      const enqueue = (neighbor) => {
        if (
          visited[neighbor] === 1 ||
          backgroundMask[neighbor] === 1
        ) {
          return;
        }

        const neighborOffset = neighbor * 3;
        if (
          isBackgroundCandidate(
            data[neighborOffset],
            data[neighborOffset + 1],
            data[neighborOffset + 2],
          )
        ) {
          visited[neighbor] = 1;
          queue[queueEnd++] = neighbor;
        } else {
          visited[neighbor] = 1;
        }
      };

      if (x > 0) enqueue(pixelIndex - 1);
      if (x < info.width - 1) enqueue(pixelIndex + 1);
      if (y > 0) enqueue(pixelIndex - info.width);
      if (y < info.height - 1) enqueue(pixelIndex + info.width);
    }

    if (regionSize >= minimumRegionSize) {
      for (let index = 0; index < regionSize; index += 1) {
        backgroundMask[region[index]] = 1;
      }
    }
  }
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
  const backgroundMask = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  let queueStart = 0;
  let queueEnd = 0;

  const isCandidateAt = (pixelIndex) => {
    const offset = pixelIndex * 3;
    return isBackgroundCandidate(
      data[offset],
      data[offset + 1],
      data[offset + 2],
    );
  };

  const enqueue = (pixelIndex) => {
    if (backgroundMask[pixelIndex] === 0 && isCandidateAt(pixelIndex)) {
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

  fillEnclosedBackgroundRegions(data, info, backgroundMask);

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

    const x = pixelIndex % info.width;
    const y = Math.floor(pixelIndex / info.width);
    const isCornerMark = x > info.width * 0.84 && y > info.height * 0.72;

    if (backgroundMask[pixelIndex] === 0 && !isCornerMark) {
      output[outputOffset++] = 255;
      continue;
    }

    const maximum = Math.max(red, green, blue);
    const minimum = Math.min(red, green, blue);
    const chroma = maximum - minimum;
    const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
    const alphaProgress = isCornerMark
      ? 0
      :
      luminance <= 48
        ? (luminance - 5) / 38
        : (chroma - 3) / 29;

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
    `[${String(frameIndex + 1).padStart(3, "0")}/${frameNames.length}] ${path.basename(outputPath)}`,
  );
}

console.log(`Created ${frameNames.length} transparent frames.`);
