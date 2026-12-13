import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";

import { useActivePolling } from "./use-active-polling";

describe("useActivePolling", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reloads every 5 seconds while active and stops once it is not", async () => {
    const active = ref(true);
    const load = vi.fn(async () => {
      if (load.mock.calls.length === 2) active.value = false;
    });
    const scope = effectScope();
    scope.run(() => useActivePolling(load, () => active.value));
    await nextTick();

    await vi.advanceTimersByTimeAsync(4_999);
    expect(load).toHaveBeenCalledTimes(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(load).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(load).toHaveBeenCalledTimes(2);
    scope.stop();
  });

  it("starts again when the state turns active, and stops with its scope", async () => {
    const active = ref(false);
    const load = vi.fn(async () => {});
    const scope = effectScope();
    scope.run(() => useActivePolling(load, () => active.value));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(load).toHaveBeenCalledTimes(0);

    active.value = true;
    await nextTick();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(load).toHaveBeenCalledTimes(1);

    scope.stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("keeps polling after a failed load", async () => {
    const load = vi.fn(async () => {
      throw new Error("offline");
    });
    const scope = effectScope();
    scope.run(() => useActivePolling(load, () => true));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(load).toHaveBeenCalledTimes(2);
    scope.stop();
  });
});
