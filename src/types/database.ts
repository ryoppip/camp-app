// Supabase のスキーマ型。
// `npm run db:types` で supabase/migrations から生成した内容に置き換える（手で編集しない）。
// ※ 現在は Phase 1 のマイグレーションに合わせて手書きした暫定版。

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name: string;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      guilds: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          invite_code: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          invite_code?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          invite_code?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "guilds_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      guild_members: {
        Row: {
          guild_id: string;
          user_id: string;
          role: Database["public"]["Enums"]["guild_role"];
          joined_at: string;
        };
        Insert: {
          guild_id: string;
          user_id: string;
          role?: Database["public"]["Enums"]["guild_role"];
          joined_at?: string;
        };
        Update: {
          guild_id?: string;
          user_id?: string;
          role?: Database["public"]["Enums"]["guild_role"];
          joined_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "guild_members_guild_id_fkey";
            columns: ["guild_id"];
            isOneToOne: false;
            referencedRelation: "guilds";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "guild_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };

      villages: {
        Row: {
          id: string;
          guild_id: string;
          name: string;
          description: string | null;
          status: Database["public"]["Enums"]["village_status"];
          schedule_step: number;
          selected_period_id: string | null;
          start_date: string | null;
          end_date: string | null;
          invite_code: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          guild_id: string;
          name: string;
          description?: string | null;
          status?: Database["public"]["Enums"]["village_status"];
          schedule_step?: number;
          selected_period_id?: string | null;
          start_date?: string | null;
          end_date?: string | null;
          invite_code?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          guild_id?: string;
          name?: string;
          description?: string | null;
          status?: Database["public"]["Enums"]["village_status"];
          schedule_step?: number;
          selected_period_id?: string | null;
          start_date?: string | null;
          end_date?: string | null;
          invite_code?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "villages_guild_id_fkey";
            columns: ["guild_id"];
            isOneToOne: false;
            referencedRelation: "guilds";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "villages_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "villages_selected_period_id_fkey";
            columns: ["selected_period_id"];
            isOneToOne: false;
            referencedRelation: "date_candidates";
            referencedColumns: ["id"];
          },
        ];
      };
      village_members: {
        Row: {
          village_id: string;
          user_id: string;
          role: Database["public"]["Enums"]["village_role"];
          attendance: Database["public"]["Enums"]["attendance_status"];
          joined_at: string;
        };
        Insert: {
          village_id: string;
          user_id: string;
          role?: Database["public"]["Enums"]["village_role"];
          attendance?: Database["public"]["Enums"]["attendance_status"];
          joined_at?: string;
        };
        Update: {
          village_id?: string;
          user_id?: string;
          role?: Database["public"]["Enums"]["village_role"];
          attendance?: Database["public"]["Enums"]["attendance_status"];
          joined_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "village_members_village_id_fkey";
            columns: ["village_id"];
            isOneToOne: false;
            referencedRelation: "villages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "village_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      date_candidates: {
        Row: {
          id: string;
          village_id: string;
          step: number;
          parent_id: string | null;
          label: string;
          start_date: string | null;
          end_date: string | null;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          village_id: string;
          step: number;
          parent_id?: string | null;
          label: string;
          start_date?: string | null;
          end_date?: string | null;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          village_id?: string;
          step?: number;
          parent_id?: string | null;
          label?: string;
          start_date?: string | null;
          end_date?: string | null;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "date_candidates_village_id_fkey";
            columns: ["village_id"];
            isOneToOne: false;
            referencedRelation: "villages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "date_candidates_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "date_candidates";
            referencedColumns: ["id"];
          },
        ];
      };
      date_responses: {
        Row: {
          candidate_id: string;
          user_id: string;
          village_id: string;
          answer: Database["public"]["Enums"]["date_answer"];
          comment: string | null;
          updated_at: string;
        };
        Insert: {
          candidate_id: string;
          user_id?: string;
          village_id?: string;
          answer: Database["public"]["Enums"]["date_answer"];
          comment?: string | null;
          updated_at?: string;
        };
        Update: {
          candidate_id?: string;
          user_id?: string;
          village_id?: string;
          answer?: Database["public"]["Enums"]["date_answer"];
          comment?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "date_responses_candidate_id_fkey";
            columns: ["candidate_id"];
            isOneToOne: false;
            referencedRelation: "date_candidates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "date_responses_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "date_responses_village_id_fkey";
            columns: ["village_id"];
            isOneToOne: false;
            referencedRelation: "villages";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      back_to_period_step: { Args: { p_village_id: string }; Returns: undefined };
      create_village: {
        Args: {
          p_guild_id: string;
          p_name: string;
          p_description?: string | null;
          p_periods?: Json;
        };
        Returns: string;
      };
      decide_schedule: {
        Args: { p_village_id: string; p_candidate_id: string };
        Returns: undefined;
      };
      is_village_member: { Args: { p_village_id: string }; Returns: boolean };
      is_village_organizer: { Args: { p_village_id: string }; Returns: boolean };
      reopen_schedule: { Args: { p_village_id: string }; Returns: undefined };
      select_schedule_period: {
        Args: { p_village_id: string; p_candidate_id: string };
        Returns: undefined;
      };
      create_guild: {
        Args: { p_name: string; p_description?: string | null };
        Returns: string;
      };
      is_guild_member: { Args: { p_guild_id: string }; Returns: boolean };
      is_guild_owner: { Args: { p_guild_id: string }; Returns: boolean };
      join_guild_by_code: { Args: { p_code: string }; Returns: string };
      normalize_invite_code: { Args: { p_code: string }; Returns: string };
      preview_guild_by_code: {
        Args: { p_code: string };
        Returns: {
          id: string;
          name: string;
          description: string | null;
          member_count: number;
          is_member: boolean;
        }[];
      };
      regenerate_guild_invite_code: {
        Args: { p_guild_id: string };
        Returns: string;
      };
      shares_guild_with: { Args: { p_user_id: string }; Returns: boolean };
    };
    Enums: {
      attendance_status: "undecided" | "going" | "not_going";
      date_answer: "yes" | "maybe" | "no";
      guild_role: "owner" | "member";
      village_role: "organizer" | "member";
      village_status: "planning" | "scheduled" | "preparing" | "finished";
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Row"];
export type Enums<T extends keyof PublicSchema["Enums"]> =
  PublicSchema["Enums"][T];
