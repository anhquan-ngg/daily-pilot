import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { MoneyInput } from "./money-input";

function renderAmount({ signed = false, defaultValue }: { signed?: boolean; defaultValue?: string } = {}) {
  const user = userEvent.setup();
  render(
    <form aria-label="Amount form">
      <label htmlFor="amount">Amount</label>
      <MoneyInput name="amount" required={!signed} allowNegative={signed} defaultValue={defaultValue} />
      <button type="reset">Reset</button>
    </form>,
  );
  const input = screen.getByLabelText<HTMLInputElement>("Amount");
  const form = screen.getByRole<HTMLFormElement>("form", { name: "Amount form" });
  return { user, input, form };
}

afterEach(cleanup);

describe("MoneyInput", () => {
  it("groups digits while typing and keeps the caret usable for edits around separators", async () => {
    const { user, input, form } = renderAmount();
    await user.type(input, "1234567");
    expect(input).toHaveValue("1.234.567");
    expect(new FormData(form).get("amount")).toBe("1.234.567");

    input.setSelectionRange(2, 2);
    await user.keyboard("{Backspace}{Backspace}9");
    expect(input).toHaveValue("9.234.567");

    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(input).toHaveValue("");
    expect(input).toBeInvalid();
  });

  it("formats signed defaults and pasted amounts without rounding, then restores the default on reset", async () => {
    const { user, input, form } = renderAmount({ signed: true, defaultValue: "-1200" });
    expect(input).toHaveValue("-1.200");
    await user.clear(input);
    await user.paste("-9,007,199,254,740,993");
    expect(new FormData(form).get("amount")).toBe("-9.007.199.254.740.993");

    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(input).toHaveValue("-1.200");
  });

  it("formats amounts typed after a zero opening balance without showing leading zero groups", async () => {
    const { user, input } = renderAmount({ signed: true, defaultValue: "0" });
    await user.type(input, "1000000");
    expect(input).toHaveValue("1.000.000");
  });

  it("does not silently turn malformed or negative transaction input into a positive amount", async () => {
    const { user, input } = renderAmount();
    await user.type(input, "-1000");
    expect(input).toHaveValue("-1000");
    expect(input).toBeInvalid();

    await user.clear(input);
    await user.paste("1.000VND");
    expect(input).toHaveValue("1.000VND");
    expect(input).toBeInvalid();
  });
});
