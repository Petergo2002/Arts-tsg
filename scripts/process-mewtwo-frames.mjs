import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const sourceDirectory = "public/pokemon/mewtwogreenscreen";
const transparentDirectory = "public/pokemon/mewtwogreenscreen-transparent";
const upscaledDirectory = "public/pokemon/mewtwogreenscreen-upscaled";
const concurrency = 4;

const clamp = (value, minimum, maximum) =>
  Math.min(Math.max(value, minimum), maximum);

const smoothstep = (value) => value * value * (3 - 2 * value);

const keepPrimaryAlphaComponent = (rgba, width, height) => {
  const pixelCount = width * height;
  const labels = new Int32Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  const componentSizes = [0];
  let componentLabel = 0;

  for (let start = 0; start < pixelCount; start += 1) {
    if (labels[start] || rgba[start * 4 + 3] < 24) continue;

    componentLabel += 1;
    let head = 0;
    let tail = 1;
    labels[start] = componentLabel;
    queue[0] = start;

    while (head < tail) {
      const index = queue[head];
      const x = index % width;
      const y = Math.floor(index / width);
      head += 1;

      for (let offsetY = -1; offsetY <= 1; offsetY += 1) {
        for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
          if (offsetX === 0 && offsetY === 0) continue;

          const nextX = x + offsetX;
          const nextY = y + offsetY;
          if (
            nextX < 0 ||
            nextX >= width ||
            nextY < 0 ||
            nextY >= height
          ) {
            continue;
          }

          const next = nextY * width + nextX;
          if (labels[next] || rgba[next * 4 + 3] < 24) continue;

          labels[next] = componentLabel;
          queue[tail] = next;
          tail += 1;
        }
      }
    }

    componentSizes[componentLabel] = tail;
  }

  let primaryLabel = 0;
  for (let label = 1; label < componentSizes.length; label += 1) {
    if (componentSizes[label] > componentSizes[primaryLabel]) {
      primaryLabel = label;
    }
  }

  for (let index = 0; index < pixelCount; index += 1) {
    if (labels[index] !== primaryLabel) rgba[index * 4 + 3] = 0;
  }
};

const removeGreenScreen = async (filename) => {
  const inputPath = path.join(sourceDirectory, filename);
  const { data, info } = await sharp(inputPath)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgba = Buffer.alloc(info.width * info.height * 4);

  for (
    let inputIndex = 0, outputIndex = 0;
    inputIndex < data.length;
    inputIndex += info.channels, outputIndex += 4
  ) {
    const red = data[inputIndex];
    let green = data[inputIndex + 1];
    const blue = data[inputIndex + 2];
    const greenExcess = green - (red + blue) / 2;
    let alpha = clamp((8 - greenExcess) / 16, 0, 1);

    alpha = smoothstep(alpha);

    if (greenExcess > 0) {
      green = Math.min(green, Math.round((red + blue) / 2));
    }

    rgba[outputIndex] = red;
    rgba[outputIndex + 1] = green;
    rgba[outputIndex + 2] = blue;
    rgba[outputIndex + 3] = Math.round(alpha * 255);
  }

  keepPrimaryAlphaComponent(rgba, info.width, info.height);

  return sharp(rgba, {
    raw: {
      width: info.width,
      height: info.height,
      channels: 4,
    },
  })
    .webp({
      quality: 92,
      alphaQuality: 100,
      smartSubsample: true,
      effort: 4,
    })
    .toBuffer();
};

await Promise.all([
  mkdir(transparentDirectory, { recursive: true }),
  mkdir(upscaledDirectory, { recursive: true }),
]);

const filenames = (await readdir(sourceDirectory))
  .filter((filename) => filename.toLowerCase().endsWith(".jpg"))
  .sort();

let completed = 0;

for (let start = 0; start < filenames.length; start += concurrency) {
  await Promise.all(
    filenames.slice(start, start + concurrency).map(async (filename) => {
      const outputName = filename.replace(/\.jpg$/i, ".webp");
      const transparentFrame = await removeGreenScreen(filename);

      await Promise.all([
        sharp(transparentFrame).toFile(
          path.join(transparentDirectory, outputName),
        ),
        sharp(transparentFrame)
          .resize(2560, 1440, { kernel: sharp.kernel.lanczos3 })
          .sharpen({ sigma: 0.5 })
          .webp({
            quality: 90,
            alphaQuality: 100,
            smartSubsample: true,
            effort: 4,
          })
          .toFile(path.join(upscaledDirectory, outputName)),
      ]);

      completed += 1;
      if (completed % 20 === 0 || completed === filenames.length) {
        console.log(`Processed ${completed}/${filenames.length}`);
      }
    }),
  );
}
