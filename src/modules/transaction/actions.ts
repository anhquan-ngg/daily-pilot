"use server";

import { z } from "zod";
import { formDataToObject, runAuthed, type FormState } from "@/lib/auth/action";
import { uuidSchema } from "@/lib/validation/common";
import { categoryArchiveSchema, categoryFormSchema, categoryUpdateSchema } from "./schemas/category";
import {
  transactionFormSchema,
  transactionUpdateSchema,
  transferFormSchema,
  transferUpdateSchema,
} from "./schemas/transaction";
import {
  archiveCategory,
  createCategory,
  createTransaction,
  createTransfer,
  deleteTransaction,
  deleteTransfer,
  updateCategory,
  updateTransaction,
  updateTransfer,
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

export async function updateTransferAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(transferUpdateSchema, formDataToObject(formData), ({ client }, { id, ...values }) =>
    updateTransfer(client, id, values),
  );
}

export async function createCategoryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(categoryFormSchema, formDataToObject(formData), ({ client, user }, values) =>
    createCategory(client, user.id, values),
  );
}

export async function updateCategoryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(categoryUpdateSchema, formDataToObject(formData), ({ client }, { id, ...values }) =>
    updateCategory(client, id, values),
  );
}

export async function archiveCategoryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(categoryArchiveSchema, formDataToObject(formData), ({ client }, { id, archived }) =>
    archiveCategory(client, id, archived),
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
