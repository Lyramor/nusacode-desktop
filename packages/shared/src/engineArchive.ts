// oxlint-disable effecttsgo/node-builtin-import -- a byte-level tar stream parser writing through sync file handles; the app calls it once per engine version.
// The NusaCode engine ships in the desktop app as one gzipped tar (Windows installs have a payload
// file limit) and is unpacked into the data dir on first use. Writer and reader live together so
// they agree on the format: ustar files and folders, with a pax `path` record for long names.
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import * as NodeStream from "node:stream";
import * as NodeStreamPromises from "node:stream/promises";
import * as NodeTimersPromises from "node:timers/promises";
import * as NodeZlib from "node:zlib";

export const ENGINE_MANIFEST_NAME = "engine.json";
export const ENGINE_ARCHIVE_NAME = "nusacode-engine.tar.gz";

export interface EngineManifest {
  readonly name: string;
  readonly version: string;
  readonly source: string;
  readonly ref: string;
  readonly commit: string;
  readonly archive: string;
  readonly sha256: string;
  readonly files: number;
}

const BLOCK = 512;

const writeOctal = (header: Buffer, offset: number, length: number, value: number) => {
  header.write(value.toString(8).padStart(length - 1, "0") + "\0", offset, length, "ascii");
};

const tarHeader = (name: string, type: "0" | "5" | "x", size: number, mode: number) => {
  const header = Buffer.alloc(BLOCK);
  header.write(name, 0, 100, "utf8");
  writeOctal(header, 100, 8, mode);
  writeOctal(header, 108, 8, 0);
  writeOctal(header, 116, 8, 0);
  writeOctal(header, 124, 12, size);
  writeOctal(header, 136, 12, 0);
  header.fill(" ", 148, 156);
  header.write(type, 156, 1, "ascii");
  header.write("ustar\x0000", 257, 8, "ascii");
  let checksum = 0;
  for (const byte of header) checksum += byte;
  header.write(checksum.toString(8).padStart(6, "0") + "\0 ", 148, 8, "ascii");
  return header;
};

const padding = (size: number) => Buffer.alloc((BLOCK - (size % BLOCK)) % BLOCK);

/** A pax record's length prefix counts its own digits, so settle it by iterating. */
const paxRecord = (key: string, value: string) => {
  const body = ` ${key}=${value}\n`;
  let length = Buffer.byteLength(body);
  while (String(length).length + Buffer.byteLength(body) !== length) {
    length = String(length).length + Buffer.byteLength(body);
  }
  return Buffer.from(`${length}${body}`, "utf8");
};

function* entryBlocks(name: string, type: "0" | "5", size: number, mode: number) {
  if (Buffer.byteLength(name) > 100) {
    const record = paxRecord("path", name);
    yield tarHeader("PaxHeader", "x", record.length, 0o644);
    yield record;
    yield padding(record.length);
  }
  yield tarHeader(name, type, size, mode);
}

/** Every directory and file under `root`, sorted, as archive names. Links are refused. */
const listTree = async (root: string): Promise<ReadonlyArray<string>> => {
  const out: string[] = [];
  const walk = async (relative: string) => {
    const entries = await NodeFSP.readdir(NodePath.join(root, relative), { withFileTypes: true });
    entries.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
    for (const entry of entries) {
      const name = relative === "" ? entry.name : `${relative}/${entry.name}`;
      if (entry.isDirectory()) {
        out.push(`${name}/`);
        await walk(name);
      } else if (entry.isFile()) {
        out.push(name);
      } else {
        throw new Error(`The engine payload may only hold files and folders, not ${name}`);
      }
    }
  };
  await walk("");
  return out;
};

/** Writes `sourceDir` as a gzipped tar. Byte-identical for identical trees: no times or owners. */
export const writeEngineArchive = async (
  sourceDir: string,
  archivePath: string,
): Promise<{ readonly sha256: string; readonly files: number }> => {
  const names = await listTree(sourceDir);
  let files = 0;
  async function* blocks() {
    for (const name of names) {
      if (name.endsWith("/")) {
        yield* entryBlocks(name, "5", 0, 0o755);
        continue;
      }
      const filePath = NodePath.join(sourceDir, ...name.split("/"));
      const stat = await NodeFSP.stat(filePath);
      yield* entryBlocks(name, "0", stat.size, stat.mode & 0o111 ? 0o755 : 0o644);
      yield await NodeFSP.readFile(filePath);
      yield padding(stat.size);
      files += 1;
    }
    yield Buffer.alloc(BLOCK * 2);
  }
  await NodeStreamPromises.pipeline(
    NodeStream.Readable.from(blocks()),
    NodeZlib.createGzip({ level: 9 }),
    NodeFS.createWriteStream(archivePath),
  );
  return { sha256: await sha256File(archivePath), files };
};

export const sha256File = async (filePath: string) => {
  const hash = NodeCrypto.createHash("sha256");
  await NodeStreamPromises.pipeline(NodeFS.createReadStream(filePath), hash);
  return hash.digest("hex");
};

const readString = (header: Buffer, offset: number, length: number) => {
  const field = header.subarray(offset, offset + length);
  const end = field.indexOf(0);
  return field.subarray(0, end < 0 ? length : end).toString("utf8");
};

const readOctal = (header: Buffer, offset: number, length: number) => {
  const text = readString(header, offset, length).trim();
  return text === "" ? 0 : Number.parseInt(text, 8);
};

const parsePaxPath = (records: Buffer) => {
  let path: string | undefined;
  let offset = 0;
  while (offset < records.length) {
    const space = records.indexOf(0x20, offset);
    const length = Number.parseInt(records.subarray(offset, space).toString("ascii"), 10);
    if (space < 0 || !Number.isSafeInteger(length) || length <= 0) break;
    const record = records.subarray(space + 1, offset + length - 1).toString("utf8");
    const equals = record.indexOf("=");
    if (record.slice(0, equals) === "path") path = record.slice(equals + 1);
    offset += length;
  }
  return path;
};

/** Resolves an archive name inside `root`, refusing anything that would land outside it. */
const safeTarget = (root: string, name: string) => {
  const segments = name.split("/").filter((segment) => segment !== "" && segment !== ".");
  if (segments.length === 0 || name.startsWith("/") || name.includes("\\")) {
    throw new Error(`Unsafe path in engine archive: ${name}`);
  }
  if (segments.some((segment) => segment === ".." || segment.includes(":"))) {
    throw new Error(`Unsafe path in engine archive: ${name}`);
  }
  return NodePath.join(root, ...segments);
};

/**
 * Unpacks an archive made by `writeEngineArchive` into `destination`, which must be empty, and
 * fails unless the archive's SHA-256 matches. A failure leaves a partial tree for the caller to
 * delete, so extract into a scratch directory and rename it into place afterwards.
 */
const extractEngineArchive = async (
  archivePath: string,
  destination: string,
  expectedSha256: string,
) => {
  const hash = NodeCrypto.createHash("sha256");
  const header = Buffer.alloc(BLOCK);
  let headerFill = 0;
  let remaining = 0;
  let pad = 0;
  let fd: number | undefined;
  let pax: Buffer[] | undefined;
  let paxPath: string | undefined;
  let ended = false;

  const closeEntry = () => {
    if (fd !== undefined) NodeFS.closeSync(fd);
    fd = undefined;
    if (pax !== undefined) paxPath = parsePaxPath(Buffer.concat(pax));
    pax = undefined;
  };

  const startEntry = () => {
    if (header.every((byte) => byte === 0)) {
      ended = true;
      return;
    }
    const type = String.fromCharCode(header[156] ?? 0);
    remaining = readOctal(header, 124, 12);
    pad = (BLOCK - (remaining % BLOCK)) % BLOCK;
    if (type === "x") {
      pax = [];
      return;
    }
    const prefix = readString(header, 345, 155);
    const name = paxPath ?? (prefix ? `${prefix}/` : "") + readString(header, 0, 100);
    paxPath = undefined;
    // Global pax records carry nothing a file and folder tree needs.
    if (type === "g") return;
    const target = safeTarget(destination, name);
    if (type === "5") {
      NodeFS.mkdirSync(target, { recursive: true });
      return;
    }
    if (type !== "0" && type !== "\0") {
      throw new Error(`Unsupported entry type '${type}' for ${name} in engine archive`);
    }
    NodeFS.mkdirSync(NodePath.dirname(target), { recursive: true });
    fd = NodeFS.openSync(target, "wx", readOctal(header, 100, 8) & 0o111 ? 0o755 : 0o644);
  };

  try {
    await NodeStreamPromises.pipeline(
      NodeFS.createReadStream(archivePath),
      new NodeStream.Transform({
        transform(chunk: Buffer, _encoding, callback) {
          hash.update(chunk);
          callback(null, chunk);
        },
      }),
      NodeZlib.createGunzip(),
      async (source: AsyncIterable<Buffer>) => {
        // Keeps reading past the end-of-archive blocks: the hash covers the whole file.
        for await (const chunk of source) {
          let offset = 0;
          while (offset < chunk.length && !ended) {
            if (remaining > 0) {
              const take = Math.min(remaining, chunk.length - offset);
              const slice = chunk.subarray(offset, offset + take);
              if (fd !== undefined) NodeFS.writeSync(fd, slice);
              else pax?.push(Buffer.from(slice));
              remaining -= take;
              offset += take;
              if (remaining === 0) closeEntry();
            } else if (pad > 0) {
              const skip = Math.min(pad, chunk.length - offset);
              pad -= skip;
              offset += skip;
            } else {
              const take = Math.min(BLOCK - headerFill, chunk.length - offset);
              chunk.copy(header, headerFill, offset, offset + take);
              headerFill += take;
              offset += take;
              if (headerFill === BLOCK) {
                headerFill = 0;
                startEntry();
                if (remaining === 0) closeEntry();
              }
            }
          }
        }
      },
    );
  } finally {
    if (fd !== undefined) NodeFS.closeSync(fd);
  }
  if (!ended) throw new Error("The engine archive is truncated");
  const actual = hash.digest("hex");
  if (actual !== expectedSha256) {
    throw new Error(
      `The engine archive is damaged (SHA-256 ${actual}, expected ${expectedSha256})`,
    );
  }
};

const SHA256_PATTERN = /^[0-9a-f]{64}$/;

export const readEngineManifest = async (bundleDir: string): Promise<EngineManifest> => {
  const manifest = JSON.parse(
    await NodeFSP.readFile(NodePath.join(bundleDir, ENGINE_MANIFEST_NAME), "utf8"),
  ) as Partial<EngineManifest>;
  if (
    typeof manifest.sha256 !== "string" ||
    !SHA256_PATTERN.test(manifest.sha256) ||
    typeof manifest.archive !== "string" ||
    NodePath.basename(manifest.archive) !== manifest.archive
  ) {
    throw new Error(`${ENGINE_MANIFEST_NAME} in ${bundleDir} is invalid`);
  }
  return manifest as EngineManifest;
};

const RENAME_ATTEMPTS = 10;

/** Antivirus scanners on Windows hold fresh files open for a moment, which blocks the rename. */
const renameWithRetry = async (from: string, to: string) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await NodeFSP.rename(from, to);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      const locked = code === "EPERM" || code === "EACCES" || code === "EBUSY";
      if (!locked || attempt >= RENAME_ATTEMPTS) throw error;
      await NodeTimersPromises.setTimeout(attempt * 100);
    }
  }
};

const exists = (filePath: string) =>
  NodeFSP.access(filePath).then(
    () => true,
    () => false,
  );

/**
 * Makes sure the engine in `bundleDir` is unpacked under `engineRoot` and returns its launcher.
 * Each archive gets its own folder named after its hash, so an app update unpacks next to the
 * old engine instead of over it; older folders are removed once the new one is in place.
 */
export const ensureEngineExtracted = async (input: {
  readonly bundleDir: string;
  readonly engineRoot: string;
}): Promise<string> => {
  const manifest = await readEngineManifest(input.bundleDir);
  const id = manifest.sha256.slice(0, 16);
  const target = NodePath.join(input.engineRoot, id);
  const launcher = NodePath.join(target, "bin", "nusacode.js");
  if (await exists(launcher)) return launcher;

  await NodeFSP.mkdir(input.engineRoot, { recursive: true });
  const scratch = await NodeFSP.mkdtemp(NodePath.join(input.engineRoot, ".extract-"));
  try {
    await extractEngineArchive(
      NodePath.join(input.bundleDir, manifest.archive),
      scratch,
      manifest.sha256,
    );
    // A half-written folder from an older build would block the rename and is never used.
    await NodeFSP.rm(target, { recursive: true, force: true });
    await renameWithRetry(scratch, target);
  } catch (error) {
    await NodeFSP.rm(scratch, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }

  for (const entry of await NodeFSP.readdir(input.engineRoot)) {
    if (entry === id) continue;
    await NodeFSP.rm(NodePath.join(input.engineRoot, entry), {
      recursive: true,
      force: true,
    }).catch(() => undefined);
  }
  if (!(await exists(launcher))) {
    throw new Error(`The engine archive has no bin/nusacode.js (${manifest.archive})`);
  }
  return launcher;
};
