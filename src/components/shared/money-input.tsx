"use client";

import { Input } from "@/components/ui/input";

export function MoneyInput({
  name,
  required = true,
  defaultValue,
  allowNegative,
}: {
  name: string;
  required?: boolean;
  defaultValue?: number | string;
  allowNegative?: boolean;
}) {
  return (
    <Input
      id={name}
      name={name}
      inputMode={allowNegative ? "text" : "numeric"}
      autoComplete="off"
      placeholder="0"
      required={required}
      defaultValue={defaultValue}
      pattern={allowNegative ? "-?[0-9.,\\s]*" : "[0-9.,\\s]+"}
    />
  );
}
