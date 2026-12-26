import { toByteArray } from "base64-js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Image, View } from "nitro-ui-renderer";
import { ImageFactory } from "nitro-ui-renderer/hybrids";
import { libraryStore } from "./store";

export type Bitmap = ReturnType<typeof ImageFactory.loadFromEncodedImageData>;
export const previews = new Map<string, Bitmap>();
export type Asset = { readonly load: () => Bitmap };
export type VectorIconProps = {
  readonly width: number;
  readonly height: number;
  readonly color?: string;
  readonly stroke?: string;
};

function decodeBitmap(bytes: string): Bitmap {
  const data = new Uint8Array(toByteArray(bytes));
  return ImageFactory.loadFromEncodedImageData(data.buffer);
}

function createAsset(
  decodePrimary: () => Bitmap,
  vector: boolean,
  decodeTint?: () => Bitmap,
) {
  let image: Bitmap | undefined;
  function load() {
    if (!image) {
      image = decodePrimary();
    }
    return image;
  }
  if (!vector) {
    return { load };
  }
  if (decodeTint) {
    const readTint = decodeTint;
    let tintImage: Bitmap | undefined;
    function loadTint() {
      if (!tintImage) {
        tintImage = readTint();
      }
      return tintImage;
    }
    return function LayeredVector({ width, height, color, stroke }: VectorIconProps) {
      const [fixed] = useState(load);
      const [tint] = useState(loadTint);
      const layerLayout = {
        position: "absolute" as const,
        top: 0,
        left: 0,
        width,
        height,
      };
      return (
        <View layout={{ width, height }}>
          <Image image={fixed} layout={layerLayout} resizeMode="contain" />
          <Image
            image={tint}
            layout={layerLayout}
            resizeMode="contain"
            style={{ tintColor: stroke ?? color }}
          />
        </View>
      );
    };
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

export function asset(bytes: string, vector: boolean, tintBytes?: string) {
  return createAsset(
    () => decodeBitmap(bytes),
    vector,
    tintBytes ? () => decodeBitmap(tintBytes) : undefined,
  );
}

export function resourceAsset(name: string, vector: boolean, tintName?: string) {
  return createAsset(
    () => ImageFactory.loadFromResources(name),
    vector,
    tintName ? () => ImageFactory.loadFromResources(tintName) : undefined,
  );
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
        typeof libraryStore.photoThumbnail === "function"
      ) {
        const bytes = await libraryStore.photoThumbnail(uri);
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
