import { flushSync } from "react-dom";
import "./welcomeNavigation.css";

let active: ViewTransition | undefined;
let latest = 0;

export function welcomeNavigation(move: () => void, direction: "forward" | "back", focus: string, throughDoor = false) {
  const id = ++latest;
  const root = document.documentElement;
  active?.skipTransition();
  function commit() {
    if (id !== latest) return;
    flushSync(move);
    if (throughDoor) window.scrollTo({ top: 0, behavior: "instant" });
    const target = document.querySelector<HTMLElement>(focus);
    if (!target) return;
    if (target.matches("h1")) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
  if (!document.startViewTransition || document.hidden || root.dataset.nfMotion === "reduced" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    delete root.dataset.nfWelcomeHandoff;
    commit();
    return;
  }
  root.dataset.nfWelcomeHandoff = throughDoor ? `door-${direction}` : direction;
  const inscription = throughDoor ? document.createElement("span") : undefined;
  if (inscription) {
    inscription.className = "wd-door-inscription";
    inscription.setAttribute("aria-hidden", "true");
    document.body.append(inscription);
  }
  if (throughDoor) window.scrollTo({ top: 0, behavior: "instant" });
  // Let destination entrances play through the live transition snapshot. Finishing
  // every CSS animation here skipped the typography, button and drawn-path reveals.
  const transition = document.startViewTransition(commit);
  active = transition;
  void transition.ready.catch(() => {}); // A second tap can interrupt this snapshot.
  const cleanup = () => {
    inscription?.remove();
    if (active !== transition) return;
    active = undefined;
    delete root.dataset.nfWelcomeHandoff;
  };
  void transition.finished.then(cleanup, cleanup);
}
