export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: Json | null
          tenant_id: string
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: Json | null
          tenant_id: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: Json | null
          tenant_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address: string | null
          branding: Json | null
          company_type: string | null
          created_at: string
          email: string | null
          id: string
          logo_url: string | null
          name: string
          owner_name: string | null
          phone: string | null
          slug: string | null
          status: string | null
          subscription_plan: string | null
          theme_color: string | null
        }
        Insert: {
          address?: string | null
          branding?: Json | null
          company_type?: string | null
          created_at?: string
          email?: string | null
          id?: string
          logo_url?: string | null
          name: string
          owner_name?: string | null
          phone?: string | null
          slug?: string | null
          status?: string | null
          subscription_plan?: string | null
          theme_color?: string | null
        }
        Update: {
          address?: string | null
          branding?: Json | null
          company_type?: string | null
          created_at?: string
          email?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          owner_name?: string | null
          phone?: string | null
          slug?: string | null
          status?: string | null
          subscription_plan?: string | null
          theme_color?: string | null
        }
        Relationships: []
      }
      media_assets: {
        Row: {
          category: Database["public"]["Enums"]["media_category"] | null
          company_id: string | null
          created_at: string
          file_name: string
          height: number | null
          id: string
          mime_type: string | null
          owner_id: string
          project_id: string
          size_bytes: number | null
          sort_order: number
          storage_path: string
          tenant_id: string | null
          width: number | null
        }
        Insert: {
          category?: Database["public"]["Enums"]["media_category"] | null
          company_id?: string | null
          created_at?: string
          file_name: string
          height?: number | null
          id?: string
          mime_type?: string | null
          owner_id: string
          project_id: string
          size_bytes?: number | null
          sort_order?: number
          storage_path: string
          tenant_id?: string | null
          width?: number | null
        }
        Update: {
          category?: Database["public"]["Enums"]["media_category"] | null
          company_id?: string | null
          created_at?: string
          file_name?: string
          height?: number | null
          id?: string
          mime_type?: string | null
          owner_id?: string
          project_id?: string
          size_bytes?: number | null
          sort_order?: number
          storage_path?: string
          tenant_id?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "media_assets_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      media_likes: {
        Row: {
          created_at: string
          id: string
          media_id: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          media_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          media_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "media_likes_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          description: string | null
          id: string
          name: string
        }
        Insert: {
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          company_id: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          is_super_admin: boolean
          role: Database["public"]["Enums"]["user_role"]
          timezone: string | null
        }
        Insert: {
          avatar_url?: string | null
          company_id?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          is_super_admin?: boolean
          role?: Database["public"]["Enums"]["user_role"]
          timezone?: string | null
        }
        Update: {
          avatar_url?: string | null
          company_id?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          is_super_admin?: boolean
          role?: Database["public"]["Enums"]["user_role"]
          timezone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      project_users: {
        Row: {
          project_id: string
          user_id: string
        }
        Insert: {
          project_id: string
          user_id: string
        }
        Update: {
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_users_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          assigned_client_id: string | null
          client_name: string | null
          company_id: string | null
          cover_path: string | null
          created_at: string
          id: string
          name: string
          owner_id: string
          shoot_date: string | null
          target_photos_no: number | null
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          assigned_client_id?: string | null
          client_name?: string | null
          company_id?: string | null
          cover_path?: string | null
          created_at?: string
          id?: string
          name: string
          owner_id: string
          shoot_date?: string | null
          target_photos_no?: number | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          assigned_client_id?: string | null
          client_name?: string | null
          company_id?: string | null
          cover_path?: string | null
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          shoot_date?: string | null
          target_photos_no?: number | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission_id: string
          role_id: string
        }
        Insert: {
          permission_id: string
          role_id: string
        }
        Update: {
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "tenant_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      selection_history: {
        Row: {
          actor_label: string | null
          changed_by: string | null
          created_at: string
          from_category: Database["public"]["Enums"]["media_category"] | null
          id: string
          media_id: string
          owner_id: string
          project_id: string
          source: Database["public"]["Enums"]["change_source"]
          to_category: Database["public"]["Enums"]["media_category"] | null
        }
        Insert: {
          actor_label?: string | null
          changed_by?: string | null
          created_at?: string
          from_category?: Database["public"]["Enums"]["media_category"] | null
          id?: string
          media_id: string
          owner_id: string
          project_id: string
          source?: Database["public"]["Enums"]["change_source"]
          to_category?: Database["public"]["Enums"]["media_category"] | null
        }
        Update: {
          actor_label?: string | null
          changed_by?: string | null
          created_at?: string
          from_category?: Database["public"]["Enums"]["media_category"] | null
          id?: string
          media_id?: string
          owner_id?: string
          project_id?: string
          source?: Database["public"]["Enums"]["change_source"]
          to_category?: Database["public"]["Enums"]["media_category"] | null
        }
        Relationships: [
          {
            foreignKeyName: "selection_history_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_history_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      share_tokens: {
        Row: {
          can_categorize: boolean
          created_at: string
          expires_at: string | null
          id: string
          owner_id: string
          project_id: string
          revoked: boolean
          token: string
        }
        Insert: {
          can_categorize?: boolean
          created_at?: string
          expires_at?: string | null
          id?: string
          owner_id: string
          project_id: string
          revoked?: boolean
          token?: string
        }
        Update: {
          can_categorize?: boolean
          created_at?: string
          expires_at?: string | null
          id?: string
          owner_id?: string
          project_id?: string
          revoked?: boolean
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "share_tokens_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_members: {
        Row: {
          created_at: string
          id: string
          invited_email: string | null
          role_id: string
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          invited_email?: string | null
          role_id: string
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invited_email?: string | null
          role_id?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_members_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "tenant_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_roles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_system: boolean
          name: string
          tenant_id: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          name: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          name?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_roles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          address: string | null
          admin_email: string | null
          admin_name: string | null
          color_theme: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          domain: string | null
          employee_id_prefix: string | null
          id: string
          is_suspended: boolean
          login_method: string | null
          logo_url: string | null
          name: string
          slug: string
          stripe_customer_id: string | null
          subscription_tier: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          admin_email?: string | null
          admin_name?: string | null
          color_theme?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          domain?: string | null
          employee_id_prefix?: string | null
          id?: string
          is_suspended?: boolean
          login_method?: string | null
          logo_url?: string | null
          name: string
          slug: string
          stripe_customer_id?: string | null
          subscription_tier?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          admin_email?: string | null
          admin_name?: string | null
          color_theme?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          domain?: string | null
          employee_id_prefix?: string | null
          id?: string
          is_suspended?: boolean
          login_method?: string | null
          logo_url?: string | null
          name?: string
          slug?: string
          stripe_customer_id?: string | null
          subscription_tier?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_share_project: {
        Args: { _token: string }
        Returns: {
          can_categorize: boolean
          client_name: string
          project_id: string
          project_name: string
          shoot_date: string
        }[]
      }
      get_tenant_role: { Args: { checking_tenant_id: string }; Returns: string }
      is_tenant_admin: {
        Args: { checking_tenant_id: string }
        Returns: boolean
      }
      is_tenant_member: {
        Args: { checking_tenant_id: string }
        Returns: boolean
      }
      list_share_media: {
        Args: { _token: string }
        Returns: {
          category: Database["public"]["Enums"]["media_category"]
          created_at: string
          file_name: string
          id: string
          mime_type: string
          size_bytes: number
          storage_path: string
        }[]
      }
      provision_company: {
        Args: {
          p_address: string
          p_admin_email: string
          p_admin_name: string
          p_admin_password: string
          p_email: string
          p_name: string
          p_phone: string
          p_slug: string
          p_theme_color: string
        }
        Returns: Json
      }
      provision_or_reset_tenant_member: {
        Args: {
          target_email: string
          target_password: string
          target_role_id: string
          target_tenant_id: string
        }
        Returns: Json
      }
      revert_media_category: {
        Args: { _history_id: string }
        Returns: Database["public"]["Enums"]["media_category"]
      }
      set_share_media_category: {
        Args: {
          _category: Database["public"]["Enums"]["media_category"]
          _media_id: string
          _token: string
        }
        Returns: undefined
      }
      share_signed_path: {
        Args: { _media_id: string; _token: string }
        Returns: string
      }
    }
    Enums: {
      change_source: "owner" | "client" | "system"
      media_category:
        | "final"
        | "must_edit"
        | "shortlist"
        | "reject"
        | "reel"
        | "album"
      user_role:
        | "super_admin"
        | "company_admin"
        | "staff"
        | "client"
        | "employee"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      change_source: ["owner", "client", "system"],
      media_category: [
        "final",
        "must_edit",
        "shortlist",
        "reject",
        "reel",
        "album",
      ],
      user_role: [
        "super_admin",
        "company_admin",
        "staff",
        "client",
        "employee",
      ],
    },
  },
} as const
