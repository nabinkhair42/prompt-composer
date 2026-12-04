# Prompt composer

A ChatGPT-style message box for an AI chat. You write a prompt, format it, attach files, pick a tool or dictate, then send.

![The prompt composer with an image and a PDF attached, a Deep research tool in the text, bold and italic words, a bulleted list, a link, Think switched on and the formatting toolbar over a selected word](public/prompt-composer.png)

This is a demo. No AI model is connected, so every reply is a placeholder that names the model and tools you chose.

## Try it

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Add it to your project

The composer installs with the shadcn CLI into any shadcn project that uses Base UI, such as the base-nova or base-luma style. The CLI adds the component files, the shadcn components they use and the npm packages they need.

```bash
npx shadcn@latest add nabinkhair42/prompt-composer/prompt-composer
npx shadcn@latest add nabinkhair42/prompt-composer/model-switcher
```

The second command is optional. It adds the model menu from the top of the demo page.

Then place the composer in a page:

```tsx
"use client";

import { Suspense } from "react";
import { PromptComposer } from "@/components/prompt-composer";

export default function Chat() {
  return (
    <Suspense>
      <PromptComposer onSubmit={(message) => console.log(message)} />
    </Suspense>
  );
}
```

`onSubmit` receives the text, the HTML, the attached files, the chosen tool and whether Think is on. Pass `status="streaming"` and `onStop` to show the stop button while a reply is being written.

In Next.js with Cache Components switched on, the `Suspense` boundary is required. Without Cache Components you can leave it out.

## What you can do

### Write and send

- Press Enter to send. Press Shift+Enter for a new line, or a new item inside a list.
- The box grows with your text up to five lines, then scrolls.
- The round button on the right changes with what you are doing. It starts voice input when the box is empty, sends once you have typed or attached something, and stops the reply while one is being written.
- The box starts in the middle of the page under a greeting for the time of day. After your first message it slides to the bottom.

### Format text

Select any text to open the formatting toolbar.

- Bold, italic and link.
- Text style turns the line into normal text, Heading 1, Heading 2, Heading 3, a numbered list or a bulleted list.
- Headings need a single line, so they are disabled when your selection covers more than one line.

Markdown shortcuts also work while you type: `**bold**`, `*italic*`, `# ` for a heading, `- ` for a bulleted list and `1. ` for a numbered list.

### Links

- Typed or pasted web addresses become links, with a globe icon in front.
- Put the cursor inside a link to open it, change its text or change its address.

### Tools

Open the plus menu, or type `/` and start typing a tool's name.

| Tool | What it is for |
| --- | --- |
| Create image | Visualize anything |
| Web search | Find real-time news and info |
| Deep research | Get a detailed report |
| Study | Learn a new concept |

The chosen tool appears as a highlighted word in your text. Only one tool is active at a time: pick another and the old one turns back into plain text. Backspace removes a tool like any other word.

The Think button next to the microphone turns longer thinking on and off. The plus menu has the same switch, named Thinking.

### Attach files

- Use "Add photos & files" in the plus menu, paste a file, or drop files anywhere on the page.
- Each attachment shows as a card with a preview and the file name. Images show the picture, PDFs show their first page and other files show a file icon.
- Click an attachment to preview it. Images, PDFs and text files open in full. Other types show a note that there is no preview.
- Pasting more than 2,000 characters of text attaches it as "Pasted text.txt" instead of filling the box.

### Dictate

Click the microphone and speak. A live waveform shows the box is listening.

- The X button throws the recording away. Escape does the same.
- The stop button puts what you said in the box.
- The arrow button puts it in the box and sends it.

The microphone button only appears in browsers that support speech recognition, such as Chrome, Edge and Safari.

### Choose a model

The menu at the top left lists the latest models with a line about each: Auto, Instant, Thinking and Pro. Older models sit in the "Legacy models" submenu, and the oldest in "Older models" inside it.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| Enter | Send the message |
| Shift+Enter | New line, or new list item |
| `/` | Open the tools list |
| Up and Down arrows | Move through the tools list |
| Enter or Tab | Pick the highlighted tool |
| Escape | Close the tools list, or cancel dictation |

## Background

The design follows a video about the many small decisions behind a chat message box. The transcript is in [docs/source.md](docs/source.md).
