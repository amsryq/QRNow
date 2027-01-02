declare module "virtual:icon-svgs" {
  import type { SVGProps } from "react";

  export type IconSvgElement = readonly [
    tag: "circle" | "line" | "path" | "polyline" | "rect",
    attrs: Readonly<Record<string, string>>,
  ];

  export type IconSvgData = {
    readonly viewBox: string;
    readonly fill?: SVGProps<SVGSVGElement>["fill"];
    readonly stroke?: SVGProps<SVGSVGElement>["stroke"];
    readonly strokeWidth?: SVGProps<SVGSVGElement>["strokeWidth"];
    readonly strokeLinecap?: SVGProps<SVGSVGElement>["strokeLinecap"];
    readonly strokeLinejoin?: SVGProps<SVGSVGElement>["strokeLinejoin"];
    readonly elements: ReadonlyArray<IconSvgElement>;
  };

  const iconSvgs: Readonly<Record<string, IconSvgData>>;
  export default iconSvgs;
}
