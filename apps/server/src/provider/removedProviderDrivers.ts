import { isProviderDriverRemoved, type ProviderDriverKind } from "@t3tools/contracts";
import * as Context from "effect/Context";

/** Which drivers this build never runs. A reference, so tests still reach a removed driver's code. */
export class RemovedProviderDrivers extends Context.Reference<
  (driver: ProviderDriverKind) => boolean
>("t3/provider/RemovedProviderDrivers", {
  defaultValue: () => isProviderDriverRemoved,
}) {}
