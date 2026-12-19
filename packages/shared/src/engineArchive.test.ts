// oxlint-disable effecttsgo/node-builtin-import -- builds real engine trees and archives on disk.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import { describe, expect, it } from "@effect/vitest";

import {
  ENGINE_ARCHIVE_NAME,
  ENGINE_MANIFEST_NAME,
  ensureEngineExtracted,
  writeEngineArchive,
} from "./engineArchive.ts";

// Longer than ustar's 100-byte name field, like the deepest paths in the engine's node_modules.
const LONG_PATH = `node_modules/${"@scope-with-a-long-name/".repeat(4)}dist/index.js`;

const makeBundle = async (root: string, launcher: string) => {
  const tree = NodePath.join(root, `tree-${launcher.length}`);
  const files: Record<string, string> = {
    "bin/nusacode.js": launcher,
    [LONG_PATH]: "module.exports = 1;\n",
    "node_modules/empty/index.js": "",
  };
  for (const [name, contents] of Object.entries(files)) {
    NodeFS.mkdirSync(NodePath.dirname(NodePath.join(tree, name)), { recursive: true });
    NodeFS.writeFileSync(NodePath.join(tree, name), contents);
  }
  NodeFS.mkdirSync(NodePath.join(tree, "config", "agents"), { recursive: true });
  const bundleDir = NodePath.join(root, `bundle-${launcher.length}`);
  NodeFS.mkdirSync(bundleDir, { recursive: true });
  const { sha256 } = await writeEngineArchive(tree, NodePath.join(bundleDir, ENGINE_ARCHIVE_NAME));
  NodeFS.writeFileSync(
    NodePath.join(bundleDir, ENGINE_MANIFEST_NAME),
    JSON.stringify({ archive: ENGINE_ARCHIVE_NAME, sha256 }),
  );
  return { bundleDir, files };
};

describe("ensureEngineExtracted", () => {
  it("unpacks the engine once per archive and replaces the previous one", async () => {
    const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3-engine-"));
    try {
      const engineRoot = NodePath.join(root, "engine");
      const first = await makeBundle(root, "// v1\n");
      const launcher = await ensureEngineExtracted({ bundleDir: first.bundleDir, engineRoot });
      const engineDir = NodePath.dirname(NodePath.dirname(launcher));
      for (const [name, contents] of Object.entries(first.files)) {
        expect(NodeFS.readFileSync(NodePath.join(engineDir, name), "utf8")).toBe(contents);
      }
      expect(NodeFS.statSync(NodePath.join(engineDir, "config", "agents")).isDirectory()).toBe(
        true,
      );
      expect(await ensureEngineExtracted({ bundleDir: first.bundleDir, engineRoot })).toBe(
        launcher,
      );

      const second = await makeBundle(root, "// v2, after an app update\n");
      const updated = await ensureEngineExtracted({ bundleDir: second.bundleDir, engineRoot });
      expect(NodeFS.readFileSync(updated, "utf8")).toBe("// v2, after an app update\n");
      expect(NodeFS.readdirSync(engineRoot)).toEqual([
        NodePath.basename(NodePath.dirname(NodePath.dirname(updated))),
      ]);
    } finally {
      NodeFS.rmSync(root, { recursive: true, force: true });
    }
  });

  it("refuses a damaged archive and leaves nothing half unpacked", async () => {
    const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3-engine-"));
    try {
      const engineRoot = NodePath.join(root, "engine");
      const { bundleDir } = await makeBundle(root, "// v1\n");
      const archivePath = NodePath.join(bundleDir, ENGINE_ARCHIVE_NAME);
      NodeFS.truncateSync(archivePath, NodeFS.statSync(archivePath).size - 40);

      await expect(ensureEngineExtracted({ bundleDir, engineRoot })).rejects.toThrow();
      expect(NodeFS.readdirSync(engineRoot)).toEqual([]);
    } finally {
      NodeFS.rmSync(root, { recursive: true, force: true });
    }
  });
});
