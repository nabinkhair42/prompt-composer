"use client";

import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const LATEST = [
  { id: "auto", label: "Auto", description: "Decides how long to think" },
  { id: "instant", label: "Instant", description: "Answers right away" },
  {
    id: "thinking",
    label: "Thinking",
    description: "Thinks longer for better answers",
  },
  { id: "pro", label: "Pro", description: "Research-grade intelligence" },
];

const LEGACY = [
  { id: "gpt-4.1", label: "GPT-4.1" },
  { id: "gpt-4o", label: "GPT-4o" },
  { id: "o3", label: "o3" },
];

const OLDEST = [
  { id: "gpt-4", label: "GPT-4" },
  { id: "gpt-3.5", label: "GPT-3.5" },
];

const ALL = [...LATEST, ...LEGACY, ...OLDEST];

export function modelLabel(id: string) {
  return ALL.find((m) => m.id === id)?.label ?? id;
}

export function ModelSwitcher({
  value,
  onValueChange,
}: {
  value: string;
  onValueChange: (id: string) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="lg" className="text-lg" />}
      >
        ChatGPT
        <span className="text-muted-foreground">{modelLabel(value)}</span>
        <ChevronDownIcon data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
          <DropdownMenuLabel>ChatGPT 5</DropdownMenuLabel>
          {LATEST.map((m) => (
            <DropdownMenuRadioItem
              key={m.id}
              value={m.id}
              closeOnClick
              className="flex-col items-start gap-0.5"
            >
              {m.label}
              <span className="font-normal text-muted-foreground">
                {m.description}
              </span>
            </DropdownMenuRadioItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Legacy models</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-48">
              {LEGACY.map((m) => (
                <DropdownMenuRadioItem key={m.id} value={m.id} closeOnClick>
                  {m.label}
                </DropdownMenuRadioItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>Older models</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-40">
                  {OLDEST.map((m) => (
                    <DropdownMenuRadioItem key={m.id} value={m.id} closeOnClick>
                      {m.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
