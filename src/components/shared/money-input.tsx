"use client";

import type { ChangeEvent } from "react";
import { Input } from "@/components/ui/input";

const ungroup = (value: string) => value.replace(/[.,\s]/g, "");

function formatAmount(value: string, allowNegative: boolean) {
  const ungrouped = ungroup(value);
  if (!(allowNegative ? /^-?\d*$/ : /^\d*$/).test(ungrouped)) return value;

  const negative = ungrouped.startsWith("-");
  const digits = (negative ? ungrouped.slice(1) : ungrouped).replace(/^0+(?=\d)/, "");
  const firstGroup = digits.length % 3;
  const groups = [digits.slice(0, firstGroup), ...(digits.slice(firstGroup).match(/\d{3}/g) ?? [])];
  return (negative ? "-" : "") + groups.filter(Boolean).join(".");
}

function formatEdit(event: ChangeEvent<HTMLInputElement>, allowNegative: boolean) {
  const input = event.currentTarget;
  const { value, selectionStart, selectionEnd, selectionDirection } = input;
  const formatted = formatAmount(value, allowNegative);
  if (value === formatted) return;

  const deletingBackward =
    event.nativeEvent instanceof InputEvent && event.nativeEvent.inputType === "deleteContentBackward";
  // Keep the caret next to the same digit when grouping changes, skipping the separator in the edit direction.
  const removedLeadingZeros = ungroup(value).length - ungroup(formatted).length;
  const restorePosition = (position: number | null) => {
    const prefix = ungroup(value.slice(0, position ?? value.length));
    let remaining = Math.max(prefix.startsWith("-") ? 1 : 0, prefix.length - removedLeadingZeros);
    let index = 0;
    while (remaining > 0 && index < formatted.length) {
      if (formatted[index++] !== ".") remaining--;
    }
    return !deletingBackward && formatted[index] === "." ? index + 1 : index;
  };

  input.value = formatted;
  input.setSelectionRange(
    restorePosition(selectionStart),
    restorePosition(selectionEnd),
    selectionDirection ?? undefined,
  );
}

export function MoneyInput({
  name,
  required = true,
  defaultValue,
  allowNegative = false,
  onValueChange,
}: {
  name: string;
  required?: boolean;
  defaultValue?: number | string;
  allowNegative?: boolean;
  onValueChange?: (value: string) => void;
}) {
  return (
    <Input
      id={name}
      name={name}
      inputMode={allowNegative ? "text" : "numeric"}
      autoComplete="off"
      placeholder="0"
      required={required}
      className="font-numeric tabular-nums"
      defaultValue={defaultValue == null ? undefined : formatAmount(String(defaultValue), allowNegative)}
      onChange={(event) => {
        formatEdit(event, allowNegative);
        onValueChange?.(event.currentTarget.value);
      }}
      pattern={allowNegative ? "-?[0-9][0-9.,\\s]*" : "[0-9][0-9.,\\s]*"}
    />
  );
}
