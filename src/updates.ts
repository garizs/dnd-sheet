import { create } from "zustand";
import { useStore } from "./state/store";

type Progress = { done: number; total: number };
type Status = "checking" | "current" | "installing" | "downloading" | "ready" | "applying" | "failed" | "offline" | "reload";
interface Updates {
  status: Status;
  files?: Progress;
  art?: Progress & { failed: boolean };
  cached: boolean;
}
export const useUpdates = create<Updates>(() => ({ status: "checking", cached: false }));
const set = useUpdates.setState;
const state = useUpdates.getState;
let registration: ServiceWorkerRegistration | undefined;
let installing: ServiceWorker | null = null;
let offered: ServiceWorker | null = null;
let checking = false;

export function applyUpdate() {
  const worker = registration?.waiting;
  if (!worker || state().status === "reload") {
    location.reload();
    return;
  }
  set({ status: "applying" });
  worker.postMessage({ type: "SKIP_WAITING" });
  // First install can finish while this page is still uncontrolled.
  worker.addEventListener("statechange", () => {
    if (worker.state === "activated" && !navigator.serviceWorker.controller) location.reload();
    if (worker.state === "redundant") set({ status: "failed" });
  });
}

function offer(worker: ServiceWorker) {
  set({ status: "ready" });
  if (worker === offered) return;
  offered = worker;
  useStore.getState().notify({
    text: "Новая версия готова", sticky: true, action: { label: "Обновить", run: applyUpdate },
  });
}

export function saveArt() {
  if (import.meta.env.VITE_STANDALONE_SHEET !== "true") return;
  const art = state().art;
  if (art?.failed) set({ art: { ...art, failed: false } });
  registration?.active?.postMessage({ type: "SAVE_ART" });
}

function active() {
  if (registration?.active?.state !== "activated") return;
  set({ cached: true });
  saveArt();
}

function watchInstall() {
  const worker = registration?.installing;
  if (!worker || worker === installing) return;
  installing = worker;
  set({ status: registration?.active ? "downloading" : "installing", files: undefined });
  worker.addEventListener("statechange", () => {
    if (worker !== installing) return;
    if (worker.state === "installed" && registration?.waiting === worker && registration.active) offer(worker);
    if (worker.state === "activated") {
      installing = null;
      if (state().status === "installing") {
        set({ status: "current" });
        active();
      }
    }
    if (worker.state === "redundant") {
      installing = null;
      if (registration?.waiting) offer(registration.waiting);
      else set({ status: navigator.onLine ? "failed" : "offline" });
    }
  });
  worker.postMessage({ type: "SHEET_PROGRESS" });
}

export async function checkUpdates() {
  if (checking || ["applying", "reload"].includes(state().status)) return;
  checking = true;
  try {
    if (!registration) {
      const url = import.meta.env.BASE_URL + "sw.js";
      registration = await navigator.serviceWorker.register(url, { updateViaCache: "none" });
      registration.addEventListener("updatefound", watchInstall);
      if (registration.active?.state === "activating") registration.active.addEventListener("statechange", active, { once: true });
      active();
    }
    if (registration.installing) return watchInstall();
    if (registration.waiting) return offer(registration.waiting);
    if (!navigator.onLine) return set({ status: "offline" });
    set({ status: "checking" });
    await registration.update();
    if (registration.waiting) offer(registration.waiting);
    else if (registration.installing) watchInstall();
    else if (state().status === "checking") set({ status: "current" });
  } catch {
    set({ status: navigator.onLine ? "failed" : "offline" });
  } finally {
    checking = false;
  }
}

export function startUpdates() {
  if (!("serviceWorker" in navigator)) return;
  const sw = navigator.serviceWorker;
  sw.addEventListener("message", ({ source, data }) => {
    if (source === installing && data?.type === "SHEET_PROGRESS") set({ files: data });
    if (source === registration?.active && data?.type === "ART_PROGRESS") set({ art: data });
  });
  sw.addEventListener("controllerchange", () => {
    // Only the tab where the player tapped "Обновить" may reload mid-session.
    if (state().status === "applying") location.reload();
    else set({ status: "reload" });
  });
  const resume = () => {
    void checkUpdates();
    const { cached, art } = state();
    if (cached && (!art || art.failed || art.done < art.total)) saveArt();
  };
  void checkUpdates();
  window.setInterval(checkUpdates, 60 * 60 * 1000);
  window.addEventListener("online", resume);
  window.addEventListener("offline", () => {
    if (state().status === "current") set({ status: "offline" });
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") resume();
  });
}
