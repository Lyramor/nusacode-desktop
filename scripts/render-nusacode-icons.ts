#!/usr/bin/env node

// Renders every tracked brand PNG and ICO from the NusaCode mark in scripts/lib/nusacode-mark.ts.
// This replaces export-brand-icons.ts on this fork: that one exports upstream's Icon Composer
// projects and needs Icon Composer installed.

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { Command, Flag } from "effect/cli";
import sharp from "sharp";

import { BRAND_ASSET_PATHS, DEVELOPMENT_PUBLIC_ICON_OVERRIDES } from "./lib/brand-assets.ts";
import { encodePngIco, WINDOWS_ICON_SIZES } from "./lib/icon-export.ts";
import { markSvg } from "./lib/nusacode-mark.ts";

const LOGO_SVG_PATH = "assets/prod/logo.svg";
const FAVICON_ICO_SIZES = [16, 32, 48] as const;
// At 32px and below the regular mark turns to mush, so those sizes get the bold variant.
const SMALL_ICON_MAX_SIZE = 32;

const VARIANTS = [
  {
    label: "production",
    background: "#08120e",
    outputs: {
      ios: BRAND_ASSET_PATHS.productionIosIconPng,
      macos: BRAND_ASSET_PATHS.productionMacIconPng,
      universal: BRAND_ASSET_PATHS.productionLinuxIconPng,
      appleTouch: BRAND_ASSET_PATHS.productionWebAppleTouchIconPng,
      webIcon192: BRAND_ASSET_PATHS.productionWebIcon192Png,
      webIcon512: BRAND_ASSET_PATHS.productionWebIcon512Png,
      favicon16: BRAND_ASSET_PATHS.productionWebFavicon16Png,
      favicon32: BRAND_ASSET_PATHS.productionWebFavicon32Png,
      faviconIco: BRAND_ASSET_PATHS.productionWebFaviconIco,
      windowsIco: BRAND_ASSET_PATHS.productionWindowsIconIco,
    },
  },
  {
    label: "development",
    background: "#0c3d2a",
    outputs: {
      ios: BRAND_ASSET_PATHS.developmentIosIconPng,
      macos: BRAND_ASSET_PATHS.developmentDesktopIconPng,
      universal: BRAND_ASSET_PATHS.developmentUniversalIconPng,
      appleTouch: BRAND_ASSET_PATHS.developmentWebAppleTouchIconPng,
      webIcon192: BRAND_ASSET_PATHS.developmentWebIcon192Png,
      webIcon512: BRAND_ASSET_PATHS.developmentWebIcon512Png,
      favicon16: BRAND_ASSET_PATHS.developmentWebFavicon16Png,
      favicon32: BRAND_ASSET_PATHS.developmentWebFavicon32Png,
      faviconIco: BRAND_ASSET_PATHS.developmentWebFaviconIco,
      windowsIco: BRAND_ASSET_PATHS.developmentWindowsIconIco,
    },
  },
  {
    label: "nightly",
    background: "#101a2c",
    outputs: {
      ios: BRAND_ASSET_PATHS.nightlyIosIconPng,
      macos: BRAND_ASSET_PATHS.nightlyMacIconPng,
      universal: BRAND_ASSET_PATHS.nightlyLinuxIconPng,
      appleTouch: BRAND_ASSET_PATHS.nightlyWebAppleTouchIconPng,
      webIcon192: BRAND_ASSET_PATHS.nightlyWebIcon192Png,
      webIcon512: BRAND_ASSET_PATHS.nightlyWebIcon512Png,
      favicon16: BRAND_ASSET_PATHS.nightlyWebFavicon16Png,
      favicon32: BRAND_ASSET_PATHS.nightlyWebFavicon32Png,
      faviconIco: BRAND_ASSET_PATHS.nightlyWebFaviconIco,
      windowsIco: BRAND_ASSET_PATHS.nightlyWindowsIconIco,
    },
  },
] as const;

type Variant = (typeof VARIANTS)[number];

export class IconRenderError extends Schema.TaggedError<IconRenderError>()("IconRenderError", {
  variant: Schema.String,
  size: Schema.Int,
  cause: Schema.Defect(),
}) {
  override get message(): string {
    return `Failed to render the ${this.variant} icon at ${this.size}x${this.size}.`;
  }
}

export class IconAssetsStaleError extends Schema.TaggedError<IconAssetsStaleError>()(
  "IconAssetsStaleError",
  { paths: Schema.Array(Schema.String) },
) {
  override get message(): string {
    return `Generated icon assets are stale, run \`vp run icons:export\`:\n${this.paths.map((path) => `- ${path}`).join("\n")}`;
  }
}

const rasterize = (variant: string, svg: string, size: number) =>
  Effect.tryPromise({
    // Oversample the 1024 canvas 4x before downscaling so small sizes stay crisp.
    try: () =>
      sharp(Buffer.from(svg), { density: 72 * (size / 1024) * 4 })
        .resize(size, size)
        .png()
        .toBuffer(),
    catch: (cause) => new IconRenderError({ variant, size, cause }),
  });

const renderVariant = Effect.fn("renderNusacodeIcons.renderVariant")(function* (variant: Variant) {
  const { background, label, outputs } = variant;
  const fullBleed = markSvg({ background });
  const tile = markSvg({ background, radius: 224, inset: 24 });
  // Classic macOS safe area: an 824px body inset 100px on the 1024 canvas.
  const macos = markSvg({ background, radius: 185, inset: 100, markScale: 0.8 });
  // Bigger letter and thicker ring so the halo survives at 16px.
  const small = markSvg({ background, radius: 200, markScale: 1.18, ringWidth: 58 });

  const smallPngs = new Map<number, Buffer>();
  const smallPng = Effect.fn("renderNusacodeIcons.smallPng")(function* (size: number) {
    const cached = smallPngs.get(size);
    if (cached) return cached;
    const png = yield* rasterize(label, small, size);
    smallPngs.set(size, png);
    return png;
  });

  const faviconIco = encodePngIco(
    yield* Effect.forEach(FAVICON_ICO_SIZES, (size) =>
      smallPng(size).pipe(Effect.map((contents) => ({ size, contents }))),
    ),
  );
  const windowsIco = encodePngIco(
    yield* Effect.forEach(WINDOWS_ICON_SIZES, (size) =>
      (size <= SMALL_ICON_MAX_SIZE ? smallPng(size) : rasterize(label, tile, size)).pipe(
        Effect.map((contents) => ({ size, contents })),
      ),
    ),
  );

  return [
    [outputs.ios, yield* rasterize(label, fullBleed, 1024)],
    [outputs.macos, yield* rasterize(label, macos, 1024)],
    [outputs.universal, yield* rasterize(label, tile, 1024)],
    [outputs.appleTouch, yield* rasterize(label, fullBleed, 180)],
    [outputs.webIcon192, yield* rasterize(label, tile, 192)],
    [outputs.webIcon512, yield* rasterize(label, tile, 512)],
    [outputs.favicon16, yield* smallPng(16)],
    [outputs.favicon32, yield* smallPng(32)],
    [outputs.faviconIco, faviconIco],
    [outputs.windowsIco, windowsIco],
  ] as const;
});

export const renderNusacodeIcons = Effect.fn("renderNusacodeIcons")(function* (check: boolean) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const repositoryRoot = path.resolve(import.meta.dirname, "..");

  const generated = new Map<string, Buffer>([
    [LOGO_SVG_PATH, Buffer.from(`${markSvg({ size: 128, background: "#08120e", radius: 224 })}\n`)],
  ]);
  for (const variant of VARIANTS) {
    for (const [relativePath, contents] of yield* renderVariant(variant)) {
      generated.set(relativePath, contents);
    }
  }
  for (const override of DEVELOPMENT_PUBLIC_ICON_OVERRIDES) {
    const contents = generated.get(override.sourceRelativePath);
    if (contents === undefined) {
      return yield* Effect.die(new Error(`No rendered icon for ${override.sourceRelativePath}`));
    }
    generated.set(override.targetRelativePath, contents);
  }

  if (check) {
    const stale = yield* Effect.filter(
      [...generated],
      ([relativePath, expected]) =>
        fs.readFile(path.join(repositoryRoot, relativePath)).pipe(
          Effect.map((actual) => !expected.equals(actual)),
          Effect.orElseSucceed(() => true),
        ),
      { concurrency: "unbounded" },
    );
    if (stale.length > 0) {
      return yield* new IconAssetsStaleError({
        paths: stale.map(([relativePath]) => relativePath),
      });
    }
    yield* Console.log(`All ${generated.size} generated icon assets are current.`);
    return;
  }

  for (const [relativePath, contents] of generated) {
    yield* fs.writeFile(path.join(repositoryRoot, relativePath), contents);
  }
  yield* Console.log(`Wrote ${generated.size} icon assets.`);
});

export const renderNusacodeIconsCommand = Command.make(
  "render-nusacode-icons",
  {
    check: Flag.Boolean("check").pipe(
      Flag.withDescription("Verify the tracked icon assets without modifying files."),
      Flag.withDefault(false),
    ),
  },
  ({ check }) => renderNusacodeIcons(check),
).pipe(Command.withDescription("Render the NusaCode brand icons for every release variant."));

if (import.meta.main) {
  Command.run(renderNusacodeIconsCommand, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
