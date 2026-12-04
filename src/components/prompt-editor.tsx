"use client";

import { type Editor, mergeAttributes, Node } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import {
  type NodeViewProps,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  useEditorState,
} from "@tiptap/react";
import { BubbleMenu, type BubbleMenuProps } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import {
  BoldIcon,
  BookOpenIcon,
  ChevronDownIcon,
  ExternalLinkIcon,
  GlobeIcon,
  ImageIcon,
  ItalicIcon,
  LinkIcon,
  type LucideIcon,
  PencilIcon,
  TelescopeIcon,
} from "lucide-react";
import * as React from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  ButtonGroup,
  ButtonGroupSeparator,
} from "@/components/ui/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export const TOOLS = [
  {
    id: "create-image",
    label: "Create image",
    description: "Visualize anything",
    icon: ImageIcon,
  },
  {
    id: "web-search",
    label: "Web search",
    description: "Find real-time news and info",
    icon: GlobeIcon,
  },
  {
    id: "deep-research",
    label: "Deep research",
    description: "Get a detailed report",
    icon: TelescopeIcon,
  },
  {
    id: "study",
    label: "Study",
    description: "Learn a new concept",
    icon: BookOpenIcon,
  },
] as const satisfies readonly {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
}[];

export type ToolId = (typeof TOOLS)[number]["id"];

const toolById = (id: unknown) => TOOLS.find((t) => t.id === id);

const LUCIDE_GLOBE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>';

export const GLOBE_STYLE = {
  "--globe": `url("data:image/svg+xml,${encodeURIComponent(LUCIDE_GLOBE)}")`,
} as React.CSSProperties;

const LINK_CLASS =
  "text-primary before:mr-1 before:inline-block before:size-[1em] before:bg-current before:align-[-0.125em] before:content-[''] before:[mask:var(--globe)_center/contain_no-repeat]";

export const RICH_TEXT =
  "wrap-break-word [&_a]:text-primary [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_code]:rounded-md [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.875em] [&_em]:italic [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:text-lg [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-6 [&_pre]:rounded-xl [&_pre]:bg-muted [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-6";

const PILL_CLASS = "font-medium text-primary";

function ToolPillView({ node }: NodeViewProps) {
  const tool = toolById(node.attrs.id);
  return (
    <NodeViewWrapper
      as="span"
      className={`${PILL_CLASS} inline-flex items-baseline gap-1`}
    >
      {tool && <tool.icon className="size-4 self-center" />}
      {tool?.label}
    </NodeViewWrapper>
  );
}

const ToolPill = Node.create({
  name: "toolPill",
  group: "inline",
  inline: true,
  atom: true,
  selectable: false,
  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-tool"),
        renderHTML: (attrs) => ({ "data-tool": attrs.id }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-tool]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, { class: PILL_CLASS }),
      toolById(node.attrs.id)?.label ?? "",
    ];
  },
  renderText: () => "",
  addNodeView() {
    return ReactNodeViewRenderer(ToolPillView);
  },
});

export function promptExtensions(placeholder: () => string) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      horizontalRule: false,
      trailingNode: false,
      link: {
        autolink: true,
        linkOnPaste: true,
        openOnClick: false,
        defaultProtocol: "https",
        HTMLAttributes: { class: LINK_CLASS, target: null },
      },
    }),
    Placeholder.configure({ placeholder }),
    ToolPill,
  ];
}

function pillsOf(doc: Editor["state"]["doc"]) {
  const pills: { pos: number; id: unknown }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "toolPill") pills.push({ pos, id: node.attrs.id });
  });
  return pills;
}

export function activeToolOf(editor: Editor): ToolId | null {
  return toolById(pillsOf(editor.state.doc)[0]?.id)?.id ?? null;
}

export function insertTool(
  editor: Editor,
  id: ToolId,
  replace?: { from: number; to: number },
) {
  editor
    .chain()
    .focus()
    .command(({ tr }) => {
      if (replace) tr.delete(replace.from, replace.to);
      for (const pill of pillsOf(tr.doc).reverse())
        tr.replaceWith(
          pill.pos,
          pill.pos + 1,
          editor.schema.text(toolById(pill.id)?.label ?? " "),
        );
      return true;
    })
    .insertContent([
      { type: "toolPill", attrs: { id } },
      { type: "text", text: " " },
    ])
    .run();
}

export function removeTool(editor: Editor) {
  editor
    .chain()
    .focus()
    .command(({ tr }) => {
      for (const pill of pillsOf(tr.doc).reverse())
        tr.delete(pill.pos, pill.pos + 1);
      return true;
    })
    .run();
}

const BLOCKS = [
  { id: "paragraph", label: "Text" },
  { id: "h1", label: "Heading 1" },
  { id: "h2", label: "Heading 2" },
  { id: "h3", label: "Heading 3" },
  { id: "orderedList", label: "Numbered list" },
  { id: "bulletList", label: "Bulleted list" },
] as const;

type BlockId = (typeof BLOCKS)[number]["id"];

function blockOf(editor: Editor): BlockId {
  if (editor.isActive("orderedList")) return "orderedList";
  if (editor.isActive("bulletList")) return "bulletList";
  for (const level of [1, 2, 3] as const)
    if (editor.isActive("heading", { level })) return `h${level}`;
  return "paragraph";
}

function setBlock(editor: Editor, id: BlockId) {
  const chain = editor.chain().focus().clearNodes();
  if (id === "orderedList") chain.toggleOrderedList();
  else if (id === "bulletList") chain.toggleBulletList();
  else if (id !== "paragraph")
    chain.setHeading({ level: Number(id[1]) as 1 | 2 | 3 });
  chain.run();
}

function withProtocol(href: string) {
  return /^[a-z][a-z\d+.-]*:/i.test(href) ? href : `https://${href}`;
}

const MARKS = ["link", "bold", "italic"] as const;
type Mark = (typeof MARKS)[number];
type Draft = { field: "href" | "text"; value: string };

function linkElementAt(editor: Editor) {
  const { node } = editor.view.domAtPos(editor.state.selection.from);
  const element = node instanceof Element ? node : node.parentElement;
  return element?.closest("a") ?? null;
}

export function FormatMenu({ editor }: { editor: Editor }) {
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [blockMenuOpen, setBlockMenuOpen] = React.useState(false);
  const blockMenuOpenRef = React.useRef(false);
  const editorDom = React.useRef<HTMLElement>(null);
  editorDom.current = editor.view.dom;

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const { $from, $to, from, to, empty } = e.state.selection;
      return {
        marks: MARKS.filter((m) => e.isActive(m)),
        block: blockOf(e),
        multiline:
          !$from.sameParent($to) ||
          e.state.doc.textBetween(from, to, "\n", "\n").includes("\n"),
        onLink: empty && e.isActive("link"),
        href: (e.getAttributes("link").href as string | undefined) ?? "",
      };
    },
  });
  const block = BLOCKS.find((b) => b.id === state.block) ?? BLOCKS[0];

  const shouldShow = React.useCallback<
    NonNullable<BubbleMenuProps["shouldShow"]>
  >(({ editor: e, view, state: s, from, to, element }) => {
    const focused =
      view.hasFocus() ||
      element.contains(document.activeElement) ||
      blockMenuOpenRef.current;
    const selectsText = s.doc.textBetween(from, to).length > 0;
    const onLink = s.selection.empty && e.isActive("link");
    return focused && view.editable && (selectsText || onLink);
  }, []);

  const anchor = React.useCallback(() => {
    if (!editor.state.selection.empty) return null;
    const link = linkElementAt(editor);
    return (
      link && {
        getBoundingClientRect: () => link.getBoundingClientRect(),
        getClientRects: () => link.getClientRects(),
      }
    );
  }, [editor]);

  function openBlockMenu(open: boolean) {
    blockMenuOpenRef.current = open;
    setBlockMenuOpen(open);
  }

  function editLinkText() {
    editor.chain().extendMarkRange("link").run();
    const { from, to } = editor.state.selection;
    setDraft({ field: "text", value: editor.state.doc.textBetween(from, to) });
  }

  function startLink() {
    const { from, to } = editor.state.selection;
    const selected = editor.state.doc.textBetween(from, to).trim();
    setDraft({
      field: "href",
      value: state.href || (/^\S+\.\S+$/.test(selected) ? selected : ""),
    });
  }

  function applyDraft() {
    if (!draft) return;
    const value = draft.value.trim();
    const chain = editor.chain().focus().extendMarkRange("link");
    if (draft.field === "text" && value)
      chain.insertContent({
        type: "text",
        text: value,
        marks: [{ type: "link", attrs: { href: state.href } }],
      });
    else if (draft.field === "href" && value)
      chain.setLink({ href: withProtocol(value) });
    else if (draft.field === "href") chain.unsetLink();
    chain.run();
    setDraft(null);
  }

  function cancelDraft() {
    setDraft(null);
    editor.commands.focus();
  }

  function toggleMarks(next: Mark[]) {
    const flipped = (mark: Mark) =>
      next.includes(mark) !== state.marks.includes(mark);
    if (flipped("bold")) editor.chain().focus().toggleBold().run();
    if (flipped("italic")) editor.chain().focus().toggleItalic().run();
    if (!flipped("link")) return;
    if (state.marks.includes("link"))
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else startLink();
  }

  return (
    <BubbleMenu
      editor={editor}
      appendTo={() => document.body}
      shouldShow={shouldShow}
      getReferencedVirtualElement={anchor}
      options={{
        placement: "top-start",
        offset: 8,
        flip: true,
        shift: { padding: 8 },
        onHide: () => setDraft(null),
      }}
      className="z-50 flex items-center rounded-2xl bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-foreground/5 dark:ring-foreground/10"
      onMouseDown={(e) => {
        if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
      }}
    >
      {draft ? (
        <InputGroup className="w-72">
          <InputGroupInput
            autoFocus
            value={draft.value}
            onChange={(e) => setDraft({ ...draft, value: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyDraft();
              } else if (e.key === "Escape") {
                e.preventDefault();
                cancelDraft();
              }
            }}
            placeholder={draft.field === "href" ? "Paste a link" : "Link text"}
            aria-label={draft.field === "href" ? "Link address" : "Link text"}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton variant="default" onClick={applyDraft}>
              Apply
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      ) : state.onLink ? (
        <ButtonGroup>
          <a
            href={state.href}
            target="_blank"
            rel="noopener noreferrer"
            data-slot="button"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <ExternalLinkIcon data-icon="inline-start" />
            Open link
          </a>
          <ButtonGroupSeparator />
          <Button variant="ghost" size="sm" onClick={editLinkText}>
            <PencilIcon data-icon="inline-start" />
            Edit text
          </Button>
          <ButtonGroupSeparator />
          <Button variant="ghost" size="sm" onClick={startLink}>
            <LinkIcon data-icon="inline-start" />
            Edit link
          </Button>
        </ButtonGroup>
      ) : (
        <>
          <ToggleGroup
            multiple
            size="sm"
            spacing={0.5}
            value={state.marks}
            onValueChange={(next) => toggleMarks(next as Mark[])}
          >
            <ToggleGroupItem value="link" aria-label="Link">
              <LinkIcon />
            </ToggleGroupItem>
            <ToggleGroupItem value="bold" aria-label="Bold">
              <BoldIcon />
            </ToggleGroupItem>
            <ToggleGroupItem value="italic" aria-label="Italic">
              <ItalicIcon />
            </ToggleGroupItem>
          </ToggleGroup>
          <DropdownMenu open={blockMenuOpen} onOpenChange={openBlockMenu}>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="sm" aria-label="Text style" />
              }
            >
              {block.label}
              <ChevronDownIcon data-icon="inline-end" />
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-52" finalFocus={editorDom}>
              <DropdownMenuRadioGroup
                value={state.block}
                onValueChange={(id) => setBlock(editor, id as BlockId)}
              >
                {BLOCKS.map((b) => (
                  <DropdownMenuRadioItem
                    key={b.id}
                    value={b.id}
                    closeOnClick
                    disabled={state.multiline && b.id.startsWith("h")}
                  >
                    {b.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    </BubbleMenu>
  );
}
