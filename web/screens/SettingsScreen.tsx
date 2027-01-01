import type { ThemePreference } from "../../src/types/models";
import type { AppMessages } from "../../src/i18n/messages";
import { Icon, ListGroup, ListRow } from "../ui/primitives";
import type { IconName } from "../ui/primitives";
import type { InstallPromptController } from "../ui/useInstallPrompt";

const THEME_OPTIONS: ReadonlyArray<{
  readonly value: ThemePreference;
  readonly icon: IconName;
}> = [
  { value: "System", icon: "Smartphone" },
  { value: "Light", icon: "Sun" },
  { value: "Dark", icon: "Moon" },
];

export function SettingsScreen({
  m,
  theme,
  isMalay,
  onSetTheme,
  onSetMalay,
  onBack,
  installPrompt,
}: {
  readonly m: AppMessages;
  readonly theme: ThemePreference;
  readonly isMalay: boolean;
  readonly onSetTheme: (theme: ThemePreference) => void;
  readonly onSetMalay: (malay: boolean) => void;
  readonly onBack: () => void;
  readonly installPrompt: InstallPromptController;
}) {
  return (
    <div className="screen settings-screen">
      <div className="top-app-bar">
        <button
          type="button"
          className="top-bar-icon-btn"
          aria-label={m.settings.back}
          onClick={onBack}
        >
          <Icon name="ArrowLeft" size={22} />
        </button>
        <h1 className="top-bar-title top-bar-title-visible">
          {m.settings.title}
        </h1>
      </div>

      <div className="settings-scroll">
        <section className="settings-section">
          <h2 className="settings-section-title">{m.settings.appearance}</h2>
          <ListGroup>
            {THEME_OPTIONS.map((option) => (
              <ListRow
                key={option.value}
                icon={option.icon}
                label={m.settings.themes[option.value]}
                selected={theme === option.value}
                onClick={() => onSetTheme(option.value)}
              />
            ))}
          </ListGroup>
        </section>

        <section className="settings-section">
          <h2 className="settings-section-title">{m.settings.language}</h2>
          <ListGroup>
            <ListRow
              label="English"
              selected={!isMalay}
              onClick={() => onSetMalay(false)}
            />
            <ListRow
              label="Bahasa Melayu"
              selected={isMalay}
              onClick={() => onSetMalay(true)}
            />
          </ListGroup>
        </section>

        {installPrompt.available && (
          <section className="settings-section">
            <h2 className="settings-section-title">
              {m.t("App", "Aplikasi")}
            </h2>
            <ListGroup>
              <ListRow
                icon="Download"
                label={m.t("Install QRNow", "Pasang QRNow")}
                chevron
                onClick={installPrompt.install}
              />
            </ListGroup>
          </section>
        )}

        <section className="settings-section">
          <div className="settings-note">
            <Icon name="Info" size={16} className="muted-icon" />
            <p className="settings-note-text">
              {m.t(
                "Your library stays in this browser. Clearing site data deletes it.",
                "Pustaka anda disimpan dalam pelayar ini. Mengosongkan data laman akan memadamkannya.",
              )}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
