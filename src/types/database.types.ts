export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type EmploymentStatus = "ACTIVE" | "INACTIVE" | "ON_LEAVE";
export type PricingType = "PER_KG" | "PER_ITEM" | "FIXED";
export type OrderStatus =
  | "RECEIVED"
  | "SORTING"
  | "WASHING"
  | "DRYING"
  | "IRONING"
  | "QUALITY_CONTROL"
  | "PACKAGING"
  | "READY_FOR_PICKUP"
  | "COMPLETED"
  | "CANCELLED";
export type PaymentStatus = "UNPAID" | "PARTIAL" | "PAID" | "REFUNDED";
export type PaymentMethod = "CASH" | "QRIS" | "BANK_TRANSFER";
export type VerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";
export type ExpenseStatus = "ACTIVE" | "CANCELLED";
export type InventoryTransactionType =
  | "STOCK_IN"
  | "STOCK_OUT"
  | "ADJUSTMENT"
  | "PURCHASE"
  | "USAGE"
  | "WASTE";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          phone: string | null;
          role_id: string;
          is_active: boolean;
          employment_status: EmploymentStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name: string;
          phone?: string | null;
          role_id: string;
          is_active?: boolean;
          employment_status?: EmploymentStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string;
          phone?: string | null;
          role_id?: string;
          is_active?: boolean;
          employment_status?: EmploymentStatus;
          updated_at?: string;
        };
        Relationships: [];
      };
      roles: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          created_at?: string;
        };
        Update: {
          name?: string;
          description?: string | null;
        };
        Relationships: [];
      };
      permissions: {
        Row: {
          id: string;
          code: string;
          description: string | null;
        };
        Insert: {
          id?: string;
          code: string;
          description?: string | null;
        };
        Update: {
          code?: string;
          description?: string | null;
        };
        Relationships: [];
      };
      role_permissions: {
        Row: {
          id: string;
          role_id: string;
          permission_id: string;
        };
        Insert: {
          id?: string;
          role_id: string;
          permission_id: string;
        };
        Update: {
          role_id?: string;
          permission_id?: string;
        };
        Relationships: [];
      };
      customers: {
        Row: {
          id: string;
          name: string;
          phone: string | null;
          phone_normalized: string;
          address: string | null;
          notes: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          phone?: string | null;
          address?: string | null;
          notes?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          phone?: string | null;
          address?: string | null;
          notes?: string | null;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      services: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          category: string | null;
          pricing_type: PricingType;
          current_price: number;
          minimum_quantity: number;
          estimated_duration_hours: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          category?: string | null;
          pricing_type: PricingType;
          current_price: number;
          minimum_quantity?: number;
          estimated_duration_hours?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          description?: string | null;
          category?: string | null;
          pricing_type?: PricingType;
          current_price?: number;
          minimum_quantity?: number;
          estimated_duration_hours?: number;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      service_price_histories: {
        Row: {
          id: string;
          service_id: string;
          old_price: number;
          new_price: number;
          changed_by: string;
          changed_at: string;
          reason: string | null;
        };
        Insert: {
          id?: string;
          service_id: string;
          old_price: number;
          new_price: number;
          changed_by: string;
          changed_at?: string;
          reason?: string | null;
        };
        Update: {
          reason?: string | null;
        };
        Relationships: [];
      };
      orders: {
        Row: {
          id: string;
          order_number: string;
          customer_id: string;
          received_by: string;
          order_status: OrderStatus;
          payment_status: PaymentStatus;
          order_date: string;
          due_date: string | null;
          estimated_weight: number | null;
          actual_weight: number | null;
          subtotal: number;
          discount: number;
          additional_charges: number;
          total_amount: number;
          notes: string | null;
          internal_notes: string | null;
          cancellation_reason: string | null;
          cancelled_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          order_number: string;
          customer_id: string;
          received_by: string;
          order_status?: OrderStatus;
          payment_status?: PaymentStatus;
          order_date?: string;
          due_date?: string | null;
          estimated_weight?: number | null;
          actual_weight?: number | null;
          subtotal?: number;
          discount?: number;
          additional_charges?: number;
          total_amount?: number;
          notes?: string | null;
          internal_notes?: string | null;
          cancellation_reason?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          customer_id?: string;
          order_status?: OrderStatus;
          payment_status?: PaymentStatus;
          order_date?: string;
          due_date?: string | null;
          estimated_weight?: number | null;
          actual_weight?: number | null;
          subtotal?: number;
          discount?: number;
          additional_charges?: number;
          total_amount?: number;
          notes?: string | null;
          internal_notes?: string | null;
          cancellation_reason?: string | null;
          cancelled_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      order_items: {
        Row: {
          id: string;
          order_id: string;
          service_id: string | null;
          service_name_snapshot: string;
          pricing_type_snapshot: PricingType;
          unit_price_snapshot: number;
          quantity: number;
          unit: string;
          subtotal: number;
          notes: string | null;
        };
        Insert: {
          id?: string;
          order_id: string;
          service_id?: string | null;
          service_name_snapshot: string;
          pricing_type_snapshot: PricingType;
          unit_price_snapshot: number;
          quantity: number;
          unit: string;
          subtotal: number;
          notes?: string | null;
        };
        Update: {
          quantity?: number;
          subtotal?: number;
          notes?: string | null;
        };
        Relationships: [];
      };
      order_status_histories: {
        Row: {
          id: string;
          order_id: string;
          previous_status: OrderStatus | null;
          new_status: OrderStatus;
          changed_by: string;
          notes: string | null;
          changed_at: string;
        };
        Insert: {
          id?: string;
          order_id: string;
          previous_status?: OrderStatus | null;
          new_status: OrderStatus;
          changed_by: string;
          notes?: string | null;
          changed_at?: string;
        };
        Update: {
          notes?: string | null;
        };
        Relationships: [];
      };
      order_qr_codes: {
        Row: {
          id: string;
          order_id: string;
          token_hash: string;
          token_ciphertext: string;
          generated_at: string;
          revoked_at: string | null;
        };
        Insert: {
          id?: string;
          order_id: string;
          token_hash: string;
          token_ciphertext: string;
          generated_at?: string;
          revoked_at?: string | null;
        };
        Update: {
          token_hash?: string;
          token_ciphertext?: string;
          generated_at?: string;
          revoked_at?: string | null;
        };
        Relationships: [];
      };
      payments: {
        Row: {
          id: string;
          order_id: string;
          payment_number: string;
          payment_method: PaymentMethod;
          amount: number;
          reference_number: string | null;
          verification_status: VerificationStatus;
          received_at: string | null;
          verified_by: string | null;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          order_id: string;
          payment_number: string;
          payment_method: PaymentMethod;
          amount: number;
          reference_number?: string | null;
          verification_status?: VerificationStatus;
          received_at?: string | null;
          verified_by?: string | null;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          verification_status?: VerificationStatus;
          received_at?: string | null;
          verified_by?: string | null;
          notes?: string | null;
        };
        Relationships: [];
      };
      payment_reversals: {
        Row: {
          id: string;
          payment_id: string;
          amount: number;
          reason: string;
          processed_by: string;
          processed_at: string;
        };
        Insert: {
          id?: string;
          payment_id: string;
          amount: number;
          reason: string;
          processed_by: string;
          processed_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          user_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          old_values: Json | null;
          new_values: Json | null;
          ip_address: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          old_values?: Json | null;
          new_values?: Json | null;
          ip_address?: string | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      business_settings: {
        Row: {
          id: string;
          setting_key: string;
          setting_value: Json;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          setting_key: string;
          setting_value: Json;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          setting_value?: Json;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      qc_templates: {
        Row: {
          id: string;
          name: string;
          service_id: string | null;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          service_id?: string | null;
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          name?: string;
          service_id?: string | null;
          is_active?: boolean;
        };
        Relationships: [];
      };
      qc_template_items: {
        Row: {
          id: string;
          template_id: string;
          label: string;
          is_required: boolean;
          sort_order: number;
        };
        Insert: {
          id?: string;
          template_id: string;
          label: string;
          is_required?: boolean;
          sort_order?: number;
        };
        Update: {
          label?: string;
          is_required?: boolean;
          sort_order?: number;
        };
        Relationships: [];
      };
      quality_checks: {
        Row: {
          id: string;
          order_id: string;
          inspector_id: string;
          status: string;
          notes: string | null;
          inspected_at: string | null;
          damage_report: string | null;
          stain_report: string | null;
          photo_paths: string[];
        };
        Insert: {
          id?: string;
          order_id: string;
          inspector_id: string;
          status?: string;
          notes?: string | null;
          inspected_at?: string | null;
          damage_report?: string | null;
          stain_report?: string | null;
          photo_paths?: string[];
        };
        Update: {
          inspector_id?: string;
          status?: string;
          notes?: string | null;
          inspected_at?: string | null;
          damage_report?: string | null;
          stain_report?: string | null;
          photo_paths?: string[];
        };
        Relationships: [];
      };
      quality_check_items: {
        Row: {
          id: string;
          quality_check_id: string;
          template_item_id: string | null;
          label_snapshot: string;
          is_passed: boolean | null;
          notes: string | null;
          is_required_snapshot: boolean;
        };
        Insert: {
          id?: string;
          quality_check_id: string;
          template_item_id?: string | null;
          label_snapshot: string;
          is_passed?: boolean | null;
          notes?: string | null;
          is_required_snapshot?: boolean;
        };
        Update: {
          is_passed?: boolean | null;
          notes?: string | null;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          recipient_id: string;
          type: string;
          title: string;
          message: string;
          entity_type: string | null;
          entity_id: string | null;
          is_read: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          recipient_id: string;
          type: string;
          title: string;
          message: string;
          entity_type?: string | null;
          entity_id?: string | null;
          is_read?: boolean;
          created_at?: string;
        };
        Update: {
          is_read?: boolean;
        };
        Relationships: [];
      };
      idempotency_keys: {
        Row: {
          id: string;
          key: string;
          user_id: string;
          endpoint: string;
          request_hash: string;
          response_status: number | null;
          response_body: Json | null;
          created_at: string;
          expires_at: string;
        };
        Insert: {
          id?: string;
          key: string;
          user_id: string;
          endpoint: string;
          request_hash: string;
          response_status?: number | null;
          response_body?: Json | null;
          created_at?: string;
          expires_at: string;
        };
        Update: {
          response_status?: number | null;
          response_body?: Json | null;
        };
        Relationships: [];
      };
      expense_categories: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          is_active: boolean;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          is_active?: boolean;
        };
        Update: {
          name?: string;
          description?: string | null;
          is_active?: boolean;
        };
        Relationships: [];
      };
      expenses: {
        Row: {
          id: string;
          category_id: string;
          amount: number;
          description: string;
          expense_date: string;
          payment_method: PaymentMethod | null;
          created_by: string;
          created_at: string;
          status: ExpenseStatus;
          cancelled_at: string | null;
          cancelled_by: string | null;
          cancellation_reason: string | null;
        };
        Insert: {
          id?: string;
          category_id: string;
          amount: number;
          description: string;
          expense_date?: string;
          payment_method?: PaymentMethod | null;
          created_by: string;
          created_at?: string;
          status?: ExpenseStatus;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          cancellation_reason?: string | null;
        };
        Update: {
          category_id?: string;
          amount?: number;
          description?: string;
          expense_date?: string;
          payment_method?: PaymentMethod | null;
          status?: ExpenseStatus;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          cancellation_reason?: string | null;
        };
        Relationships: [];
      };
      inventory_categories: {
        Row: {
          id: string;
          name: string;
          description: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
        };
        Update: {
          name?: string;
          description?: string | null;
        };
        Relationships: [];
      };
      suppliers: {
        Row: {
          id: string;
          name: string;
          phone: string | null;
          address: string | null;
          notes: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          phone?: string | null;
          address?: string | null;
          notes?: string | null;
        };
        Update: {
          name?: string;
          phone?: string | null;
          address?: string | null;
          notes?: string | null;
        };
        Relationships: [];
      };
      inventory_items: {
        Row: {
          id: string;
          category_id: string | null;
          supplier_id: string | null;
          name: string;
          sku: string | null;
          unit: string;
          current_stock: number;
          minimum_stock: number;
          average_purchase_price: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          category_id?: string | null;
          supplier_id?: string | null;
          name: string;
          sku?: string | null;
          unit: string;
          current_stock?: number;
          minimum_stock?: number;
          average_purchase_price?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          category_id?: string | null;
          supplier_id?: string | null;
          name?: string;
          sku?: string | null;
          unit?: string;
          minimum_stock?: number;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      inventory_transactions: {
        Row: {
          id: string;
          inventory_item_id: string;
          transaction_type: InventoryTransactionType;
          quantity: number;
          unit_cost: number | null;
          reference_type: string | null;
          reference_id: string | null;
          notes: string | null;
          created_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          inventory_item_id: string;
          transaction_type: InventoryTransactionType;
          quantity: number;
          unit_cost?: number | null;
          reference_type?: string | null;
          reference_id?: string | null;
          notes?: string | null;
          created_by: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      generate_order_number: {
        Args: { p_order_date?: string };
        Returns: string;
      };
      save_customer: {
        Args: {
          p_customer_id: string | null;
          p_name: string;
          p_phone: string | null;
          p_address: string | null;
          p_notes: string | null;
        };
        Returns: Json;
      };
      set_customer_status: {
        Args: { p_customer_id: string; p_is_active: boolean };
        Returns: Json;
      };
      create_service: {
        Args: {
          p_name: string;
          p_description: string | null;
          p_category: string | null;
          p_pricing_type: PricingType;
          p_current_price: number;
          p_minimum_quantity: number;
          p_estimated_duration_hours: number;
        };
        Returns: Json;
      };
      update_service: {
        Args: {
          p_service_id: string;
          p_name: string;
          p_description: string | null;
          p_category: string | null;
          p_pricing_type: PricingType;
          p_current_price: number;
          p_minimum_quantity: number;
          p_estimated_duration_hours: number;
          p_reason?: string | null;
        };
        Returns: Json;
      };
      set_service_status: {
        Args: { p_service_id: string; p_is_active: boolean };
        Returns: Json;
      };
      create_order: {
        Args: {
          p_customer_id: string;
          p_order_date: string;
          p_due_date: string | null;
          p_estimated_weight: number | null;
          p_actual_weight: number | null;
          p_discount: number;
          p_additional_charges: number;
          p_notes: string | null;
          p_internal_notes: string | null;
          p_items: Json;
          p_qr_token_hash: string;
          p_qr_token_ciphertext: string;
          p_idempotency_key: string;
          p_request_hash: string;
        };
        Returns: Json;
      };
      update_order: {
        Args: {
          p_order_id: string;
          p_customer_id: string;
          p_due_date: string | null;
          p_estimated_weight: number | null;
          p_actual_weight: number | null;
          p_discount: number;
          p_additional_charges: number;
          p_notes: string | null;
          p_internal_notes: string | null;
          p_items: Json;
          p_reason?: string | null;
        };
        Returns: Json;
      };
      cancel_order: {
        Args: { p_order_id: string; p_reason: string };
        Returns: Json;
      };
      recalculate_order: {
        Args: { p_order_id: string; p_reason?: string | null };
        Returns: Json;
      };
      get_customer_stats: {
        Args: { p_customer_id: string };
        Returns: Json;
      };
      transition_order_status: {
        Args: {
          p_order_id: string;
          p_new_status: OrderStatus;
          p_notes?: string | null;
        };
        Returns: Json;
      };
      correct_order_status: {
        Args: {
          p_order_id: string;
          p_new_status: OrderStatus;
          p_reason: string;
        };
        Returns: Json;
      };
      resolve_order_qr: {
        Args: { p_token_hash: string };
        Returns: Json;
      };
      rotate_order_qr: {
        Args: {
          p_order_id: string;
          p_token_hash: string;
          p_token_ciphertext: string;
        };
        Returns: Json;
      };
      revoke_order_qr: {
        Args: { p_order_id: string };
        Returns: Json;
      };
      start_quality_check: {
        Args: { p_order_id: string };
        Returns: Json;
      };
      submit_quality_check: {
        Args: {
          p_check_id: string;
          p_items: Json;
          p_notes: string | null;
          p_damage_report: string | null;
          p_stain_report: string | null;
          p_photo_paths?: string[];
        };
        Returns: Json;
      };
      save_qc_template: {
        Args: {
          p_template_id: string | null;
          p_name: string;
          p_service_id: string | null;
          p_is_active: boolean;
          p_items: Json;
        };
        Returns: Json;
      };
      generate_order_reminders: {
        Args: Record<string, never>;
        Returns: Json;
      };
      generate_payment_number: {
        Args: { p_date?: string };
        Returns: string;
      };
      create_payment: {
        Args: {
          p_order_id: string;
          p_payment_method: PaymentMethod;
          p_amount: number;
          p_reference_number: string | null;
          p_notes: string | null;
          p_idempotency_key: string;
          p_request_hash: string;
        };
        Returns: Json;
      };
      verify_payment: {
        Args: { p_payment_id: string };
        Returns: Json;
      };
      reject_payment: {
        Args: { p_payment_id: string; p_reason: string };
        Returns: Json;
      };
      reverse_payment: {
        Args: {
          p_payment_id: string;
          p_amount: number;
          p_reason: string;
          p_idempotency_key: string;
          p_request_hash: string;
        };
        Returns: Json;
      };
      save_expense: {
        Args: {
          p_expense_id: string | null;
          p_category_id: string;
          p_amount: number;
          p_description: string;
          p_expense_date: string;
          p_payment_method: PaymentMethod | null;
          p_idempotency_key?: string | null;
          p_request_hash?: string | null;
        };
        Returns: Json;
      };
      cancel_expense: {
        Args: { p_expense_id: string; p_reason: string };
        Returns: Json;
      };
      save_inventory_category: {
        Args: {
          p_category_id: string | null;
          p_name: string;
          p_description: string | null;
        };
        Returns: Json;
      };
      save_supplier: {
        Args: {
          p_supplier_id: string | null;
          p_name: string;
          p_phone: string | null;
          p_address: string | null;
          p_notes: string | null;
        };
        Returns: Json;
      };
      save_inventory_item: {
        Args: {
          p_item_id: string | null;
          p_category_id: string | null;
          p_supplier_id: string | null;
          p_name: string;
          p_sku: string | null;
          p_unit: string;
          p_minimum_stock: number;
          p_is_active: boolean;
        };
        Returns: Json;
      };
      record_inventory_transaction: {
        Args: {
          p_item_id: string;
          p_transaction_type: string;
          p_quantity: number;
          p_unit_cost: number | null;
          p_reference_type: string | null;
          p_reference_id: string | null;
          p_notes: string | null;
        };
        Returns: Json;
      };
      set_inventory_negative_policy: {
        Args: { p_allow: boolean };
        Returns: Json;
      };
      get_dashboard_summary: {
        Args: { p_date?: string | null };
        Returns: Json;
      };
      get_dashboard_trend: {
        Args: { p_start: string; p_end: string };
        Returns: Json;
      };
      report_revenue: {
        Args: { p_start: string; p_end: string };
        Returns: Json;
      };
      report_payments: {
        Args: { p_start: string; p_end: string };
        Returns: Json;
      };
      report_expenses: {
        Args: { p_start: string; p_end: string };
        Returns: Json;
      };
      report_orders: {
        Args: {
          p_start: string;
          p_end: string;
          p_status?: string | null;
          p_payment_status?: string | null;
          p_service_id?: string | null;
          p_employee_id?: string | null;
        };
        Returns: Json;
      };
      report_inventory: {
        Args: { p_start: string; p_end: string };
        Returns: Json;
      };
      report_services: {
        Args: { p_start: string; p_end: string };
        Returns: Json;
      };
      report_customers: {
        Args: { p_start: string; p_end: string };
        Returns: Json;
      };
      report_employees: {
        Args: { p_start: string; p_end: string };
        Returns: Json;
      };
      report_delayed: {
        Args: { p_as_of?: string | null };
        Returns: Json;
      };
      log_report_export: {
        Args: {
          p_report_type: string;
          p_format: string;
          p_filters?: Json;
        };
        Returns: Json;
      };
      create_employee_profile: {
        Args: {
          p_user_id: string;
          p_email: string;
          p_full_name: string;
          p_phone: string | null;
          p_role_id: string;
        };
        Returns: Json;
      };
      update_employee: {
        Args: {
          p_profile_id: string;
          p_full_name: string;
          p_phone: string | null;
          p_role_id: string;
          p_employment_status: string;
          p_reason?: string | null;
        };
        Returns: Json;
      };
      set_employee_status: {
        Args: {
          p_profile_id: string;
          p_is_active: boolean;
          p_reason?: string | null;
        };
        Returns: Json;
      };
      save_business_settings: {
        Args: {
          p_settings: Json;
          p_reason?: string | null;
        };
        Returns: Json;
      };
      set_business_logo_path: {
        Args: { p_logo_path: string | null };
        Returns: Json;
      };
      generate_all_order_reminders: {
        Args: Record<string, never>;
        Returns: Json;
      };
      cleanup_expired_idempotency_keys: {
        Args: Record<string, never>;
        Returns: Json;
      };
    };
    Enums: {
      employment_status: EmploymentStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
