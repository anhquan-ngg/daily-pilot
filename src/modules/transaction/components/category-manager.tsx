"use client";

import { Archive, ArchiveRestore, Pencil, Plus, Tag } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ActionForm } from "@/components/shared/action-form";
import { ConfirmAction } from "@/components/shared/confirm-delete";
import { Field } from "@/components/shared/field";
import { FormDialog } from "@/components/shared/form-dialog";
import { NativeSelect } from "@/components/shared/native-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defaultRecordColor } from "@/config/colors";
import type { CategoryRow } from "@/types/database";
import { archiveCategoryAction, createCategoryAction, updateCategoryAction } from "../actions";
import { CATEGORY_KINDS } from "../schemas/category";
import { categoryLabel } from "./transaction-forms";

function CategoryForm({ category, onDone }: { category?: CategoryRow; onDone?: () => void }) {
  const t = useTranslations();
  const isEdit = Boolean(category);
  return (
    <ActionForm
      action={isEdit ? updateCategoryAction : createCategoryAction}
      submitLabel={isEdit ? t("common.save") : t("common.create")}
      onSuccess={onDone}
    >
      {category ? <input type="hidden" name="id" value={category.id} /> : null}
      {isEdit ? null : (
        <Field name="kind" label={t("common.type")}>
          <NativeSelect id="kind" name="kind" defaultValue="expense">
            {CATEGORY_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`transactions.types.${kind}`)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      )}
      <Field name="name" label={t("common.name")}>
        <Input id="name" name="name" required maxLength={60} defaultValue={category?.name} autoComplete="off" />
      </Field>
      <Field name="color" label={t("wallets.color")}>
        <Input
          id="color"
          name="color"
          type="color"
          defaultValue={category?.color ?? defaultRecordColor}
          className="h-10 w-20 p-1"
        />
      </Field>
    </ActionForm>
  );
}

export function CategoryManager({ categories }: { categories: CategoryRow[] }) {
  const t = useTranslations();
  const [showArchived, setShowArchived] = useState(false);

  const visible = categories.filter((c) => showArchived || c.archived_at === null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Checkbox
            id="show-archived-categories"
            checked={showArchived}
            onCheckedChange={(checked) => setShowArchived(checked === true)}
          />
          <Label htmlFor="show-archived-categories" className="text-sm font-normal">
            {t("categories.showArchived")}
          </Label>
        </div>
        <FormDialog
          trigger={
            <Button>
              <Plus className="size-4" />
              {t("categories.new")}
            </Button>
          }
          title={t("categories.new")}
        >
          {<CategoryForm />}
        </FormDialog>
      </div>

      {CATEGORY_KINDS.map((kind) => {
        const list = visible.filter((c) => c.kind === kind);
        return (
          <div key={kind} className="space-y-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t(`transactions.types.${kind}`)}
            </h3>
            <ul className="divide-y rounded-card border bg-card">
              {list.map((cat) => {
                const isDefault = cat.system_key !== null;
                const archived = cat.archived_at !== null;
                return (
                  <li key={cat.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden
                        className="size-3 shrink-0 rounded-full"
                        style={{ backgroundColor: cat.color ?? "var(--primary)" }}
                      />
                      <span
                        className={
                          archived
                            ? "truncate text-sm text-muted-foreground line-through"
                            : "truncate text-sm font-medium"
                        }
                      >
                        {categoryLabel(t as never, t.has as never, cat)}
                      </span>
                      {isDefault ? (
                        <Badge variant="secondary" className="shrink-0 text-[11px]">
                          {t("categories.defaultBadge")}
                        </Badge>
                      ) : null}
                      {archived ? (
                        <Badge variant="outline" className="shrink-0 text-[11px]">
                          {t("common.archived")}
                        </Badge>
                      ) : null}
                    </div>
                    {isDefault ? null : (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <FormDialog
                          trigger={
                            <Button variant="ghost" size="icon" aria-label={t("common.edit")} title={t("common.edit")}>
                              <Pencil className="size-4" />
                            </Button>
                          }
                          title={t("categories.edit")}
                        >
                          {<CategoryForm category={cat} />}
                        </FormDialog>
                        <ConfirmAction
                          action={archiveCategoryAction}
                          fields={{ id: cat.id, archived: archived ? "false" : "true" }}
                          title={archived ? t("common.restore") : t("categories.archiveTitle")}
                          body={archived ? cat.name : t("categories.archiveBody")}
                          confirmLabel={archived ? t("common.restore") : t("common.archive")}
                          successMessage={t("common.saved")}
                          destructive={!archived}
                          trigger={
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={archived ? t("common.restore") : t("common.archive")}
                              title={archived ? t("common.restore") : t("common.archive")}
                            >
                              {archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
                            </Button>
                          }
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

export function CategoryManagerDialog({ categories }: { categories: CategoryRow[] }) {
  const t = useTranslations("categories");
  return (
    <FormDialog
      trigger={
        <Button variant="outline">
          <Tag className="size-4" />
          {t("manage")}
        </Button>
      }
      title={t("title")}
      description={t("subtitle")}
    >
      <CategoryManager categories={categories} />
    </FormDialog>
  );
}
