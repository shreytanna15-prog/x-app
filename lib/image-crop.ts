import * as ImageManipulator from "expo-image-manipulator";
import { Image } from "react-native";

export type CropRect = {
  originX: number;
  originY: number;
  width: number;
  height: number;
};

export type ImageLayout = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CropBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

const MIN_CROP_SIZE = 72;

export function getContainedImageLayout(
  imageWidth: number,
  imageHeight: number,
  stageWidth: number,
  stageHeight: number,
): ImageLayout {
  const scale = Math.min(stageWidth / imageWidth, stageHeight / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;

  return {
    x: (stageWidth - width) / 2,
    y: (stageHeight - height) / 2,
    width,
    height,
  };
}

export function createInitialCropBox(imageLayout: ImageLayout): CropBox {
  return {
    x: imageLayout.x,
    y: imageLayout.y,
    width: imageLayout.width,
    height: imageLayout.height,
  };
}

export function clampCropBox(
  box: CropBox,
  imageLayout: ImageLayout,
  minSize = MIN_CROP_SIZE,
): CropBox {
  const width = Math.max(minSize, Math.min(box.width, imageLayout.width));
  const height = Math.max(minSize, Math.min(box.height, imageLayout.height));

  const minX = imageLayout.x;
  const minY = imageLayout.y;
  const maxX = imageLayout.x + imageLayout.width - width;
  const maxY = imageLayout.y + imageLayout.height - height;

  return {
    x: Math.min(Math.max(box.x, minX), maxX),
    y: Math.min(Math.max(box.y, minY), maxY),
    width,
    height,
  };
}

export function resizeCropBoxFromCorner(
  start: CropBox,
  corner: "tl" | "tr" | "bl" | "br",
  deltaX: number,
  deltaY: number,
  imageLayout: ImageLayout,
): CropBox {
  let next = { ...start };

  switch (corner) {
    case "tl":
      next = {
        x: start.x + deltaX,
        y: start.y + deltaY,
        width: start.width - deltaX,
        height: start.height - deltaY,
      };
      break;
    case "tr":
      next = {
        x: start.x,
        y: start.y + deltaY,
        width: start.width + deltaX,
        height: start.height - deltaY,
      };
      break;
    case "bl":
      next = {
        x: start.x + deltaX,
        y: start.y,
        width: start.width - deltaX,
        height: start.height + deltaY,
      };
      break;
    case "br":
      next = {
        x: start.x,
        y: start.y,
        width: start.width + deltaX,
        height: start.height + deltaY,
      };
      break;
  }

  if (next.width < MIN_CROP_SIZE) {
    if (corner === "tl" || corner === "bl") {
      next.x = start.x + start.width - MIN_CROP_SIZE;
    }
    next.width = MIN_CROP_SIZE;
  }

  if (next.height < MIN_CROP_SIZE) {
    if (corner === "tl" || corner === "tr") {
      next.y = start.y + start.height - MIN_CROP_SIZE;
    }
    next.height = MIN_CROP_SIZE;
  }

  return clampCropBox(next, imageLayout);
}

export function moveCropBox(
  start: CropBox,
  deltaX: number,
  deltaY: number,
  imageLayout: ImageLayout,
): CropBox {
  return clampCropBox(
    {
      ...start,
      x: start.x + deltaX,
      y: start.y + deltaY,
    },
    imageLayout,
  );
}

export function cropBoxToImageRect(
  cropBox: CropBox,
  imageLayout: ImageLayout,
  naturalWidth: number,
  naturalHeight: number,
): CropRect {
  const scaleX = naturalWidth / imageLayout.width;
  const scaleY = naturalHeight / imageLayout.height;

  const relativeX = cropBox.x - imageLayout.x;
  const relativeY = cropBox.y - imageLayout.y;

  const originX = Math.max(0, Math.round(relativeX * scaleX));
  const originY = Math.max(0, Math.round(relativeY * scaleY));
  const width = Math.max(
    1,
    Math.min(Math.round(cropBox.width * scaleX), naturalWidth - originX),
  );
  const height = Math.max(
    1,
    Math.min(Math.round(cropBox.height * scaleY), naturalHeight - originY),
  );

  return { originX, originY, width, height };
}

export async function resolveImageDimensions(
  uri: string,
  fallbackWidth?: number | null,
  fallbackHeight?: number | null,
) {
  if (fallbackWidth && fallbackHeight) {
    return { width: fallbackWidth, height: fallbackHeight };
  }

  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (error) => reject(error),
    );
  });
}

export async function cropImageUri(uri: string, rect: CropRect) {
  return ImageManipulator.manipulateAsync(
    uri,
    [{ crop: rect }],
    { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG },
  );
}
