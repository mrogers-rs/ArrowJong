/** Progress saved on this device only. Every access is guarded: private mode can throw. */
export interface Progress {
  /** Highest level the player may open. */
  unlocked: number;
  stars: Record<number, number>;
  sound: boolean;
  seenIntros: string[];
  endlessBest: number;
  endlessSeed: number;
}

const KEY = 'arrowjong.progress.v1';

export const defaultProgress = (): Progress => ({
  unlocked: 1,
  stars: {},
  sound: true,
  seenIntros: [],
  endlessBest: 0,
  endlessSeed: 1,
});

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultProgress();
    return { ...defaultProgress(), ...(JSON.parse(raw) as Partial<Progress>) };
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable: progress lasts for this visit only */
  }
}
