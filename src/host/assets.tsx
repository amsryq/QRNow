import { toByteArray } from "base64-js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LibraryStore } from "app-librarystore";
import { Image } from "nitro-ui-renderer";
import { ImageFactory } from "nitro-ui-renderer/hybrids";

export type Bitmap = ReturnType<typeof ImageFactory.loadFromEncodedImageData>;
export const previews = new Map<string, Bitmap>();
export type Asset = { readonly load: () => Bitmap };
export type VectorIconProps = {
  readonly width: number;
  readonly height: number;
  readonly color?: string;
  readonly stroke?: string;
};

const mediaStore = new LibraryStore();

export function asset(bytes: string, vector: boolean) {
  let image: Bitmap | undefined;
  function load() {
    if (!image) {
      const data = new Uint8Array(toByteArray(bytes));
      image = ImageFactory.loadFromEncodedImageData(data.buffer);
    }
    return image;
  }
  if (!vector) {
    return { load };
  }
  return function Vector({ width, height, color, stroke }: VectorIconProps) {
    const [icon] = useState(load);
    return (
      <Image
        image={icon}
        layout={{ width, height }}
        resizeMode="contain"
        style={{ tintColor: stroke ?? color }}
      />
    );
  };
}

export function useUriBitmap(
  uri: string | undefined,
  onError?: () => void,
): Bitmap | undefined {
  const cached = uri ? previews.get(uri) : undefined;
  const [loaded, setLoaded] = useState<{ uri: string; bitmap: Bitmap }>();
  const onErrorRef = useRef(onError);
  useLayoutEffect(() => {
    onErrorRef.current = onError;
  });

  useEffect(() => {
    if (!uri || cached) {
      return;
    }
    let active = true;
    let owned: Bitmap | undefined;
    const loadBitmap = async () => {
      if (
        uri.startsWith("content://") &&
        typeof mediaStore.photoThumbnail === "function"
      ) {
        const bytes = await mediaStore.photoThumbnail(uri);
        return ImageFactory.loadFromEncodedImageDataAsync(bytes);
      }
      const filePath = uri.startsWith("file://") ? uri.slice(7) : uri;
      return ImageFactory.loadFromFileAsync(filePath);
    };
    void loadBitmap()
      .then((bitmap) => {
        if (!active) {
          bitmap.dispose();
          return;
        }
        owned = bitmap;
        setLoaded({ uri, bitmap });
      })
      .catch(() => {
        if (active) {
          onErrorRef.current?.();
        }
      });
    return () => {
      active = false;
      owned?.dispose();
    };
  }, [uri, cached]);

  if (cached) {
    return cached;
  }
  return loaded && loaded.uri === uri ? loaded.bitmap : undefined;
}
