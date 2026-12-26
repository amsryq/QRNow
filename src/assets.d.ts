declare module "*.svg.qrnow" {
  import type { FC } from "react";
  import type { VectorIconProps } from "@qrnow/asset-types";
  const Icon: FC<VectorIconProps>;
  export default Icon;
}

declare module "*.jpg.qrnow" {
  import type { Asset } from "@qrnow/asset-types";
  const image: Asset;
  export default image;
}

declare module "*.png.qrnow" {
  import type { Asset } from "@qrnow/asset-types";
  const image: Asset;
  export default image;
}

declare module "*.webp.qrnow" {
  import type { Asset } from "@qrnow/asset-types";
  const image: Asset;
  export default image;
}
