import {
  useState,
  useRef,
  useEffect,
  type RefObject,
  type KeyboardEvent,
} from "react";
import type { Mode } from "../rally-core/data";
import type { RallyWorld } from "./world";
import type { SetupPanel } from "./setup-options";

type MenuAction = "next" | "previous" | "activate" | "back" | "left" | "right";
function activeMenu(game: HTMLElement | null) {
  const menus = game?.querySelectorAll<HTMLElement>("[data-rally-menu]");
  return menus?.[menus.length - 1];
}
function items(menu: HTMLElement) {
  return Array.from(
    menu.querySelectorAll<HTMLElement>(
      "button:not(:disabled),summary,input:not(:disabled),select:not(:disabled),a[href],[data-time-list]",
    ),
  ).filter((el) => el.getClientRects().length > 0 && !el.closest("[inert]"));
}

function moveFocus(
  menu: HTMLElement | undefined,
  action: Exclude<MenuAction, "back">,
) {
  if (!menu) return;
  if (menu.dataset.carousel && action !== "activate") {
    menu
      .querySelector<HTMLButtonElement>(
        action === "next" || action === "right"
          ? "[data-carousel-next]"
          : "[data-carousel-previous]",
      )
      ?.click();
    return;
  }
  const buttons = items(menu);
  if (!buttons.length) return;
  const current = buttons.indexOf(document.activeElement as HTMLElement);
  if (action === "activate") {
    const target =
      current < 0
        ? buttons.find((el) => el.hasAttribute("data-menu-default")) ||
          buttons[0]
        : buttons[current];
    target.focus();
    if (
      target.tagName === "BUTTON" ||
      target.tagName === "A" ||
      target.tagName === "SUMMARY"
    )
      target.click();
    else if (target instanceof HTMLSelectElement) {
      target.selectedIndex = (target.selectedIndex + 1) % target.options.length;
      target.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return;
  }
  if (
    buttons[current]?.hasAttribute("data-time-list") &&
    (action === "previous" || action === "next")
  ) {
    const list = buttons[current],
      down = action === "next";
    if (
      down
        ? list.scrollTop + list.clientHeight < list.scrollHeight - 1
        : list.scrollTop > 1
    ) {
      list.scrollBy({
        top: (down ? 1 : -1) * Math.max(60, list.clientHeight * 0.75),
      });
      return;
    }
  }
  if (current >= 0) {
    const origin = buttons[current].getBoundingClientRect();
    const horizontal = action === "left" || action === "right",
      sign = action === "left" || action === "previous" ? -1 : 1;

    let closest: HTMLElement | undefined;
    let best = Infinity;
    for (const el of buttons) {
      const r = el.getBoundingClientRect(),
        x = r.left + r.width / 2 - origin.left - origin.width / 2,
        y = r.top + r.height / 2 - origin.top - origin.height / 2;
      const forward = sign * (horizontal ? x : y),
        across = Math.abs(horizontal ? y : x);

      const score = forward + across * 2;
      if (forward > 4 && score < best) {
        closest = el;
        best = score;
      }
    }
    if (closest) {
      closest.focus();
      return;
    }
    if (horizontal) return;
  }
  const next =
    current < 0
      ? action === "next"
        ? 0
        : buttons.length - 1
      : (current + (action === "next" ? 1 : -1) + buttons.length) %
        buttons.length;
  buttons[next].focus();
}

export function useMenuState() {
  const menuAction = useRef<(action: MenuAction) => void>(() => {});
  const [installHelp, setInstallHelp] = useState(false);
  const [events, setEvents] = useState(false);
  const [allBoards, setAllBoards] = useState(false);
  const [settingsPanel, setSettingsPanel] = useState(false);
  const setupReturn = useRef<HTMLButtonElement | null>(null);
  const [carPanel, setCarPanel] = useState(false);
  const [setupPanel, setSetupPanel] = useState(false);
  const [leaderboard, setLeaderboard] = useState(false);
  const [optionPanel, setOptionPanel] = useState<SetupPanel | null>(null);
  const optionOpener = useRef<HTMLButtonElement | null>(null);
  const openOptions = (
    panel: NonNullable<typeof optionPanel>,
    button: HTMLButtonElement,
  ) => {
    optionOpener.current = button;
    setOptionPanel(panel);
  };
  const closeOptions = () => {
    setOptionPanel(null);
    requestAnimationFrame(() => optionOpener.current?.focus());
  };

  const open = Boolean(
    carPanel ||
    optionPanel ||
    setupPanel ||
    leaderboard ||
    installHelp ||
    events ||
    allBoards ||
    settingsPanel,
  );
  function resetMenus() {
    setCarPanel(false);
    setEvents(false);
    setSettingsPanel(false);
    setAllBoards(false);
    setLeaderboard(false);
    setOptionPanel(null);
    setInstallHelp(false);
    setSetupPanel(false);
  }
  return {
    menuAction,
    open,
    resetMenus,
    setCarPanel,
    installHelp,
    setInstallHelp,
    events,
    setEvents,
    allBoards,
    setAllBoards,
    settingsPanel,
    setSettingsPanel,
    setupReturn,
    carPanel,
    setupPanel,
    setSetupPanel,
    leaderboard,
    setLeaderboard,
    optionPanel,
    openOptions,
    closeOptions,
  };
}

export function useMenuNavigation(
  game: RefObject<HTMLDivElement | null>,
  api: RefObject<RallyWorld | null>,
  menus: ReturnType<typeof useMenuState>,
  mode: Mode,
  ready: boolean,
  garageShown: boolean,
  watchingReplay: boolean,
  backFromReplay: () => void,
  closeSetup: () => void,
  mainMenu: () => void,
) {
  const {
    menuAction,
    open,
    setupReturn,
    carPanel,
    setupPanel,
    optionPanel,
    settingsPanel,
    leaderboard,
    installHelp,
    events,
    allBoards,
    setAllBoards,
    setEvents,
    setLeaderboard,
    setSettingsPanel,
    setInstallHelp,
    closeOptions,
  } = menus;
  const wasWatching = useRef(false);
  menuAction.current = (action) => {
    if (action === "back") {
      if (watchingReplay) {
        backFromReplay();
        return;
      }
      const nestedBack = activeMenu(
        game.current,
      )?.querySelector<HTMLButtonElement>("[data-menu-back]");
      if (nestedBack) {
        nestedBack.click();
        return;
      }
      if (events) setEvents(false);
      else if (allBoards) setAllBoards(false);
      else if (optionPanel) closeOptions();
      else if (setupPanel) closeSetup();
      else if (leaderboard) setLeaderboard(false);
      else if (settingsPanel) setSettingsPanel(false);
      else if (installHelp) setInstallHelp(false);
      else if (api.current?.mode === "paused") api.current.pause();
      else if (api.current?.mode === "finished") mainMenu();
      return;
    }

    const menu = activeMenu(game.current);
    if (watchingReplay && menu?.dataset.idle) {
      menu.dispatchEvent(new Event("replayactivity"));
      if (action === "activate") return;
    }
    moveFocus(menu, action);
  };
  useEffect(() => {
    if (api.current) api.current.menuOpen = open;
    const menu = activeMenu(game.current);
    const returning = wasWatching.current && !watchingReplay;
    wasWatching.current = watchingReplay;
    const opener = returning
      ? menu?.querySelector<HTMLElement>("[data-watch-replay]")
      : null;
    if (
      !carPanel &&
      !setupPanel &&
      !events &&
      setupReturn.current?.isConnected &&
      mode === "garage"
    ) {
      // Wait until the dialog observer has removed inert from the garage.
      const trigger = setupReturn.current;
      // Visibility may lag the inert change while the garage reappears.
      // Retry only while focus is unclaimed, never after another interaction.
      let frame = requestAnimationFrame(restore);
      let attempts = 0;
      function restore() {
        if (document.activeElement === document.body && trigger.isConnected) {
          trigger.focus({ preventScroll: true });
          if (document.activeElement === document.body && ++attempts < 12) {
            frame = requestAnimationFrame(restore);
            return;
          }
        }
        setupReturn.current = null;
      }
      return () => cancelAnimationFrame(frame);
    }
    (
      opener ||
      menu?.querySelector<HTMLElement>("[data-menu-default]") ||
      menu?.querySelector<HTMLElement>("button")
    )?.focus();
  }, [
    api,
    game,
    open,
    setupReturn,
    mode,
    watchingReplay,
    optionPanel,
    carPanel,
    setupPanel,
    leaderboard,
    installHelp,
    ready,
    garageShown,
    events,
    allBoards,
    settingsPanel,
  ]);

  function onMenuKey(event: KeyboardEvent<HTMLElement>) {
    if (!open && mode !== "garage" && mode !== "paused" && mode !== "finished")
      return;
    if (
      (event.target as HTMLElement).matches("input,select,textarea") &&
      event.key !== "Tab"
    )
      return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      event.stopPropagation();
      menuAction.current(event.key === "ArrowLeft" ? "left" : "right");
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      menuAction.current(event.key === "ArrowDown" ? "next" : "previous");
    }

    if (event.key === "Tab" && (open || mode === "paused")) {
      const menu = activeMenu(game.current);
      if (!menu) return;
      const buttons = items(menu);
      if (!buttons.length) return;
      event.preventDefault();
      const current = buttons.indexOf(document.activeElement as HTMLElement);
      const index =
        current < 0
          ? event.shiftKey
            ? buttons.length - 1
            : 0
          : (current + (event.shiftKey ? -1 : 1) + buttons.length) %
            buttons.length;
      buttons[index].focus();
    }
  }
  return onMenuKey;
}
