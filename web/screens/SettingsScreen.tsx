import type { ThemePreference } from "../../src/types/models";
import type { AppMessages } from "../../src/i18n/messages";
import { Icon, ListGroup, ListRow } from "../ui/primitives";
import type { IconName } from "../ui/primitives";
import type { AppUpdateController } from "../ui/useAppUpdate";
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
  appUpdate,
  tell,
}: {
  readonly m: AppMessages;
  readonly theme: ThemePreference;
  readonly isMalay: boolean;
  readonly onSetTheme: (theme: ThemePreference) => void;
  readonly onSetMalay: (malay: boolean) => void;
  readonly onBack: () => void;
  readonly installPrompt: InstallPromptController;
  readonly appUpdate: AppUpdateController;
  readonly tell: (msg: string) => void;
}) {
  return (
    <div className="screen settings-screen">
      <div className="top-app-bar">
        <button
          type="button"
          className="icon-btn icon-btn-lg"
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

        <section className="settings-section">
          <h2 className="settings-section-title">{m.web.appSection}</h2>
          <ListGroup>
            {appUpdate.available ? (
              <ListRow onClick={appUpdate.applyUpdate}>
                <Icon name="Download" size={20} />
                <div className="row-copy">
                  <div className="row-title">
                    {appUpdate.updating
                      ? m.web.updatingButton
                      : m.web.updateAvailableTitle}
                  </div>
                  <div className="row-sub">
                    {m.web.updateAvailableSubtitle}
                  </div>
                </div>
                <Icon name="ChevronRight" size={18} className="muted-icon" />
              </ListRow>
            ) : (
              <ListRow
                onClick={() => {
                  if (appUpdate.checking) {
                    return;
                  }
                  void appUpdate.checkForUpdate().then((outcome) => {
                    if (outcome === "up-to-date") {
                      tell(m.web.upToDate);
                    } else if (outcome === "failed") {
                      tell(m.web.updateCheckFailed);
                    } else {
                      tell(m.web.updateAvailableTitle);
                    }
                  });
                }}
              >
                <Icon name="Download" size={20} />
                <div className="row-copy">
                  <div className="row-title">
                    {appUpdate.checking
                      ? m.web.checkingUpdates
                      : m.web.checkForUpdates}
                  </div>
                  <div className="row-sub">
                    {m.web.versionLabel(appUpdate.versionLabel)}
                  </div>
                </div>
              </ListRow>
            )}
            {installPrompt.available && (
              <ListRow
                icon="Smartphone"
                label={m.web.installTitle}
                chevron
                onClick={installPrompt.install}
              />
            )}
          </ListGroup>
        </section>

        <section className="settings-section">
          <div className="settings-note">
            <Icon name="Info" size={16} className="muted-icon" />
            <p className="settings-note-text">{m.web.browserStorageNote}</p>
          </div>
        </section>
      </div>
    </div>
  );
}
