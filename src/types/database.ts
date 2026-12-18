/*
 * Database types mirroring supabase/migrations.
 * Regenerate with `pnpm db:types` once the local Supabase stack is running and
 * keep this file in sync with the migrations until then.
 */

export type WalletType = "cash" | "bank" | "e_wallet" | "savings" | "credit_card" | "pay_later" | "other";
export type CategoryKind = "income" | "expense";
export type TransactionType = "income" | "expense" | "transfer_in" | "transfer_out";
export type TaskStatus = "todo" | "in_progress" | "completed" | "cancelled";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type EventCategory = "general" | "work" | "personal" | "health" | "study" | "finance" | "time_block";
export type TimeCategory = "work" | "study" | "personal_development" | "exercise" | "entertainment" | "rest" | "other";

type Timestamps = { created_at: string; updated_at: string };

type Table<Row, Required extends keyof Row, Optional extends keyof Row = never> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Pick<Row, Optional>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type ProfileRow = {
  id: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
} & Timestamps;

export type PreferencesRow = {
  user_id: string;
  locale: "vi" | "en";
  timezone: string;
  currency: string;
  theme: "light" | "dark" | "system";
  week_starts_on: number;
  focus_minutes: number;
  short_break_minutes: number;
  long_break_minutes: number;
} & Timestamps;

export type WalletRow = {
  id: string;
  user_id: string;
  name: string;
  type: WalletType;
  currency: string;
  opening_balance: number;
  icon: string | null;
  color: string | null;
  description: string | null;
  archived_at: string | null;
} & Timestamps;

export type CategoryRow = {
  id: string;
  user_id: string;
  kind: CategoryKind;
  name: string;
  system_key: string | null;
  icon: string | null;
  color: string | null;
  archived_at: string | null;
} & Timestamps;

export type TransferRow = {
  id: string;
  user_id: string;
  from_wallet_id: string;
  to_wallet_id: string;
  amount: number;
  occurred_on: string;
  note: string | null;
  idempotency_key: string | null;
} & Timestamps;

export type TransactionRow = {
  id: string;
  user_id: string;
  wallet_id: string;
  type: TransactionType;
  amount: number;
  signed_amount: number;
  occurred_on: string;
  category_id: string | null;
  description: string | null;
  note: string | null;
  transfer_id: string | null;
  refund_of_id: string | null;
  idempotency_key: string | null;
  interest_posting_id: string | null;
  debt_charge_id: string | null;
  debt_repayment_id: string | null;
} & Timestamps;

export type ProjectRow = {
  id: string;
  user_id: string;
  name: string;
  color: string | null;
  archived_at: string | null;
} & Timestamps;

export type TaskRow = {
  id: string;
  user_id: string;
  project_id: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_on: string | null;
  completed_at: string | null;
} & Timestamps;

export type CalendarEventRow = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  all_day: boolean;
  starts_at: string | null;
  ends_at: string | null;
  start_date: string | null;
  end_date: string | null;
  category: EventCategory;
  task_id: string | null;
} & Timestamps;

export type TimeEntryRow = {
  id: string;
  user_id: string;
  task_id: string | null;
  project_id: string | null;
  category: TimeCategory;
  description: string | null;
  started_at: string;
  ended_at: string | null;
} & Timestamps;

export type InterestRatePeriod = "monthly" | "annual";
export type InterestBalanceMethod = "daily_balance" | "period_end_balance";
export type InterestPostingFrequency = "daily" | "monthly";

export type InterestTermsRow = {
  id: string;
  user_id: string;
  wallet_id: string;
  effective_from: string;
  enabled: boolean;
  rate: number;
  rate_period: InterestRatePeriod;
  balance_method: InterestBalanceMethod;
  posting_frequency: InterestPostingFrequency;
  created_at: string;
};

export type InterestPostingRow = {
  id: string;
  user_id: string;
  wallet_id: string;
  period_start: string;
  period_end: string;
  posted_on: string;
  amount: number;
  calculation: unknown;
  numerator: number;
  carry_in: number;
  carry_out: number;
  reversal_of_id: string | null;
  created_at: string;
};

export type DebtType = "credit_card" | "pay_later";

/** `pending` is true while periods remain unposted after this call (catch-up work is capped per call). */
export type CatchUpResult = { processed: number; pending: boolean };
export type DebtCompounding = "simple" | "compound";
export type DebtAccountRow = {
  id: string;
  user_id: string;
  wallet_id: string;
  creditor: string | null;
  credit_limit: number | null;
  opened_on: string;
  statement_day: number;
  due_day: number;
  grace_if_paid_in_full: boolean;
} & Timestamps;
export type DebtTermsRow = {
  id: string;
  user_id: string;
  wallet_id: string;
  effective_from: string;
  rate: number;
  rate_period: InterestRatePeriod;
  compounding: DebtCompounding;
  posting_frequency: InterestPostingFrequency;
  created_at: string;
};
export type DebtStatementRow = {
  id: string;
  user_id: string;
  wallet_id: string;
  cycle_start: string;
  statement_date: string;
  due_date: string;
  statement_balance: number;
  outstanding_interest: number;
  created_at: string;
};
export type DebtChargeRow = {
  id: string;
  user_id: string;
  wallet_id: string;
  statement_id: string | null;
  period_start: string;
  period_end: string;
  posted_on: string;
  status: "charged" | "zero" | "waived";
  amount: number;
  numerator: number;
  carry_in: number;
  carry_out: number;
  calculation: unknown;
  created_at: string;
};
export type DebtRepaymentRow = {
  id: string;
  user_id: string;
  kind: "repayment" | "reversal";
  source_wallet_id: string;
  debt_wallet_id: string;
  amount: number;
  principal_amount: number;
  interest_amount: number;
  occurred_on: string;
  note: string | null;
  idempotency_key: string | null;
  reversal_of_id: string | null;
  created_at: string;
};
export type DebtOverviewRow = {
  wallet_id: string;
  name: string;
  type: DebtType;
  archived_at: string | null;
  creditor: string | null;
  credit_limit: number | null;
  opened_on: string;
  statement_day: number;
  due_day: number;
  grace_if_paid_in_full: boolean;
  rate: number;
  rate_period: InterestRatePeriod;
  compounding: DebtCompounding;
  posting_frequency: InterestPostingFrequency;
  outstanding: number;
  principal: number;
  charged_interest: number;
  accrued_interest: number;
  closed_through: string | null;
  next_statement_date: string | null;
  next_due_date: string | null;
  next_due_amount: number;
  overdue_amount: number;
  status: "active" | "paid_off" | "closed";
  catch_up_pending: boolean;
};
export type DebtStatementStatusRow = Pick<
  DebtStatementRow,
  "id" | "cycle_start" | "statement_date" | "due_date" | "statement_balance" | "outstanding_interest"
> & {
  paid_by_due: number;
  paid_in_cycle: number;
  remaining: number;
  status: "paid" | "paid_late" | "partially_paid" | "unpaid" | "overdue";
  interest_status: DebtChargeRow["status"] | null;
  interest_amount: number | null;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, "id" | "email">;
      user_preferences: Table<PreferencesRow, "user_id">;
      wallets: Table<
        WalletRow,
        "user_id" | "name" | "type",
        "currency" | "opening_balance" | "icon" | "color" | "description" | "archived_at"
      >;
      categories: Table<CategoryRow, "user_id" | "kind" | "name", "system_key" | "icon" | "color" | "archived_at">;
      transfers: Table<TransferRow, never>;
      transactions: Table<TransactionRow, never>;
      interest_terms: Table<InterestTermsRow, never>;
      interest_postings: Table<InterestPostingRow, never>;
      debt_accounts: Table<DebtAccountRow, never>;
      debt_terms: Table<DebtTermsRow, never>;
      debt_statements: Table<DebtStatementRow, never>;
      debt_interest_charges: Table<DebtChargeRow, never>;
      debt_repayments: Table<DebtRepaymentRow, never>;
      projects: Table<ProjectRow, "user_id" | "name", "color" | "archived_at">;
      tasks: Table<TaskRow, "user_id" | "title", "project_id" | "description" | "status" | "priority" | "due_on">;
      calendar_events: Table<
        CalendarEventRow,
        "user_id" | "title",
        "description" | "all_day" | "starts_at" | "ends_at" | "start_date" | "end_date" | "category" | "task_id"
      >;
      time_entries: Table<
        TimeEntryRow,
        "user_id" | "started_at" | "ended_at",
        "task_id" | "project_id" | "category" | "description"
      >;
    };
    Views: {
      wallet_balances: {
        Row: { wallet_id: string; user_id: string; balance: number };
        Relationships: [];
      };
      finance_report_entries: {
        Row: {
          user_id: string;
          occurred_on: string;
          wallet_id: string;
          category_id: string | null;
          refund_of_id: string | null;
          income: number;
          expense: number;
          interest_income: number;
          interest_expense: number;
          debt_repayment_id: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      create_transaction: {
        Args: {
          p_wallet_id: string;
          p_type: "income" | "expense";
          p_amount: number;
          p_occurred_on: string;
          p_category_id?: string | null;
          p_description?: string | null;
          p_note?: string | null;
          p_refund_of_id?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: string;
      };
      update_transaction: {
        Args: {
          p_id: string;
          p_wallet_id: string;
          p_amount: number;
          p_occurred_on: string;
          p_category_id?: string | null;
          p_description?: string | null;
          p_note?: string | null;
        };
        Returns: undefined;
      };
      delete_transaction: { Args: { p_id: string }; Returns: undefined };
      create_transfer: {
        Args: {
          p_from_wallet_id: string;
          p_to_wallet_id: string;
          p_amount: number;
          p_occurred_on: string;
          p_note?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: string;
      };
      update_transfer: {
        Args: {
          p_id: string;
          p_from_wallet_id: string;
          p_to_wallet_id: string;
          p_amount: number;
          p_occurred_on: string;
          p_note?: string | null;
        };
        Returns: undefined;
      };
      delete_transfer: { Args: { p_id: string }; Returns: undefined };
      set_interest_terms: {
        Args: {
          p_wallet_id: string;
          p_effective_from: string;
          p_enabled: boolean;
          p_rate: number;
          p_rate_period: InterestRatePeriod;
          p_balance_method: InterestBalanceMethod;
          p_posting_frequency: InterestPostingFrequency;
        };
        Returns: string;
      };
      catch_up_interest: { Args: Record<string, never>; Returns: CatchUpResult[] };
      preview_interest: { Args: { p_wallet_id: string }; Returns: number | null };
      finance_details: {
        Args: { p_from: string; p_to: string };
        Returns: {
          assets: number;
          liabilities: number;
          interest_income: number;
          interest_expense: number;
          debt_payments: number;
        }[];
      };
      create_debt_account: {
        Args: {
          p_name: string;
          p_type: DebtType;
          p_opening_debt: number;
          p_creditor: string | null;
          p_credit_limit: number | null;
          p_opened_on: string;
          p_statement_day: number;
          p_due_day: number;
          p_grace: boolean;
          p_rate: number;
          p_rate_period: InterestRatePeriod;
          p_compounding: DebtCompounding;
          p_posting_frequency: InterestPostingFrequency;
        };
        Returns: string;
      };
      update_debt_account: {
        Args: { p_wallet_id: string; p_creditor: string | null; p_credit_limit: number | null };
        Returns: undefined;
      };
      set_debt_terms: {
        Args: {
          p_wallet_id: string;
          p_effective_from: string;
          p_rate: number;
          p_rate_period: InterestRatePeriod;
          p_compounding: DebtCompounding;
          p_posting_frequency: InterestPostingFrequency;
        };
        Returns: string;
      };
      create_debt_repayment: {
        Args: {
          p_source_wallet_id: string;
          p_debt_wallet_id: string;
          p_amount: number;
          p_principal: number;
          p_interest: number;
          p_occurred_on: string;
          p_note?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: string;
      };
      reverse_debt_repayment: { Args: { p_id: string }; Returns: string };
      catch_up_debts: { Args: Record<string, never>; Returns: CatchUpResult[] };
      debt_overview: { Args: Record<string, never>; Returns: DebtOverviewRow[] };
      debt_repayment_sources: { Args: Record<string, never>; Returns: { id: string; name: string; balance: number }[] };
      debt_statements: { Args: { p_wallet_id: string }; Returns: DebtStatementStatusRow[] };
      start_time_entry: {
        Args: {
          p_category?: TimeCategory;
          p_task_id?: string | null;
          p_project_id?: string | null;
          p_description?: string | null;
        };
        Returns: string;
      };
      stop_time_entry: { Args: Record<string, never>; Returns: string };
      finance_summary: {
        Args: { p_from: string; p_to: string };
        Returns: {
          total_balance: number;
          income: number;
          expense: number;
          refunds: number;
          net_cash_flow: number;
          spendable_balance: number;
        }[];
      };
      spending_by_category: {
        Args: { p_from: string; p_to: string };
        Returns: {
          category_id: string | null;
          category_name: string | null;
          system_key: string | null;
          color: string | null;
          amount: number;
        }[];
      };
      daily_cash_flow: {
        Args: { p_from: string; p_to: string };
        Returns: { day: string; income: number; expense: number }[];
      };
      time_by_category: {
        Args: { p_from: string; p_to: string; p_now?: string };
        Returns: { category: TimeCategory; seconds: number }[];
      };
      task_stats: {
        Args: { p_today: string };
        Returns: {
          todo: number;
          in_progress: number;
          overdue: number;
          completed: number;
          due_today: number;
        }[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
