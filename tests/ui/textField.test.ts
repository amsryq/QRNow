import { expect, test } from "bun:test";
import { colors, darkColors } from "../../src/ui/theme/tokens";

for (const [folder, palette] of [
  ["values", colors],
  ["values-night", darkColors],
] as const) {
  test(`Android launch and window backgrounds match the ${folder} surface`, async () => {
    const root = `android/app/src/main/res/${folder}`;
    const styles = await Bun.file(`${root}/styles.xml`).text();
    const resources = await Bun.file(`${root}/colors.xml`).text();
    expect(resources).toContain(`name="paper">${palette.surface}<`);
    expect(styles).toContain('name="windowSplashScreenBackground">@color/paper<');
    expect(styles).toContain('name="android:windowBackground">@color/paper<');
  });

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
