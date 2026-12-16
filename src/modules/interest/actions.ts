"use server";

import { formDataToObject, runAuthed, type FormState } from "@/lib/auth/action";
import { interestTermsSchema } from "./schemas/interest";
import { setInterestTerms } from "./services/interest-service";

export async function setInterestTermsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(interestTermsSchema, formDataToObject(formData), ({ client }, values) =>
    setInterestTerms(client, values),
  );
}
