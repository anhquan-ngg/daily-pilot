"use server";

import { formDataToObject, runAuthed, type FormState } from "@/lib/auth/action";
import { preferencesSchema } from "./schemas/preferences";
import { savePreferences } from "./services/profile-service";

export async function savePreferencesAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(preferencesSchema, formDataToObject(formData), ({ client, user }, values) =>
    savePreferences(client, user.id, values),
  );
}
