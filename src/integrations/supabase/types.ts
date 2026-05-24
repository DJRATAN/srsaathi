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
      profiles: {
        Row: {
          company_id: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          role: Database["public"]["Enums"]["user_role"]
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          role?: Database["public"]["Enums"]["user_role"]
        }
        Update: {
          company_id?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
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
          client_name: string | null
          company_id: string | null
          cover_path: string | null
          created_at: string
          id: string
          name: string
          owner_id: string
          shoot_date: string | null
          updated_at: string
        }
        Insert: {
          client_name?: string | null
          company_id?: string | null
          cover_path?: string | null
          created_at?: string
          id?: string
          name: string
          owner_id: string
          shoot_date?: string | null
          updated_at?: string
        }
        Update: {
          client_name?: string | null
          company_id?: string | null
          cover_path?: string | null
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          shoot_date?: string | null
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
      user_role: "super_admin" | "company_admin" | "staff" | "client"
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
      user_role: ["super_admin", "company_admin", "staff", "client"],
    },
  },
} as const
