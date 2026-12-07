"use server";

import { z } from "zod";
import { formDataToObject, runAuthed, type FormState } from "@/lib/auth/action";
import { uuidSchema } from "@/lib/validation/common";
import { walletFormSchema, walletUpdateSchema } from "./schemas/wallet";
import { createWallet, setWalletArchived, updateWallet } from "./services/wallet-service";

export async function createWalletAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(walletFormSchema, formDataToObject(formData), ({ client, user }, values) =>
    createWallet(client, user.id, values),
  );
}

export async function updateWalletAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(walletUpdateSchema, formDataToObject(formData), ({ client }, { id, ...values }) =>
    updateWallet(client, id, values),
  );
}

export async function archiveWalletAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(
    z.object({ id: uuidSchema, archived: z.enum(["true", "false"]) }),
    formDataToObject(formData),
    ({ client }, { id, archived }) => setWalletArchived(client, id, archived === "true"),
  );
}
