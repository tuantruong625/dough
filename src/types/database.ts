// Generated types — run `supabase gen types typescript --local` to regenerate after migrations
// This is a temporary stub; replace with generated output once the DB is running

export type Json = string | number | boolean | null | { [key: string]: Json } | Json[]

export interface Database {
  public: {
    Tables: {
      households: {
        Row: {
          id: string
          name: string
          created_at: string
          created_by: string
        }
        Insert: Omit<Database['public']['Tables']['households']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['households']['Insert']>
        Relationships: []
      }
      profiles: {
        Row: {
          id: string
          household_id: string | null
          display_name: string
          role: 'partner_1' | 'partner_2' | null
          avatar_url: string | null
          timezone: string
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['profiles']['Row'], 'created_at'>
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>
        Relationships: []
      }
      accounts: {
        Row: {
          id: string
          household_id: string
          plaid_item_id: string | null
          plaid_account_id: string | null
          owner_type: 'joint' | 'individual'
          owner_user_id: string | null
          account_type: 'depository' | 'credit' | 'loan' | 'investment'
          account_subtype: string | null
          name: string
          mask: string | null
          current_balance: number | null
          available_balance: number | null
          currency: string
          is_manual: boolean
          is_archived: boolean
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['accounts']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['accounts']['Insert']>
        Relationships: []
      }
      transactions: {
        Row: {
          id: string
          household_id: string
          account_id: string
          plaid_transaction_id: string | null
          amount: number
          currency: string
          date: string
          authorized_date: string | null
          merchant_name: string | null
          description: string | null
          plaid_category: string[] | null
          category_id: string | null
          category_override: boolean
          tag: 'joint' | 'individual' | null
          notes: string | null
          is_pending: boolean
          is_recurring: boolean
          recurring_id: string | null
          is_hidden: boolean
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['transactions']['Row'], 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['transactions']['Insert']>
        Relationships: []
      }
      categories: {
        Row: {
          id: string
          household_id: string | null
          name: string
          parent_id: string | null
          icon: string | null
          color: string | null
          budget_group: 'need' | 'want' | 'savings' | null
          is_system: boolean
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['categories']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['categories']['Insert']>
        Relationships: []
      }
      budgets: {
        Row: {
          id: string
          household_id: string
          category_id: string
          scope: 'household' | 'individual'
          user_id: string | null
          monthly_amount: number
          effective_from: string
          effective_to: string | null
          alert_threshold_pct: number
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['budgets']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['budgets']['Insert']>
        Relationships: []
      }
      splits: {
        Row: {
          id: string
          household_id: string
          transaction_id: string | null
          payer_user_id: string
          total_amount: number
          payer_share: number
          payee_share: number
          split_type: 'equal' | 'percentage' | 'amount'
          status: 'pending' | 'settled' | 'cancelled'
          settled_at: string | null
          settlement_transaction_id: string | null
          note: string | null
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['splits']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['splits']['Insert']>
        Relationships: []
      }
      mortgage_details: {
        Row: {
          id: string
          account_id: string
          original_principal: number
          current_principal: number
          interest_rate: number
          term_months: number
          amortization_months: number
          payment_frequency: 'monthly' | 'biweekly' | 'weekly' | 'accelerated_biweekly'
          regular_payment: number
          start_date: string
          renewal_date: string | null
          prepayment_allowance_pct: number | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['mortgage_details']['Row'], 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['mortgage_details']['Insert']>
        Relationships: []
      }
      financial_rules: {
        Row: {
          id: string
          household_id: string
          rule_key: '50_30_20' | 'emergency_fund' | 'housing_ratio' | 'dti_ratio' | 'savings_rate' | 'credit_utilization' | 'mortgage_prepayment'
          is_enabled: boolean
          config: Json
          last_evaluated_at: string | null
          last_status: 'pass' | 'warn' | 'fail' | null
        }
        Insert: Omit<Database['public']['Tables']['financial_rules']['Row'], 'id' | 'last_evaluated_at' | 'last_status'>
        Update: Partial<Database['public']['Tables']['financial_rules']['Insert']>
        Relationships: []
      }
      notifications: {
        Row: {
          id: string
          household_id: string
          user_id: string | null
          type: string
          title: string
          body: string | null
          data: Json | null
          read_at: string | null
          push_sent_at: string | null
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['notifications']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['notifications']['Insert']>
        Relationships: []
      }
      household_invites: {
        Row: {
          id: string
          household_id: string
          invite_code: string
          expires_at: string
          created_by: string
          accepted_by: string | null
          accepted_at: string | null
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['household_invites']['Row'], 'id' | 'created_at' | 'accepted_by' | 'accepted_at'>
        Update: Partial<Database['public']['Tables']['household_invites']['Insert']>
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      current_household_id: {
        Args: Record<never, never>
        Returns: string
      }
      create_household: {
        Args: { p_name: string }
        Returns: { success: boolean; household_id: string | null; error: string | null }
      }
      accept_household_invite: {
        Args: { p_invite_code: string }
        Returns: { success: boolean; household_id: string | null; error: string | null }
      }
    }
  }
}
