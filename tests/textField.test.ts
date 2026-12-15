import { expect, test } from "bun:test";
import { colors, darkColors } from "../src/theme/tokens";

for (const [folder, palette] of [
  ["values", colors],
  ["values-night", darkColors],
] as const) {
  test(`Android text fields match the ${folder} palette`, async () => {
    const xml = await Bun.file(
      `android/app/src/main/res/${folder}/styles.xml`,
    ).text();
    expect(xml).toContain('name="android:editTextStyle">@style/QRNowEditText<');
    const editor = xml
      .split('<style name="QRNowEditText"')[1]
      ?.split("</style>")[0];
    expect(editor).toContain(`name="android:textColor">${palette.ink}<`);
    expect(editor).toContain(
      `name="android:textColorHint">${palette.secondary}<`,
    );
  });
}
