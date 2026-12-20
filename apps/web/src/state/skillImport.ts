import { WS_METHODS } from "@t3tools/contracts";
import {
  createEnvironmentRpcCommand,
  createEnvironmentRpcQueryAtomFamily,
} from "@t3tools/client-runtime/state/runtime";

import { connectionAtomRuntime } from "../connection/runtime";

export const skillImportScan = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:skills:scan-imports",
  tag: WS_METHODS.skillsScanImports,
  staleTimeMs: 30_000,
  idleTtlMs: 5 * 60_000,
});

export const skillImport = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:skills:import",
  tag: WS_METHODS.skillsImport,
});
