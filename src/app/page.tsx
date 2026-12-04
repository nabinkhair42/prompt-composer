"use client";

import { FileTextIcon } from "lucide-react";
import * as React from "react";
import { ModelSwitcher, modelLabel } from "@/components/model-switcher";
import {
  PromptComposer,
  type PromptComposerMessage,
} from "@/components/prompt-composer";
import { GLOBE_STYLE, RICH_TEXT } from "@/components/prompt-editor";
import {
  Attachment,
  AttachmentContent,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { InputGroup } from "@/components/ui/input-group";
import { Message, MessageContent } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { cn } from "@/lib/utils";

type ChatMessage = {
  id: number;
  role: "user" | "assistant";
  text: string;
  html?: string;
  files?: string[];
};

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const noopSubscribe = () => () => {};

export default function Home() {
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = React.useState(false);
  const [model, setModel] = React.useState("auto");
  const replyTimer = React.useRef<number>(undefined);
  const composerRef = React.useRef<HTMLDivElement>(null);
  const composerTop = React.useRef<number | null>(null);
  const hasMessages = messages.length > 0;
  const hello = React.useSyncExternalStore(noopSubscribe, greeting, () => "");

  React.useLayoutEffect(() => {
    const el = composerRef.current;
    const from = composerTop.current;
    composerTop.current = null;
    if (!hasMessages || !el || from === null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const delta = from - el.getBoundingClientRect().top;
    el.animate(
      [{ transform: `translateY(${delta}px)` }, { transform: "none" }],
      { duration: 350, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
    );
  }, [hasMessages]);

  React.useEffect(() => () => window.clearTimeout(replyTimer.current), []);

  function handleSubmit({
    text,
    html,
    files,
    tool,
    think,
  }: PromptComposerMessage) {
    if (!hasMessages && composerRef.current) {
      composerTop.current = composerRef.current.getBoundingClientRect().top;
    }
    setMessages((current) => [
      ...current,
      {
        id: current.length,
        role: "user",
        text,
        html,
        files: files.map((f) => f.name),
      },
    ]);
    setStreaming(true);
    window.clearTimeout(replyTimer.current);
    replyTimer.current = window.setTimeout(() => {
      const extras = [modelLabel(model), tool, think && "think"]
        .filter(Boolean)
        .join(", ");
      setMessages((current) => [
        ...current,
        {
          id: current.length,
          role: "assistant",
          text: `This is a demo reply (using ${extras}).`,
        },
      ]);
      setStreaming(false);
    }, 1600);
  }

  function handleStop() {
    window.clearTimeout(replyTimer.current);
    setStreaming(false);
  }

  const disclaimer = (
    <p className="text-center text-xs text-muted-foreground">
      AI can make mistakes. Check important info.
    </p>
  );

  return (
    <main className="relative flex h-dvh flex-col bg-muted/60 dark:bg-background">
      <header
        className={cn(
          "flex shrink-0 items-center p-2",
          !hasMessages && "absolute inset-x-0 top-0",
        )}
      >
        <ModelSwitcher value={model} onValueChange={setModel} />
      </header>
      {hasMessages ? (
        <MessageScrollerProvider autoScroll>
          <MessageScroller className="flex-1">
            <MessageScrollerViewport>
              <MessageScrollerContent className="mx-auto w-full max-w-3xl px-4 py-8">
                {messages.map((message) => (
                  <MessageScrollerItem
                    key={message.id}
                    messageId={String(message.id)}
                    scrollAnchor={message.role === "user"}
                  >
                    <Message align={message.role === "user" ? "end" : "start"}>
                      <MessageContent>
                        {message.files?.map((name) => (
                          <Attachment key={name} size="xs">
                            <AttachmentMedia>
                              <FileTextIcon />
                            </AttachmentMedia>
                            <AttachmentContent>
                              <AttachmentTitle>{name}</AttachmentTitle>
                            </AttachmentContent>
                          </Attachment>
                        ))}
                        {message.text && (
                          <Bubble
                            align={message.role === "user" ? "end" : "start"}
                            variant={
                              message.role === "user" ? "secondary" : "ghost"
                            }
                          >
                            {message.html ? (
                              <BubbleContent
                                className={RICH_TEXT}
                                style={GLOBE_STYLE}
                                // biome-ignore lint/security/noDangerouslySetInnerHtml: ProseMirror serialises only its own schema, so this HTML holds no script
                                dangerouslySetInnerHTML={{
                                  __html: message.html,
                                }}
                              />
                            ) : (
                              <BubbleContent className="whitespace-pre-wrap">
                                {message.text}
                              </BubbleContent>
                            )}
                          </Bubble>
                        )}
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                ))}
                {streaming && (
                  <MessageScrollerItem messageId="pending">
                    <Message>
                      <MessageContent>
                        <Bubble variant="ghost">
                          <BubbleContent>
                            <span className="shimmer">Thinking…</span>
                          </BubbleContent>
                        </Bubble>
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                )}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>
      ) : (
        <h1 className="flex flex-1 items-end justify-center px-4 pb-8 text-center font-heading text-3xl font-medium">
          {hello}
        </h1>
      )}

      <div
        ref={composerRef}
        className={cn(
          "mx-auto flex w-full max-w-3xl flex-col gap-2 px-4",
          hasMessages && "pb-4",
        )}
      >
        <React.Suspense
          fallback={<InputGroup className="h-14 rounded-full bg-card" />}
        >
          <PromptComposer
            onSubmit={handleSubmit}
            status={streaming ? "streaming" : "idle"}
            onStop={handleStop}
            menuSide={hasMessages ? "top" : "bottom"}
          />
        </React.Suspense>
        {hasMessages && disclaimer}
      </div>
      {!hasMessages && (
        <footer className="flex flex-1 items-end justify-center px-4 py-4">
          {disclaimer}
        </footer>
      )}
    </main>
  );
}
