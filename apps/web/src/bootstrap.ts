import { showBootError } from "./lib/bootError";
import { chunkLoadState, handleChunkLoadErrors } from "./lib/chunkReloadGuard";
import { startLaunchSplash } from "./launchSplash";

handleChunkLoadErrors();

// Safari has no Symbol.dispose, so a lowered `using` finds no disposer there and throws.
for (const name of ["dispose", "asyncDispose"] as const) {
  if (!(name in Symbol)) {
    Object.defineProperty(Symbol, name, { value: Symbol.for(`Symbol.${name}`) });
  }
}

// Before main loads, so the scene is already playing while the app's code downloads and parses.
const launchSplash = startLaunchSplash();

// Shared dev chunks need the React refresh preamble first. Catch failures before React mounts.
export const boot = import("./main")
  .then(({ startup, resolveLaunchSplashTagline }) => {
    launchSplash?.showTagline(resolveLaunchSplashTagline());
    return startup;
  })
  .catch((error: unknown) => {
    if (!chunkLoadState.reloadScheduled) showBootError(error);
  });
launchSplash?.leaveWhenReady(boot);
