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
    };
    Views: { [_ in never]: never };
    Functions: {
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
      guild_role: "owner" | "member";
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Row"];
export type Enums<T extends keyof PublicSchema["Enums"]> =
  PublicSchema["Enums"][T];
