"use server";

import { formDataToObject, runAuthed, type FormState } from "@/lib/auth/action";
import { createDebtSchema, debtMetadataSchema, debtTermsSchema, repaymentSchema, reversalSchema } from "./schemas/debt";
import { createDebt, createRepayment, reverseRepayment, setDebtTerms, updateDebt } from "./services/debt-service";

export async function createDebtAction(_prev: FormState, fd: FormData) {
  return runAuthed(createDebtSchema, formDataToObject(fd), ({ client }, v) => createDebt(client, v));
}

export async function updateDebtAction(_prev: FormState, fd: FormData) {
  return runAuthed(debtMetadataSchema, formDataToObject(fd), ({ client }, v) => updateDebt(client, v));
}

export async function setDebtTermsAction(_prev: FormState, fd: FormData) {
  return runAuthed(debtTermsSchema, formDataToObject(fd), ({ client }, v) => setDebtTerms(client, v));
}

export async function createRepaymentAction(_prev: FormState, fd: FormData) {
  return runAuthed(repaymentSchema, formDataToObject(fd), ({ client }, v) => createRepayment(client, v));
}

export async function reverseRepaymentAction(_prev: FormState, fd: FormData) {
  return runAuthed(reversalSchema, formDataToObject(fd), ({ client }, v) => reverseRepayment(client, v.id));
}
