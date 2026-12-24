# Studio

Studio makes videos in code. You describe the video, an agent builds it, and you watch it play beside the chat while it changes.

## Make a video

1. Open **Studio** in the sidebar, or run **Open Studio** from the command palette.
2. Describe the video or start from an example, pick a format (9:16, 16:9 or 1:1), and choose where to save it. **New folder** starts without a project; picking a project puts the video in its `videos/` folder.
3. Pick a skill, then **Start video**. A chat opens with everything filled in. Read it, choose a model and send it.

With **Ask me a few questions first** on, a model reads your idea and asks up to four short questions about it: the story, the feeling, what viewers should do, and a fact only you know. Tap an answer, type your own, or leave it to the model. The last question is always **Any references?** Add up to six photos, paste a link to a video whose look or movement you like, or answer no. Photos are attached to the chat for the agent. Whether it can watch a linked video depends on the tools on your computer; if it cannot, it asks for screenshots.

From your answers the model writes a brief: goal, length, shots with times, look, motion, sound and the text on screen. Your own words stay at the top and win where the two differ. If something only you can supply is still missing, such as a logo, the brief ends with it, so add it before you send. The questions and the brief are written by the text generation model in Settings and count toward that model's usage. Skip either while it runs, or turn the questions off to send only your words.

The video plays in the panel on the right from the first draft on, and updates after every change without losing your place. Click it or press `Space` to play, use the left and right arrow keys to step one frame, and press `L` to loop. The play bar is divided into the film's shots and names the current one. To ask for a change, name the shot or the time: "slow down the logo shot", "at 0:07 the text is too fast".

**Your videos** on the Studio page takes you back to the ones you started in this app or browser.

When you like it, ask for the MP4. Exporting needs Node 22 or later, FFmpeg, and Chrome, Edge or Chromium on the computer that runs the agent. NusaCode does not install them.

## Looks

Unless your words or another skill ask for something else, a video is made in one of two looks:

- **3D**: your product photographed on a small set, with real light and focus. Best for food, drink, bottles, jars and boxes. It cannot show people or places.
- **Print**: a bold poster that moves, in flat colours with very large lettering. Best for a shop, a stall, an event or a sale.

The brief names the look, so change that word before you send if you want the other one. A 3D video plays a little rough in the preview and sharpens when you pause; the MP4 is always at full quality and takes a few minutes to export.

## Skills

A skill decides the style and how the agent works. The labels say what each one is for: launch video, motion video, reel or explainer. Use the filter to see only those.

- **NusaCode Studio** is built in and always used. It holds the live preview, the two looks, direction rules and the export.
- **Cinetic v3**, **Lemo-Opuscar** and **Motion Studio** are made by other people and are optional. **Install** downloads one from its authors' repository into NusaCode's skills folder; **Remove** deletes it again. Lemo-Opuscar also downloads its style library to `~/lemo-opuscar` the first time an agent uses it, and Remove leaves that folder in place.
- Other video skills already on the computer, from NusaCode or another agent, are listed too.

Skills are instructions and scripts that an agent follows with your permissions, so install only those you trust. Each has its own licence, shown on its card.

Studio is in the desktop and web apps. Videos it starts are ordinary threads, so you can follow them on your phone.
