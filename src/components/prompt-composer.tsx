"use client";

import { type Editor, EditorContent, useEditor } from "@tiptap/react";
import {
  ArrowUpIcon,
  AudioLinesIcon,
  BrainIcon,
  FileIcon,
  FileTextIcon,
  MicIcon,
  PaperclipIcon,
  PlusIcon,
  SquareIcon,
  XIcon,
} from "lucide-react";
import * as React from "react";
import {
  activeToolOf,
  FormatMenu,
  GLOBE_STYLE,
  insertTool,
  promptExtensions,
  RICH_TEXT,
  removeTool,
  TOOLS,
  type ToolId,
} from "@/components/prompt-editor";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from "@/components/ui/attachment";
import {
  Command,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
} from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Toggle } from "@/components/ui/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type { ToolId };

const PASTE_AS_FILE_CHARS = 2000;

export type PromptComposerMessage = {
  text: string;
  html: string;
  files: File[];
  tool: ToolId | null;
  think: boolean;
};

export type PromptComposerProps = {
  onSubmit: (message: PromptComposerMessage) => void;
  status?: "idle" | "streaming";
  onStop?: () => void;
  onVoiceMode?: () => void;
  placeholder?: string;
  suggestion?: string;
  menuSide?: "top" | "bottom";
  className?: string;
};

type ComposerFile = {
  id: string;
  file: File;
  preview?: string;
  thumbnail?: string;
};
type Slash = { from: number; to: number; query: string };

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<
          ArrayLike<{ transcript: string }> & { isFinal: boolean }
        >;
      }) => void)
    | null;
  onend: (() => void) | null;
};

let fileSeq = 0;

function toComposerFile(file: File): ComposerFile {
  fileSeq += 1;
  return {
    id: `file-${fileSeq}`,
    file,
    preview: file.type.startsWith("image/")
      ? URL.createObjectURL(file)
      : undefined,
  };
}

const isPdf = (file: File) => file.type === "application/pdf";

async function pdfThumbnail(file: File) {
  const [pdfjs] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs"),
  ]);
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    verbosity: pdfjs.VerbosityLevel.ERRORS,
  });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({
      scale: 480 / page.getViewport({ scale: 1 }).width,
    });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    await task.destroy();
  }
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const plainText = (editor: Editor) => editor.getText({ blockSeparator: "\n" });

function readSlash(editor: Editor): Slash | null {
  const { $from, empty } = editor.state.selection;
  if (!empty) return null;
  const before = $from.parent.textBetween(
    0,
    $from.parentOffset,
    undefined,
    "\ufffc",
  );
  const match = /(?:^|\s)\/([\w-]*)$/.exec(before);
  if (!match) return null;
  return {
    from: $from.pos - match[1].length - 1,
    to: $from.pos,
    query: match[1],
  };
}

function getSpeechRecognition() {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as Record<
    string,
    (new () => SpeechRecognitionLike) | undefined
  >;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const noopSubscribe = () => () => {};

export function PromptComposer({
  onSubmit,
  status = "idle",
  onStop,
  onVoiceMode,
  placeholder = "Ask ChatGPT",
  suggestion,
  menuSide = "top",
  className,
}: PromptComposerProps) {
  const formRef = React.useRef<HTMLFormElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const plusRef = React.useRef<HTMLButtonElement>(null);
  const stopRef = React.useRef<HTMLButtonElement>(null);
  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = React.useRef("");
  const dictationEndRef = React.useRef<"keep" | "send" | "cancel">("keep");
  const listId = React.useId();

  const [value, setValue] = React.useState("");
  const [revision, setRevision] = React.useState(0);
  const [files, setFiles] = React.useState<ComposerFile[]>([]);
  const [tool, setTool] = React.useState<ToolId | null>(null);
  const [think, setThink] = React.useState(false);
  const [wrapped, setWrapped] = React.useState(false);
  const [slash, setSlash] = React.useState<Slash | null>(null);
  const [activeCommand, setActiveCommand] = React.useState("");
  const [activeDescendant, setActiveDescendant] = React.useState<string>();
  const [dragging, setDragging] = React.useState(false);
  const [listening, setListening] = React.useState(false);
  const [previewing, setPreviewing] = React.useState<ComposerFile | null>(null);
  const [menuBox, setMenuBox] = React.useState({
    width: 0,
    offset: 0,
    top: 0,
    bottom: 0,
  });

  const canDictate = React.useSyncExternalStore(
    noopSubscribe,
    () => Boolean(getSpeechRecognition()),
    () => false,
  );

  const hasContent = value.trim().length > 0 || files.length > 0;
  const expanded = !listening && (wrapped || files.length > 0);

  const commands = slash
    ? TOOLS.filter(
        (t) =>
          t.id !== tool &&
          t.label.toLowerCase().includes(slash.query.toLowerCase()),
      )
    : [];
  const menuOpen = commands.length > 0;
  const selectedCommand = commands.some((c) => c.id === activeCommand)
    ? activeCommand
    : (commands[0]?.id ?? "");

  const placeholderRef = React.useRef("");
  placeholderRef.current = suggestion ?? placeholder;
  const keyDownRef = React.useRef<(event: KeyboardEvent) => boolean>(
    () => false,
  );
  const pasteRef = React.useRef<(event: ClipboardEvent) => boolean>(
    () => false,
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions: promptExtensions(() => placeholderRef.current),
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "Message",
        enterkeyhint: "send",
        "data-slot": "input-group-control",
        class: cn(
          RICH_TEXT,
          "max-h-[calc(5lh+1.25rem)] min-h-[calc(1lh+1.25rem)] w-full overflow-y-auto px-3 py-2.5 text-base outline-none",
          "[&_p.is-editor-empty:first-child]:before:pointer-events-none [&_p.is-editor-empty:first-child]:before:float-left [&_p.is-editor-empty:first-child]:before:h-0 [&_p.is-editor-empty:first-child]:before:text-muted-foreground [&_p.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]",
        ),
      },
      handleKeyDown: (_view, event) => keyDownRef.current(event),
      handlePaste: (_view, event) => pasteRef.current(event),
      handleDrop: (_view, event) =>
        Boolean(event.dataTransfer?.types.includes("Files")),
    },
    onUpdate: ({ editor: e }) => {
      setValue(plainText(e));
      setTool(activeToolOf(e));
      setSlash(readSlash(e));
      setRevision((r) => r + 1);
    },
    onSelectionUpdate: ({ editor: e }) => setSlash(readSlash(e)),
    onBlur: () => setSlash(null),
  });

  React.useEffect(() => {
    const dom = editor?.view.dom;
    if (!dom) return;
    for (const [name, attr] of [
      ["aria-controls", menuOpen ? listId : undefined],
      ["aria-activedescendant", activeDescendant],
    ] as const) {
      if (attr) dom.setAttribute(name, attr);
      else dom.removeAttribute(name);
    }
  }, [editor, menuOpen, listId, activeDescendant]);

  const focusEditor = React.useCallback(
    () => editor?.commands.focus("end"),
    [editor],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: `revision` changes with every edit, including formatting that leaves the text alone.
  React.useLayoutEffect(() => {
    const el = editor?.view.dom;
    if (!el) return;
    if (!value) {
      setWrapped(false);
      return;
    }
    if (wrapped) return;
    const style = getComputedStyle(el);
    const oneLine =
      Number.parseFloat(style.lineHeight) +
      Number.parseFloat(style.paddingTop) +
      Number.parseFloat(style.paddingBottom);
    if (el.scrollHeight > oneLine + 1) setWrapped(true);
  }, [editor, value, wrapped, revision]);

  React.useLayoutEffect(() => {
    setActiveDescendant(
      menuOpen
        ? listRef.current?.querySelector<HTMLElement>(
            `[data-value="${selectedCommand}"]`,
          )?.id
        : undefined,
    );
  }, [menuOpen, selectedCommand]);

  const addFiles = React.useCallback((incoming: File[]) => {
    if (incoming.length === 0) return;
    const added = incoming.map(toComposerFile);
    setFiles((current) => [...current, ...added]);
    for (const item of added.filter((f) => isPdf(f.file)))
      pdfThumbnail(item.file)
        .then((thumbnail) =>
          setFiles((current) =>
            current.map((f) => (f.id === item.id ? { ...f, thumbnail } : f)),
          ),
        )
        .catch(() => {});
  }, []);

  function removeFile(id: string) {
    setFiles((current) => {
      const target = current.find((f) => f.id === id);
      if (target?.preview) URL.revokeObjectURL(target.preview);
      return current.filter((f) => f.id !== id);
    });
    focusEditor();
  }

  const filesRef = React.useRef(files);
  filesRef.current = files;
  React.useEffect(
    () => () => {
      for (const f of filesRef.current) {
        if (f.preview) URL.revokeObjectURL(f.preview);
      }
    },
    [],
  );

  React.useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) =>
      Boolean(e.dataTransfer?.types.includes("Files"));
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth += 1;
      setDragging(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      addFiles(Array.from(e.dataTransfer?.files ?? []));
      focusEditor();
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [addFiles, focusEditor]);

  function runCommand(id: string) {
    if (!slash || !editor) return;
    insertTool(editor, id as ToolId, slash);
    setSlash(null);
  }

  function startDictation() {
    const Recognition = getSpeechRecognition();
    if (!Recognition || recognitionRef.current) return;
    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = navigator.language;
    transcriptRef.current = "";
    dictationEndRef.current = "keep";
    recognition.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal)
          transcriptRef.current += event.results[i][0].transcript;
      }
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
      const spoken = transcriptRef.current.trim();
      transcriptRef.current = "";
      const how = dictationEndRef.current;
      if (how === "cancel" || !editor) return;
      if (spoken) {
        const current = plainText(editor);
        const gap = current && !/\s$/.test(current) ? " " : "";
        editor
          .chain()
          .focus("end")
          .insertContent(gap + spoken)
          .run();
      } else {
        focusEditor();
      }
      if (how === "send") latestRef.current.send();
    };
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
    requestAnimationFrame(() => stopRef.current?.focus());
  }

  function endDictation(how: "keep" | "send" | "cancel") {
    dictationEndRef.current = how;
    recognitionRef.current?.stop();
  }

  React.useEffect(
    () => () => {
      dictationEndRef.current = "cancel";
      recognitionRef.current?.stop();
    },
    [],
  );

  function send() {
    if (!editor) return;
    const text = plainText(editor).trim();
    if (!text && files.length === 0) return;
    onSubmit({
      text,
      html: editor.getHTML(),
      files: files.map((f) => f.file),
      tool: activeToolOf(editor),
      think,
    });
    for (const f of files) if (f.preview) URL.revokeObjectURL(f.preview);
    editor.chain().clearContent(true).focus().run();
    setFiles([]);
    setSlash(null);
  }

  const latestRef = React.useRef({ send });
  latestRef.current = { send };

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    send();
  }

  keyDownRef.current = (event) => {
    if (event.isComposing || !editor) return false;

    if (menuOpen) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const index = commands.findIndex((c) => c.id === selectedCommand);
        const step = event.key === "ArrowDown" ? 1 : -1;
        const next = (index + step + commands.length) % commands.length;
        setActiveCommand(commands[next].id);
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        runCommand(selectedCommand);
        return true;
      }
      if (event.key === "Escape") {
        setSlash(null);
        return true;
      }
    }

    if (
      event.key === "Tab" &&
      !event.shiftKey &&
      editor.isEmpty &&
      suggestion
    ) {
      editor.commands.insertContent(suggestion);
      return true;
    }

    if (event.key === "Enter" && !event.shiftKey) {
      formRef.current?.requestSubmit();
      return true;
    }
    if (event.key === "Enter" && editor.isActive("listItem"))
      return editor.commands.splitListItem("listItem");
    return false;
  };

  pasteRef.current = (event) => {
    const pastedFiles = Array.from(event.clipboardData?.files ?? []);
    if (pastedFiles.length > 0) {
      addFiles(pastedFiles);
      return true;
    }
    const text = event.clipboardData?.getData("text/plain") ?? "";
    if (text.length <= PASTE_AS_FILE_CHARS) return false;
    addFiles([new File([text], "Pasted text.txt", { type: "text/plain" })]);
    return true;
  };

  const plusMenu = (
    <DropdownMenu
      onOpenChange={(open) => {
        const form = formRef.current?.getBoundingClientRect();
        const plus = plusRef.current?.getBoundingClientRect();
        if (open && form && plus)
          setMenuBox({
            width: form.width,
            offset: form.left - plus.left,
            top: plus.top - form.top,
            bottom: form.bottom - plus.bottom,
          });
      }}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <InputGroupButton
                  ref={plusRef}
                  size="icon-sm"
                  className="text-foreground"
                  aria-label="Add files and more"
                />
              }
            />
          }
        >
          <PlusIcon />
        </TooltipTrigger>
        <TooltipContent>
          Add files and more <Kbd>/</Kbd>
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        side={menuSide}
        align="start"
        alignOffset={menuBox.offset}
        sideOffset={({ side }) =>
          (side === "top" ? menuBox.top : menuBox.bottom) + 8
        }
        style={{ width: menuBox.width || undefined }}
        className="max-w-[calc(100vw-1rem)]"
      >
        <DropdownMenuGroup>
          <DropdownMenuItem
            className={MENU_ROW}
            onClick={() => fileInputRef.current?.click()}
          >
            <PaperclipIcon />
            <span className="shrink-0">Add photos & files</span>
            <span className="truncate font-normal text-muted-foreground">
              Upload from computer
            </span>
          </DropdownMenuItem>
          {TOOLS.map((t) => (
            <DropdownMenuCheckboxItem
              key={t.id}
              closeOnClick
              className={MENU_ROW}
              checked={tool === t.id}
              onCheckedChange={(on) => {
                if (!editor) return;
                if (on) insertTool(editor, t.id);
                else removeTool(editor);
              }}
            >
              <t.icon />
              <span className="shrink-0">{t.label}</span>
              <span className="truncate font-normal text-muted-foreground">
                {t.description}
              </span>
            </DropdownMenuCheckboxItem>
          ))}
          <DropdownMenuCheckboxItem
            closeOnClick
            className={MENU_ROW}
            checked={think}
            onCheckedChange={setThink}
          >
            <BrainIcon />
            <span className="shrink-0">Thinking</span>
            <span className="truncate font-normal text-muted-foreground">
              For detailed answers
            </span>
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const primaryMode = hasContent
    ? "send"
    : status === "streaming"
      ? "stop"
      : onVoiceMode || canDictate
        ? "voice"
        : "send";

  const primaryLabel = {
    send: "Send message",
    stop: "Stop generating",
    voice: "Start voice mode",
  }[primaryMode];

  const actions = (
    <>
      <Toggle
        size="sm"
        pressed={think}
        onPressedChange={setThink}
        aria-label="Think longer"
        className="ml-auto aria-pressed:bg-primary/10 aria-pressed:text-primary aria-pressed:hover:bg-primary/15 aria-pressed:hover:text-primary"
      >
        <BrainIcon data-icon="inline-start" />
        Think
      </Toggle>

      {canDictate && (
        <Tooltip>
          <TooltipTrigger
            render={
              <InputGroupButton
                size="icon-sm"
                className="text-foreground"
                aria-label="Dictate"
                onClick={startDictation}
              />
            }
          >
            <MicIcon />
          </TooltipTrigger>
          <TooltipContent>Dictate</TooltipContent>
        </Tooltip>
      )}

      <InputGroupButton
        type={primaryMode === "send" ? "submit" : "button"}
        variant="default"
        size="icon-sm"
        aria-label={primaryLabel}
        disabled={primaryMode === "send" && !hasContent}
        onClick={
          primaryMode === "stop"
            ? onStop
            : primaryMode === "voice"
              ? (onVoiceMode ?? startDictation)
              : undefined
        }
      >
        <span className="grid *:[grid-area:1/1]">
          <ArrowUpIcon
            data-active={primaryMode === "send"}
            className={MORPH_ICON}
          />
          <SquareIcon
            data-active={primaryMode === "stop"}
            className={cn(MORPH_ICON, "fill-current")}
          />
          <AudioLinesIcon
            data-active={primaryMode === "voice"}
            className={MORPH_ICON}
          />
        </span>
      </InputGroupButton>
    </>
  );

  return (
    <TooltipProvider>
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if (listening && e.key === "Escape") endDictation("cancel");
        }}
        className={cn("relative w-full", className)}
      >
        <InputGroup
          data-expanded={expanded}
          className={cn(
            "h-auto border-border bg-card rounded-full",
            dragging && "border-ring ring-3 ring-ring/30",
          )}
        >
          {files.length > 0 && !listening && (
            <InputGroupAddon align="block-start" className="cursor-default">
              <AttachmentGroup className="w-full items-center">
                {files.map((item) => (
                  <Attachment
                    key={item.id}
                    orientation="vertical"
                    className="size-30 gap-0 overflow-hidden p-0!"
                  >
                    <AttachmentTrigger
                      aria-label={`Preview ${item.file.name}`}
                      onClick={() => setPreviewing(item)}
                    />
                    {item.preview ? (
                      <AttachmentMedia variant="image" className="rounded-none">
                        {/* biome-ignore lint/performance/noImgElement: local blob preview, nothing for next/image to optimize */}
                        <img src={item.preview} alt="" />
                      </AttachmentMedia>
                    ) : (
                      <>
                        <AttachmentMedia
                          variant={item.thumbnail ? "image" : "icon"}
                          className="aspect-auto min-h-0 flex-1 rounded-none *:[img]:object-top"
                        >
                          {item.thumbnail ? (
                            // biome-ignore lint/performance/noImgElement: rendered PDF page, nothing for next/image to optimize
                            <img src={item.thumbnail} alt="" />
                          ) : (
                            <FileIcon />
                          )}
                        </AttachmentMedia>
                        <AttachmentContent className="flex flex-none items-center gap-1.5 px-2.5! py-2">
                          {isPdf(item.file) ? (
                            <FileTextIcon className="size-4 shrink-0 text-destructive" />
                          ) : (
                            <FileIcon className="size-4 shrink-0" />
                          )}
                          <AttachmentTitle>{item.file.name}</AttachmentTitle>
                        </AttachmentContent>
                      </>
                    )}
                    <AttachmentActions className="top-2.5! right-2.5!">
                      <AttachmentAction
                        variant="secondary"
                        aria-label={`Remove ${item.file.name}`}
                        onClick={() => removeFile(item.id)}
                      >
                        <XIcon />
                      </AttachmentAction>
                    </AttachmentActions>
                  </Attachment>
                ))}
              </AttachmentGroup>
            </InputGroupAddon>
          )}

          {listening ? (
            <InputGroupAddon align="inline-start">
              <InputGroupButton
                variant="outline"
                size="icon-sm"
                className="text-foreground"
                aria-label="Cancel dictation"
                onClick={() => endDictation("cancel")}
              >
                <XIcon />
              </InputGroupButton>
            </InputGroupAddon>
          ) : (
            !expanded && (
              <InputGroupAddon align="inline-start">{plusMenu}</InputGroupAddon>
            )
          )}

          {listening && <VoiceWaveform />}

          <EditorContent
            editor={editor}
            className={cn("w-full min-w-0 flex-1", listening && "hidden")}
            style={GLOBE_STYLE}
          />

          {listening ? (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                ref={stopRef}
                variant="outline"
                size="icon-sm"
                className="text-foreground"
                aria-label="Stop dictation"
                onClick={() => endDictation("keep")}
              >
                <SquareIcon className="size-3 fill-current" />
              </InputGroupButton>
              <InputGroupButton
                variant="default"
                size="icon-sm"
                aria-label="Send message"
                onClick={() => endDictation("send")}
              >
                <ArrowUpIcon />
              </InputGroupButton>
            </InputGroupAddon>
          ) : (
            <InputGroupAddon align={expanded ? "block-end" : "inline-end"}>
              {expanded && plusMenu}
              {actions}
            </InputGroupAddon>
          )}
        </InputGroup>

        {editor && <FormatMenu editor={editor} />}

        {menuOpen && (
          <Command
            value={selectedCommand}
            onValueChange={setActiveCommand}
            shouldFilter={false}
            className={cn(
              "absolute inset-x-0 h-auto rounded-3xl p-1.5 shadow-lg ring-1 ring-foreground/5 dark:ring-foreground/10",
              menuSide === "top" ? "bottom-full mb-2" : "top-full mt-2",
            )}
          >
            <CommandList
              ref={listRef}
              id={listId}
              label="Commands"
              onMouseDown={(e) => e.preventDefault()}
            >
              <CommandGroup>
                {commands.map((command) => (
                  <CommandItem
                    key={command.id}
                    value={command.id}
                    onSelect={runCommand}
                    className={MENU_ROW}
                  >
                    <command.icon />
                    <span className="shrink-0">{command.label}</span>
                    <span className="truncate font-normal text-muted-foreground">
                      {command.description}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        )}

        <Dialog
          open={previewing !== null}
          onOpenChange={(open) => !open && setPreviewing(null)}
        >
          <DialogContent className="sm:max-w-3xl">
            {previewing && (
              <>
                <DialogHeader>
                  <DialogTitle className="truncate">
                    {previewing.file.name}
                  </DialogTitle>
                  <DialogDescription>
                    {formatBytes(previewing.file.size)}
                  </DialogDescription>
                </DialogHeader>
                <FilePreview item={previewing} />
              </>
            )}
          </DialogContent>
        </Dialog>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            addFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
            focusEditor();
          }}
        />
      </form>
    </TooltipProvider>
  );
}

const TEXT_FILE = /^text\/|json|xml|javascript|typescript|yaml|csv/;

function FilePreview({ item }: { item: ComposerFile }) {
  const { file, preview } = item;
  const isPdf = file.type === "application/pdf";
  const isText =
    TEXT_FILE.test(file.type) || /\.(md|txt|log)$/i.test(file.name);
  const [text, setText] = React.useState<string>();
  const [pdfUrl, setPdfUrl] = React.useState<string>();

  React.useEffect(() => {
    if (!isText) return;
    let live = true;
    file.text().then((t) => live && setText(t));
    return () => {
      live = false;
    };
  }, [file, isText]);

  React.useEffect(() => {
    if (!isPdf) return;
    const url = URL.createObjectURL(file);
    setPdfUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, isPdf]);

  if (preview)
    return (
      // biome-ignore lint/performance/noImgElement: local blob preview
      <img
        src={preview}
        alt={file.name}
        className="max-h-[70vh] w-full rounded-2xl object-contain"
      />
    );
  if (isPdf)
    return (
      <iframe
        src={pdfUrl}
        title={file.name}
        className="h-[70vh] w-full rounded-2xl bg-muted"
      />
    );
  if (isText)
    return (
      <pre className="max-h-[70vh] overflow-auto rounded-2xl bg-muted p-4 font-mono text-xs whitespace-pre-wrap">
        {text}
      </pre>
    );
  return (
    <p className="text-muted-foreground">
      There is no preview for this file type.
    </p>
  );
}

const BARS = 120;

function VoiceWaveform() {
  const [levels, setLevels] = React.useState<number[]>(() =>
    Array(BARS).fill(0),
  );

  React.useEffect(() => {
    let cancelled = false;
    let frame = 0;
    let last = 0;
    let stream: MediaStream | undefined;
    let audio: AudioContext | undefined;
    navigator.mediaDevices
      ?.getUserMedia({ audio: true })
      .then((s) => {
        stream = s;
        if (cancelled) return;
        audio = new AudioContext();
        const analyser = audio.createAnalyser();
        analyser.fftSize = 512;
        audio.createMediaStreamSource(s).connect(analyser);
        const data = new Uint8Array(analyser.fftSize);
        const tick = (time: number) => {
          frame = requestAnimationFrame(tick);
          if (time - last < 60) return;
          last = time;
          analyser.getByteTimeDomainData(data);
          let peak = 0;
          for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
          setLevels((l) => [...l.slice(1), Math.min(1, peak / 48)]);
        };
        frame = requestAnimationFrame(tick);
      })
      .catch(() => {})
      .finally(() => {
        if (cancelled) for (const t of stream?.getTracks() ?? []) t.stop();
      });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      for (const t of stream?.getTracks() ?? []) t.stop();
      audio?.close();
    };
  }, []);

  return (
    <div
      aria-hidden
      className="flex h-10 min-w-0 flex-1 items-center justify-end gap-1 overflow-hidden px-2"
    >
      {levels.map((level, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: bars are positional
          key={i}
          className="w-0.5 shrink-0 rounded-full bg-muted-foreground"
          style={{ height: `${Math.max(2, level * 32)}px` }}
        />
      ))}
    </div>
  );
}

const MENU_ROW = "gap-3 py-2.5 text-base";

const MORPH_ICON =
  "transition-[opacity,scale,filter] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[active=false]:scale-50 data-[active=false]:opacity-0 data-[active=false]:blur-[2px] motion-reduce:transition-opacity";
