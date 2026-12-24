import { describe, expect, it } from "vite-plus/test";

import {
  isStudioVideoPage,
  studioPrompt,
  studioReferenceLink,
  studioVideoFolder,
  studioVideoName,
  withoutStudioBrief,
} from "./studio.logic";

describe("studio", () => {
  it("names a folder the player recognizes, whatever the description is written in", () => {
    expect(studioVideoFolder("Café launch: 20% off, today!", "k3f9")).toBe(
      "videos/cafe-launch-20-off-k3f9",
    );
    for (const description of ["新品发布", "", `${"long".repeat(40)} words`]) {
      const folder = studioVideoFolder(description, "k3f9");
      expect(folder).toMatch(/^videos\/[a-z0-9-]{1,45}$/);
      expect(isStudioVideoPage(`${folder}/index.html`)).toBe(true);
      expect(isStudioVideoPage(`C:\\work\\${folder.replace("/", "\\")}\\index.html`)).toBe(true);
    }
    expect(studioVideoName("videos/cafe-launch-20-off-k3f9/index.html")).toBe("cafe launch 20 off");
    expect(isStudioVideoPage("videos/index.html")).toBe(false);
    expect(isStudioVideoPage("site/index.html")).toBe(false);
  });

  it("takes a video link with or without its scheme, and nothing else", () => {
    expect(studioReferenceLink(" youtube.com/watch?v=x ")).toBe("https://youtube.com/watch?v=x");
    expect(studioReferenceLink("http://a.test/v.mp4")).toBe("http://a.test/v.mp4");
    for (const typed of ["", "nope", "a nice video.mp4", "javascript:alert(1)"]) {
      expect(studioReferenceLink(typed)).toBeNull();
    }
  });

  it("puts the format, folder and every skill file in the prompt", () => {
    const input = {
      description: " A launch video for our app \n",
      answers: [],
      brief: null,
      references: { pictures: 0, link: null },
      format: "9:16",
      folder: "videos/a-launch-k3f9",
      skillFiles: ["/home/me/.nusacode/skills/nusacode-studio/SKILL.md", "/skills/x/SKILL.md"],
    } as const;
    const prompt = studioPrompt(input);
    const answers = [{ question: "How does it feel?", answer: "Calm" }];
    const withBrief = studioPrompt({
      ...input,
      answers,
      brief: "Goal: sign up\nShots:\n- 0-3s, Wallet",
    });
    expect(withBrief.startsWith(`${prompt}\n\nBrief, `)).toBe(true);
    expect(withBrief.endsWith("\nGoal: sign up\nShots:\n- 0-3s, Wallet")).toBe(true);
    expect(withoutStudioBrief(withBrief)).toBe("A launch video for our app");
    expect(withoutStudioBrief(prompt)).toBe("A launch video for our app");
    const link = "https://youtu.be/x";
    expect(studioPrompt({ ...input, answers, references: { pictures: 2, link } })).toBe(
      `${prompt}\n\nReferences for the look and the motion, not to copy: the attached pictures and ${link}\n\n- How does it feel? Calm`,
    );
    expect(withoutStudioBrief("Format: 9:16, please")).toBe("Format: 9:16, please");
    expect(prompt).toBe(
      [
        "A launch video for our app",
        "",
        "Format: 9:16, 1080x1920",
        "Folder: videos/a-launch-k3f9 (I watch its index.html beside this chat)",
        "Read these skills first and follow them:",
        "- /home/me/.nusacode/skills/nusacode-studio/SKILL.md",
        "- /skills/x/SKILL.md",
      ].join("\n"),
    );
  });
});
