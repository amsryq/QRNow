import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Application, View, processColor } from "nitro-ui-renderer";
import type { EdgeInsets, ViewRef } from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import { useBackPress } from "../../native/bindings";
import { haptic } from "../../native/store";
import { useMessages } from "../../i18n/Localization";
import {
  exitMs,
  spring,
  springs,
  stagger,
  timed,
  tween,
} from "../../ui/theme/motion";
import { useTheme } from "../../ui/theme/ThemeProvider";
import { shape, space, spacing } from "../../ui/theme/tokens";
import { Glyph } from "../../ui/components/Glyph";
import { Label } from "../../ui/components/Label";
import { Tap } from "../../ui/components/Tap";
import { fillLayout } from "../../ui/theme/layout";
import { ReducedMotion } from "../../ui/components/MotionPreference";

const DOCK_WIDTH = 288;
const FAB_SIZE = 56;
const DOCK_GAP = spacing.sm;
const PILL_PADDING = 6;
const TAB_WIDTH = (DOCK_WIDTH - FAB_SIZE - DOCK_GAP - PILL_PADDING * 2) / 2;
const TAB_ICON_SIZE = 18;
const TAB_ICON_GAP = 6;
const INACTIVE_SHIFT_X = -(TAB_ICON_SIZE + TAB_ICON_GAP) / 2;

// M3 Expressive FAB menu geometry (matching md3.io/components/fab-menu/).
const FAB_CLOSED_RADIUS = shape.large;
const FAB_OPEN_RADIUS = shape.extraLarge;
const ITEM_HEIGHT = 56;
const ITEM_RADIUS = shape.extraLarge;
const ITEM_GAP = spacing.xs;
const MENU_OFFSET = spacing.sm;
const MENU_EXIT_MS = exitMs(timed.exitFast) + Math.round(stagger.close * 1000);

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

  const closeLabel = messages.app.closeMenu;
  const shadow = Application.supportsShadows
    ? [
        {
          offsetX: 0,
          offsetY: 4,
          blurRadius: 12,
          color: dark ? "rgba(0,0,0,0.45)" : "rgba(20,33,61,0.16)",
        },
      ]
    : undefined;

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
    }, MENU_EXIT_MS);
  }, [clearScheduled, reduced]);

  const toggleMenu = useCallback(() => {
    haptic("tap");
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
        spring(pill, springs.fastSpatial, false, () => {
          pill.setTranslation(targetX, 0, 0);
          pill.setScale(1, 1, 1);
        });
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
          const content = tab.content;
          spring(content, springs.fastSpatial, false, () => {
            content.setTranslation(contentX, 0, 0);
          });
        }
        if (tab.icon) {
          const icon = tab.icon;
          spring(
            icon,
            tab.active ? springs.fastSpatial : springs.defaultEffects,
            false,
            () => {
              icon.opacity = iconOpacity;
              icon.setScale(iconScale, iconScale, 1);
              icon.setTranslation(iconX, 0, 0);
            },
          );
        }
      }
    }
  }, [index, reduced]);

  // M3 Expressive FAB morph: rounded-square (16dp) primaryContainer <-> circular (28dp) primary + 45deg rotation.
  useLayoutEffect(() => {
    const fab = fabRef.current;
    const icon = fabIconRef.current;
    const targetRadius = expanded ? FAB_OPEN_RADIUS : FAB_CLOSED_RADIUS;
    const targetRotation = expanded ? 45 : 0;
    const targetColor = processColor(expanded ? c.primary : c.primaryContainer);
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
      spring(fab, springs.defaultSpatial, false, () => {
        fab.cornerRadius = targetRadius;
        fab.setBackgroundColor(targetColor);
      });
    }
    if (icon) {
      spring(icon, springs.fastSpatial, false, () => {
        icon.setRotation(targetRotation);
      });
    }
  }, [expanded, reduced, c.primary, c.primaryContainer]);

  // M3 Expressive FAB menu items: right-anchored horizontal spring expansion + opacity + stagger.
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
        tween(scrim, timed.scrimIn, false, () => {
          scrim.opacity = 0.25;
        });
      }

      const animateOpen = () => {
        openRafRef.current = undefined;
        const entries: Array<{
          key: "camera" | "photo";
          node: ViewRef | null;
          delay: number;
        }> = [
          { key: "camera", node: cameraItemRef.current, delay: 0 },
          { key: "photo", node: photoItemRef.current, delay: stagger.open },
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
            spring(
              node,
              springs.fastSpatial,
              false,
              () => {
                node.setFrame(frame);
              },
              delay,
            );
            tween(
              node,
              timed.scrimIn,
              false,
              () => {
                node.opacity = 1;
              },
              delay,
            );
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
      tween(scrim, timed.exitFast, false, () => {
        scrim.opacity = 0;
      });
    }
    const closingEntries: Array<{
      key: "photo" | "camera";
      node: ViewRef | null;
      delay: number;
    }> = [
      { key: "photo", node: photoItem, delay: 0 },
      { key: "camera", node: cameraItem, delay: stagger.close },
    ];
    for (const { key, node, delay } of closingEntries) {
      if (!node) {
        continue;
      }
      const frame = itemFramesRef.current[key] ?? node.getFrame();
      if (frame.width > 0 && frame.height > 0) {
        tween(
          node,
          timed.exitFast,
          false,
          () => {
            node.setFrame({
              x: frame.x + frame.width - 1,
              y: frame.y,
              width: 1,
              height: frame.height,
            });
          },
          delay,
        );
      }
      tween(
        node,
        timed.exitFast,
        false,
        () => {
          node.opacity = 0;
        },
        delay,
      );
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
        ...(menu === "closed"
          ? { height: space.dockClearance + insets.bottom }
          : { top: 0 }),
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: insets.bottom + spacing.md,
      }}
    >
      <View
        isUserInteractionEnabled={false}
        layout={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: space.dockClearance + insets.bottom,
        }}
        style={{
          background: {
            type: "linear-gradient",
            colors: [c.surface + "00", c.surface + "99", c.surface],
          },
        }}
      />
      {menu !== "closed" && (
        <View
          ref={scrimRef}
          layout={fillLayout}
          style={{ background: c.scrim, opacity: reduced ? 0.25 : 0 }}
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
                background: c.primaryContainer,
                opacity: reduced ? 1 : 0,
              }}
            >
              <Tap
                feedback="pill"
                stateLayerColor={c.onPrimaryContainer}
                testID="dock-photo"
                label={messages.sheets.add.choosePhoto}
                on={() => {
                  haptic("tap");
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
                  paddingHorizontal: spacing.xxl,
                  gap: spacing.sm,
                }}
                style={{ cornerRadius: ITEM_RADIUS }}
              >
                <Glyph name="Image" size={22} color={c.onPrimaryContainer} />
                <Label
                  font="titleMedium"
                  color={c.onPrimaryContainer}
                  lines={1}
                >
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
                background: c.primaryContainer,
                opacity: reduced ? 1 : 0,
              }}
            >
              <Tap
                feedback="pill"
                stateLayerColor={c.onPrimaryContainer}
                testID="dock-camera"
                label={messages.sheets.add.scanCamera}
                on={() => {
                  haptic("tap");
                  closeMenu();
                  sheets.openSheet({ kind: "scanner" });
                }}
                layout={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  height: ITEM_HEIGHT,
                  paddingHorizontal: spacing.xxl,
                  gap: spacing.sm,
                }}
                style={{ cornerRadius: ITEM_RADIUS }}
              >
                <Glyph name="Camera" size={22} color={c.onPrimaryContainer} />
                <Label
                  font="titleMedium"
                  color={c.onPrimaryContainer}
                  lines={1}
                >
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
              cornerRadius: shape.extraLarge,
              background: c.surfaceContainerHigh,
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
                background: c.primaryContainer,
              }}
            />
            {tabs.map((tab) => {
              const active = index === tab.index;
              const tint = active ? c.onPrimaryContainer : c.onSurfaceVariant;
              return (
                <Tap
                  key={tab.testID}
                  feedback="pill"
                  stateLayerColor={tint}
                  testID={tab.testID}
                  on={() => {
                    if (menu !== "closed") {
                      closeMenu();
                    }
                    if (!active) {
                      haptic("selection");
                    }
                    onSelectTab(tab.index);
                  }}
                  layout={{
                    flex: 1,
                    alignItems: "center",
                    justifyContent: "center",
                    height: 44,
                    paddingHorizontal: spacing.xs,
                  }}
                  style={{ cornerRadius: 22 }}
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
                        color={c.onPrimaryContainer}
                      />
                    </View>
                    <Label font="labelLargeEmphasized" lines={1} color={tint}>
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
              feedback="pill"
              stateLayerColor={expanded ? c.onPrimary : c.onPrimaryContainer}
              testID="add-qr"
              label={expanded ? closeLabel : messages.library.addQr}
              on={toggleMenu}
              layout={{
                width: FAB_SIZE,
                height: FAB_SIZE,
                alignItems: "center",
                justifyContent: "center",
              }}
              style={{
                cornerRadius: expanded ? FAB_OPEN_RADIUS : FAB_CLOSED_RADIUS,
              }}
            >
              <View ref={fabIconRef}>
                <Glyph
                  name="Plus"
                  size={24}
                  color={expanded ? c.onPrimary : c.onPrimaryContainer}
                />
              </View>
            </Tap>
          </View>
        </View>
      </View>
    </View>
  );
}
