import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { AnimationCurve, View, processColor } from "nitro-ui-renderer";
import type { EdgeInsets, ViewRef } from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import { useBackPress } from "../../host/native";
import { useMessages } from "../../theme/Localization";
import { useTheme } from "../../theme/ThemeProvider";
import { Glyph, Label, Tap, fillLayout } from "./kit";
import { ReducedMotion } from "./MotionPreference";

const DOCK_WIDTH = 288;
const FAB_SIZE = 56;
const DOCK_GAP = 8;
const PILL_PADDING = 6;
const TAB_WIDTH = (DOCK_WIDTH - FAB_SIZE - DOCK_GAP - PILL_PADDING * 2) / 2;
const TAB_ICON_SIZE = 18;
const TAB_ICON_GAP = 6;
const INACTIVE_SHIFT_X = -(TAB_ICON_SIZE + TAB_ICON_GAP) / 2;

// M3 Expressive FAB menu timing & spring tokens (matching md3.io/components/fab-menu/).
const FAB_CLOSED_RADIUS = 16;
const FAB_OPEN_RADIUS = 28;
const ITEM_HEIGHT = 56;
const ITEM_RADIUS = 28;
const ITEM_GAP = 4;
const MENU_OFFSET = 8;
const EXPRESSIVE_DURATION = 0.425;
const EXPRESSIVE_DAMPING = 0.58;
const OPACITY_DURATION = 0.175;
const OPEN_STAGGER = 0.05;
const CLOSE_STAGGER = 0.04;
const CLOSE_DURATION = 0.2;
const EXIT_MS = 250;

type FrameRect = ReturnType<ViewRef["getFrame"]>;

export function LibraryDock({
  index,
  insets,
  onSelectTab,
}: {
  readonly index: number;
  readonly insets: EdgeInsets;
  readonly onSelectTab: (index: number) => void;
}) {
  const messages = useMessages();
  const { dark, colors: c } = useTheme();
  const reduced = useContext(ReducedMotion);
  const { engine, sheets } = useApp();
  const [menu, setMenu] = useState<"closed" | "open" | "closing">("closed");
  const expanded = menu === "open";

  const pillRef = useRef<ViewRef>(null);
  const savedContentRef = useRef<ViewRef>(null);
  const discoverContentRef = useRef<ViewRef>(null);
  const savedIconRef = useRef<ViewRef>(null);
  const discoverIconRef = useRef<ViewRef>(null);
  const fabRef = useRef<ViewRef>(null);
  const fabIconRef = useRef<ViewRef>(null);
  const scrimRef = useRef<ViewRef>(null);
  const photoItemRef = useRef<ViewRef>(null);
  const cameraItemRef = useRef<ViewRef>(null);
  const mountedIndexRef = useRef<number | null>(null);
  const prevExpandedRef = useRef<boolean | null>(null);
  const itemFramesRef = useRef<{ photo?: FrameRect; camera?: FrameRect }>({});
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const openRafRef = useRef<number | undefined>(undefined);

  const dockColor = dark ? "#2B2D35" : "#ECEEF4";
  const onContainer = dark ? "#B6CDFF" : "#123F9D";
  const closeLabel = messages.t("Close menu", "Tutup menu");
  const shadow = [
    {
      offsetX: 0,
      offsetY: 4,
      blurRadius: 12,
      color: dark ? "rgba(0,0,0,0.45)" : "rgba(20,33,61,0.16)",
    },
  ];

  const clearScheduled = useCallback(() => {
    if (exitTimerRef.current !== undefined) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = undefined;
    }
    if (openRafRef.current !== undefined) {
      cancelAnimationFrame(openRafRef.current);
      openRafRef.current = undefined;
    }
  }, []);

  useEffect(() => clearScheduled, [clearScheduled]);

  const closeMenu = useCallback(() => {
    clearScheduled();
    if (reduced) {
      setMenu("closed");
      return;
    }
    setMenu((current) => (current === "closed" ? "closed" : "closing"));
    exitTimerRef.current = setTimeout(() => {
      exitTimerRef.current = undefined;
      setMenu("closed");
    }, EXIT_MS);
  }, [clearScheduled, reduced]);

  const toggleMenu = useCallback(() => {
    if (menu === "open") {
      closeMenu();
    } else {
      clearScheduled();
      setMenu("open");
    }
  }, [clearScheduled, closeMenu, menu]);

  useBackPress(() => {
    closeMenu();
    return true;
  }, expanded);

  // M3 Expressive sliding jelly-pill indicator + zero-layout-shift tab icon/label glide.
  useLayoutEffect(() => {
    const pill = pillRef.current;
    const targetX = index * TAB_WIDTH;
    const previous = mountedIndexRef.current;
    mountedIndexRef.current = index;
    const immediate = previous === null || previous === index || reduced;

    if (pill) {
      if (immediate) {
        pill.setTranslation(targetX, 0, 0);
        pill.setScale(1, 1, 1);
      } else {
        pill.setScale(1.07, 0.92, 1);
        pill
          .animateSpring(0.38, 0.7, () => {
            pill.setTranslation(targetX, 0, 0);
            pill.setScale(1, 1, 1);
          })
          .startAnimation();
      }
    }

    const tabNodes = [
      {
        active: index === 0,
        content: savedContentRef.current,
        icon: savedIconRef.current,
      },
      {
        active: index === 1,
        content: discoverContentRef.current,
        icon: discoverIconRef.current,
      },
    ];

    for (const tab of tabNodes) {
      const contentX = tab.active ? 0 : INACTIVE_SHIFT_X;
      const iconOpacity = tab.active ? 1 : 0;
      const iconScale = tab.active ? 1 : 0.35;
      const iconX = tab.active ? 0 : -6;

      if (immediate) {
        if (tab.content) {
          tab.content.setTranslation(contentX, 0, 0);
        }
        if (tab.icon) {
          tab.icon.opacity = iconOpacity;
          tab.icon.setScale(iconScale, iconScale, 1);
          tab.icon.setTranslation(iconX, 0, 0);
        }
      } else {
        if (tab.content) {
          tab.content
            .animateSpring(0.38, 0.72, () => {
              tab.content?.setTranslation(contentX, 0, 0);
            })
            .startAnimation();
        }
        if (tab.icon) {
          tab.icon
            .animateSpring(
              tab.active ? 0.38 : 0.24,
              tab.active ? 0.66 : 0.85,
              () => {
                if (!tab.icon) {
                  return;
                }
                tab.icon.opacity = iconOpacity;
                tab.icon.setScale(iconScale, iconScale, 1);
                tab.icon.setTranslation(iconX, 0, 0);
              },
            )
            .startAnimation();
        }
      }
    }
  }, [index, reduced]);

  // M3 Expressive FAB morph: rounded-square (16dp) primaryContainer <-> circular (28dp) primary close button + 45deg spring rotation.
  useLayoutEffect(() => {
    const fab = fabRef.current;
    const icon = fabIconRef.current;
    const targetRadius = expanded ? FAB_OPEN_RADIUS : FAB_CLOSED_RADIUS;
    const targetRotation = expanded ? 45 : 0;
    const targetColor = processColor(expanded ? c.fill : c.selected);
    const previous = prevExpandedRef.current;
    prevExpandedRef.current = expanded;

    if (previous === null || previous === expanded || reduced) {
      if (fab) {
        fab.cornerRadius = targetRadius;
        fab.setBackgroundColor(targetColor);
        fab.setScale(1, 1, 1);
      }
      if (icon) {
        icon.setRotation(targetRotation);
      }
      return;
    }

    if (fab) {
      fab
        .animateSpring(EXPRESSIVE_DURATION, EXPRESSIVE_DAMPING, () => {
          fab.cornerRadius = targetRadius;
          fab.setBackgroundColor(targetColor);
        })
        .startAnimation();
    }
    if (icon) {
      icon
        .animateSpring(EXPRESSIVE_DURATION, EXPRESSIVE_DAMPING, () => {
          icon.setRotation(targetRotation);
        })
        .startAnimation();
    }
  }, [expanded, reduced, c.fill, c.selected]);

  // M3 Expressive FAB menu items: right-anchored horizontal width spring expansion (0 -> fullWidth with ~9% overshoot) + 175ms opacity + stagger.
  useLayoutEffect(() => {
    if (menu === "closed") {
      itemFramesRef.current = {};
      return;
    }
    const scrim = scrimRef.current;
    const cameraItem = cameraItemRef.current;
    const photoItem = photoItemRef.current;

    if (menu === "open") {
      if (reduced) {
        if (scrim) {
          scrim.opacity = 0.25;
        }
        if (cameraItem) {
          cameraItem.opacity = 1;
        }
        if (photoItem) {
          photoItem.opacity = 1;
        }
        return;
      }

      if (scrim) {
        scrim.opacity = 0;
        scrim
          .animate(OPACITY_DURATION, AnimationCurve.EaseOut, () => {
            scrim.opacity = 0.25;
          })
          .startAnimation();
      }

      const animateOpen = () => {
        openRafRef.current = undefined;
        const entries: Array<{
          key: "camera" | "photo";
          node: ViewRef | null;
          delay: number;
        }> = [
          { key: "camera", node: cameraItemRef.current, delay: 0 },
          { key: "photo", node: photoItemRef.current, delay: OPEN_STAGGER },
        ];
        for (const { key, node, delay } of entries) {
          if (!node) {
            continue;
          }
          const measured = itemFramesRef.current[key] ?? node.getFrame();
          if (measured.width > 0 && measured.height > 0) {
            itemFramesRef.current[key] = measured;
            const frame = measured;
            node.setFrame({
              x: frame.x + frame.width - 1,
              y: frame.y,
              width: 1,
              height: frame.height,
            });
            node.opacity = 0;
            node
              .animateSpring(EXPRESSIVE_DURATION, EXPRESSIVE_DAMPING, () => {
                node.setFrame(frame);
              })
              .startAnimation(delay);
            node
              .animate(OPACITY_DURATION, AnimationCurve.EaseOut, () => {
                node.opacity = 1;
              })
              .startAnimation(delay);
          } else {
            node.opacity = 1;
          }
        }
      };

      openRafRef.current = requestAnimationFrame(animateOpen);
      return;
    }

    // Closing: top-down staggered collapse back into trailing right edge.
    if (scrim) {
      scrim
        .animate(CLOSE_DURATION, AnimationCurve.EaseIn, () => {
          scrim.opacity = 0;
        })
        .startAnimation();
    }
    const closingEntries: Array<{
      key: "photo" | "camera";
      node: ViewRef | null;
      delay: number;
    }> = [
      { key: "photo", node: photoItem, delay: 0 },
      { key: "camera", node: cameraItem, delay: CLOSE_STAGGER },
    ];
    for (const { key, node, delay } of closingEntries) {
      if (!node) {
        continue;
      }
      const frame = itemFramesRef.current[key] ?? node.getFrame();
      if (frame.width > 0 && frame.height > 0) {
        node
          .animate(CLOSE_DURATION, AnimationCurve.EaseIn, () => {
            node.setFrame({
              x: frame.x + frame.width - 1,
              y: frame.y,
              width: 1,
              height: frame.height,
            });
          })
          .startAnimation(delay);
      }
      node
        .animate(OPACITY_DURATION, AnimationCurve.EaseIn, () => {
          node.opacity = 0;
        })
        .startAnimation(delay);
    }
  }, [menu, reduced]);

  const tabs = [
    {
      index: 0,
      testID: "tab-saved",
      icon: "Bookmark" as const,
      contentRef: savedContentRef,
      iconRef: savedIconRef,
      label: messages.tabs.saved,
    },
    {
      index: 1,
      testID: "tab-discover",
      icon: "Compass" as const,
      contentRef: discoverContentRef,
      iconRef: discoverIconRef,
      label: messages.tabs.discover,
    },
  ];

  return (
    <View
      layout={{
        position: "absolute",
        bottom: 0,
        left: insets.left,
        right: insets.right,
        ...(menu === "closed" ? { height: 76 + insets.bottom } : { top: 0 }),
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: insets.bottom + 12,
      }}
    >
      {menu !== "closed" && (
        <View
          ref={scrimRef}
          layout={fillLayout}
          style={{ background: "#000000", opacity: reduced ? 0.25 : 0 }}
        >
          <Tap label={closeLabel} on={closeMenu} layout={fillLayout} />
        </View>
      )}
      <View layout={{ width: DOCK_WIDTH, gap: MENU_OFFSET }}>
        {menu !== "closed" && (
          <View layout={{ alignItems: "flex-end", gap: ITEM_GAP }}>
            <View
              ref={photoItemRef}
              layout={{
                height: ITEM_HEIGHT,
                overflow: "hidden",
                justifyContent: "center",
              }}
              style={{
                cornerRadius: ITEM_RADIUS,
                background: c.selected,
                opacity: reduced ? 1 : 0,
              }}
            >
              <Tap
                testID="dock-photo"
                label={messages.sheets.add.choosePhoto}
                on={() => {
                  closeMenu();
                  void engine.scan("photo").then((next) => {
                    if (next) {
                      sheets.openSheet(next);
                    }
                  });
                }}
                layout={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  height: ITEM_HEIGHT,
                  paddingHorizontal: 24,
                  gap: 8,
                }}
              >
                <Glyph name="Image" size={22} color={onContainer} />
                <Label font="item" color={onContainer} weight="medium" lines={1}>
                  {messages.sheets.add.choosePhoto}
                </Label>
              </Tap>
            </View>
            <View
              ref={cameraItemRef}
              layout={{
                height: ITEM_HEIGHT,
                overflow: "hidden",
                justifyContent: "center",
              }}
              style={{
                cornerRadius: ITEM_RADIUS,
                background: c.selected,
                opacity: reduced ? 1 : 0,
              }}
            >
              <Tap
                testID="dock-camera"
                label={messages.sheets.add.scanCamera}
                on={() => {
                  closeMenu();
                  sheets.openSheet({ kind: "scanner" });
                }}
                layout={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  height: ITEM_HEIGHT,
                  paddingHorizontal: 24,
                  gap: 8,
                }}
              >
                <Glyph name="Camera" size={22} color={onContainer} />
                <Label font="item" color={onContainer} weight="medium" lines={1}>
                  {messages.sheets.add.scanCamera}
                </Label>
              </Tap>
            </View>
          </View>
        )}
        <View
          layout={{
            flexDirection: "row",
            alignItems: "center",
            gap: DOCK_GAP,
          }}
        >
          <View
            layout={{
              flex: 1,
              flexDirection: "row",
              padding: PILL_PADDING,
              position: "relative",
            }}
            style={{
              cornerRadius: 28,
              background: dockColor,
              boxShadow: shadow,
            }}
          >
            <View
              ref={pillRef}
              isUserInteractionEnabled={false}
              layout={{
                position: "absolute",
                top: PILL_PADDING,
                bottom: PILL_PADDING,
                left: PILL_PADDING,
                width: TAB_WIDTH,
              }}
              style={{
                cornerRadius: 22,
                background: c.selected,
              }}
            />
            {tabs.map((tab) => {
              const active = index === tab.index;
              const tint = active ? onContainer : c.secondary;
              return (
                <Tap
                  key={tab.testID}
                  testID={tab.testID}
                  on={() => {
                    if (menu !== "closed") {
                      closeMenu();
                    }
                    onSelectTab(tab.index);
                  }}
                  layout={{
                    flex: 1,
                    alignItems: "center",
                    justifyContent: "center",
                    height: 44,
                    paddingHorizontal: 4,
                  }}
                >
                  <View
                    ref={tab.contentRef}
                    layout={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: TAB_ICON_GAP,
                    }}
                  >
                    <View
                      ref={tab.iconRef}
                      layout={{ width: TAB_ICON_SIZE, height: TAB_ICON_SIZE }}
                    >
                      <Glyph
                        name={tab.icon}
                        size={TAB_ICON_SIZE}
                        color={onContainer}
                      />
                    </View>
                    <Label font="copy" weight="semibold" lines={1} color={tint}>
                      {tab.label}
                    </Label>
                  </View>
                </Tap>
              );
            })}
          </View>
          <View
            ref={fabRef}
            style={{
              boxShadow: shadow,
            }}
          >
            <Tap
              testID="add-qr"
              label={expanded ? closeLabel : messages.library.addQr}
              on={toggleMenu}
              layout={{
                width: FAB_SIZE,
                height: FAB_SIZE,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View ref={fabIconRef}>
                <Glyph
                  name="Plus"
                  size={24}
                  color={expanded ? c.onFill : onContainer}
                />
              </View>
            </Tap>
          </View>
        </View>
      </View>
    </View>
  );
}
