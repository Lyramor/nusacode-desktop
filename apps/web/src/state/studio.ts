import { WS_METHODS } from "@t3tools/contracts";
import {
  createEnvironmentRpcCommand,
  createEnvironmentRpcQueryAtomFamily,
} from "@t3tools/client-runtime/state/runtime";

import { connectionAtomRuntime } from "../connection/runtime";

export const studioSkills = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:studio:skills",
  tag: WS_METHODS.studioListSkills,
  staleTimeMs: 30_000,
  idleTtlMs: 5 * 60_000,
});

export const installStudioSkill = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:studio:install-skill",
  tag: WS_METHODS.studioInstallSkill,
});

export const askStudioQuestions = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:studio:ask-questions",
  tag: WS_METHODS.studioAskQuestions,
});

export const writeStudioBrief = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:studio:write-brief",
  tag: WS_METHODS.studioWriteBrief,
});

export const removeStudioSkill = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:studio:remove-skill",
  tag: WS_METHODS.studioRemoveSkill,
});
