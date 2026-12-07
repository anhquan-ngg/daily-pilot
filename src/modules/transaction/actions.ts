"use server";

import { z } from "zod";
import { formDataToObject, runAuthed, type FormState } from "@/lib/auth/action";
import { uuidSchema } from "@/lib/validation/common";
import { transactionFormSchema, transactionUpdateSchema, transferFormSchema } from "./schemas/transaction";
import {
  createTransaction,
  createTransfer,
  deleteTransaction,
  deleteTransfer,
  updateTransaction,
} from "./services/transaction-service";

export async function createTransactionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(transactionFormSchema, formDataToObject(formData), ({ client }, values) =>
    createTransaction(client, values),
  );
}

export async function updateTransactionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(transactionUpdateSchema, formDataToObject(formData), ({ client }, { id, ...values }) =>
    updateTransaction(client, id, values),
  );
}

export async function createTransferAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(transferFormSchema, formDataToObject(formData), ({ client }, values) =>
    createTransfer(client, values),
  );
}

const deleteSchema = z.object({
  id: uuidSchema,
  transferId: z.union([uuidSchema, z.literal("")]).optional(),
});

export async function deleteTransactionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(deleteSchema, formDataToObject(formData), ({ client }, { id, transferId }) =>
    transferId ? deleteTransfer(client, transferId) : deleteTransaction(client, id),
  );
}
