// Supabase のスキーマ型。
// `npm run db:types` で supabase/migrations から生成した内容に置き換える（手で編集しない）。
// ※ 現在は supabase/migrations に合わせて手書きした暫定版。

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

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

      quests: {
        Row: {
          id: string;
          guild_id: string;
          title: string;
          description: string | null;
          schedule_mode: Database["public"]["Enums"]["schedule_mode"];
          status: Database["public"]["Enums"]["quest_status"];
          recruiting: boolean;
          capacity: number | null;
          schedule_step: number;
          selected_period_id: string | null;
          start_date: string | null;
          end_date: string | null;
          campsite_candidate_id: string | null;
          is_day_trip: boolean;
          answer_deadline: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          guild_id: string;
          title: string;
          description?: string | null;
          schedule_mode: Database["public"]["Enums"]["schedule_mode"];
          status?: Database["public"]["Enums"]["quest_status"];
          recruiting?: boolean;
          capacity?: number | null;
          schedule_step?: number;
          selected_period_id?: string | null;
          start_date?: string | null;
          end_date?: string | null;
          campsite_candidate_id?: string | null;
          is_day_trip?: boolean;
          answer_deadline?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          guild_id?: string;
          title?: string;
          description?: string | null;
          schedule_mode?: Database["public"]["Enums"]["schedule_mode"];
          status?: Database["public"]["Enums"]["quest_status"];
          recruiting?: boolean;
          capacity?: number | null;
          schedule_step?: number;
          selected_period_id?: string | null;
          start_date?: string | null;
          end_date?: string | null;
          campsite_candidate_id?: string | null;
          is_day_trip?: boolean;
          answer_deadline?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quests_guild_id_fkey";
            columns: ["guild_id"];
            isOneToOne: false;
            referencedRelation: "guilds";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quests_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quests_selected_period_id_fkey";
            columns: ["selected_period_id"];
            isOneToOne: false;
            referencedRelation: "date_candidates";
            referencedColumns: ["id"];
          },
        ];
      };
      quest_members: {
        Row: {
          quest_id: string;
          user_id: string;
          role: Database["public"]["Enums"]["quest_role"];
          joined_at: string;
        };
        Insert: {
          quest_id: string;
          user_id: string;
          role?: Database["public"]["Enums"]["quest_role"];
          joined_at?: string;
        };
        Update: {
          quest_id?: string;
          user_id?: string;
          role?: Database["public"]["Enums"]["quest_role"];
          joined_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quest_members_quest_id_fkey";
            columns: ["quest_id"];
            isOneToOne: false;
            referencedRelation: "quests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quest_members_user_id_fkey";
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
          quest_id: string;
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
          quest_id: string;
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
          quest_id?: string;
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
            foreignKeyName: "date_candidates_quest_id_fkey";
            columns: ["quest_id"];
            isOneToOne: false;
            referencedRelation: "quests";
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
          quest_id: string;
          answer: Database["public"]["Enums"]["date_answer"];
          ng_dates: string[];
          comment: string | null;
          updated_at: string;
        };
        Insert: {
          candidate_id: string;
          user_id?: string;
          quest_id?: string;
          answer: Database["public"]["Enums"]["date_answer"];
          ng_dates?: string[];
          comment?: string | null;
          updated_at?: string;
        };
        Update: {
          candidate_id?: string;
          user_id?: string;
          quest_id?: string;
          answer?: Database["public"]["Enums"]["date_answer"];
          ng_dates?: string[];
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
            foreignKeyName: "date_responses_quest_id_fkey";
            columns: ["quest_id"];
            isOneToOne: false;
            referencedRelation: "quests";
            referencedColumns: ["id"];
          },
        ];
      };
      campsite_candidates: {
        Row: {
          id: string;
          quest_id: string;
          name: string;
          url: string | null;
          sort_order: number;
          created_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          quest_id: string;
          name: string;
          url?: string | null;
          sort_order?: number;
          created_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          quest_id?: string;
          name?: string;
          url?: string | null;
          sort_order?: number;
          created_at?: string;
          created_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "campsite_candidates_quest_id_fkey";
            columns: ["quest_id"];
            isOneToOne: false;
            referencedRelation: "quests";
            referencedColumns: ["id"];
          },
        ];
      };
      campsite_votes: {
        Row: {
          quest_id: string;
          user_id: string;
          candidate_id: string;
          created_at: string;
        };
        Insert: {
          quest_id: string;
          user_id: string;
          candidate_id: string;
          created_at?: string;
        };
        Update: {
          quest_id?: string;
          user_id?: string;
          candidate_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "campsite_votes_candidate_id_fkey";
            columns: ["candidate_id"];
            isOneToOne: false;
            referencedRelation: "campsite_candidates";
            referencedColumns: ["id"];
          },
        ];
      };
      memory_albums: {
        Row: {
          quest_id: string;
          guild_id: string;
          title: string;
          start_date: string | null;
          end_date: string | null;
          deleted_at: string;
        };
        Insert: {
          quest_id: string;
          guild_id: string;
          title: string;
          start_date?: string | null;
          end_date?: string | null;
          deleted_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      quest_expenses: {
        Row: {
          id: string;
          quest_id: string;
          title: string;
          amount: number;
          paid_by: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          quest_id: string;
          title: string;
          amount: number;
          paid_by: string;
          created_by?: string | null;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "quest_expenses_quest_id_fkey";
            columns: ["quest_id"];
            isOneToOne: false;
            referencedRelation: "quests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quest_expenses_paid_by_fkey";
            columns: ["paid_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      quest_expense_shares: {
        Row: {
          expense_id: string;
          user_id: string;
          quest_id: string;
        };
        Insert: {
          expense_id: string;
          user_id: string;
          quest_id: string;
        };
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "quest_expense_shares_expense_id_fkey";
            columns: ["expense_id"];
            isOneToOne: false;
            referencedRelation: "quest_expenses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quest_expense_shares_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      quest_recipes: {
        Row: {
          id: string;
          quest_id: string;
          title: string;
          url: string;
          image_url: string | null;
          servings: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          quest_id: string;
          title: string;
          url: string;
          image_url?: string | null;
          servings?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "quest_recipes_quest_id_fkey";
            columns: ["quest_id"];
            isOneToOne: false;
            referencedRelation: "quests";
            referencedColumns: ["id"];
          },
        ];
      };
      quest_recipe_ingredients: {
        Row: {
          id: string;
          recipe_id: string;
          quest_id: string;
          name: string;
          amount: string | null;
          sort_order: number;
          is_done: boolean;
        };
        Insert: {
          id?: string;
          recipe_id: string;
          quest_id: string;
          name: string;
          amount?: string | null;
          sort_order?: number;
          is_done?: boolean;
        };
        Update: {
          is_done?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "quest_recipe_ingredients_recipe_id_fkey";
            columns: ["recipe_id"];
            isOneToOne: false;
            referencedRelation: "quest_recipes";
            referencedColumns: ["id"];
          },
        ];
      };
      quest_item_ideas: {
        Row: {
          id: string;
          quest_id: string;
          kind: Database["public"]["Enums"]["item_kind"];
          category: string;
          name: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          quest_id: string;
          kind: Database["public"]["Enums"]["item_kind"];
          category: string;
          name: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          quest_id?: string;
          kind?: Database["public"]["Enums"]["item_kind"];
          category?: string;
          name?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quest_item_ideas_quest_id_fkey";
            columns: ["quest_id"];
            isOneToOne: false;
            referencedRelation: "quests";
            referencedColumns: ["id"];
          },
        ];
      };
      quest_item_assignees: {
        Row: {
          item_id: string;
          user_id: string;
          quest_id: string;
          created_at: string;
        };
        Insert: {
          item_id: string;
          user_id: string;
          quest_id?: string;
          created_at?: string;
        };
        Update: {
          item_id?: string;
          user_id?: string;
          quest_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quest_item_assignees_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "quest_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quest_item_assignees_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quest_item_assignees_quest_id_fkey";
            columns: ["quest_id"];
            isOneToOne: false;
            referencedRelation: "quests";
            referencedColumns: ["id"];
          },
        ];
      };
      quest_items: {
        Row: {
          id: string;
          quest_id: string;
          kind: Database["public"]["Enums"]["item_kind"];
          category: string;
          name: string;
          quantity: string | null;
          assignee_id: string | null;
          is_done: boolean;
          is_preset: boolean;
          sort_order: number;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          quest_id: string;
          kind?: Database["public"]["Enums"]["item_kind"];
          category?: string;
          name: string;
          quantity?: string | null;
          assignee_id?: string | null;
          is_done?: boolean;
          is_preset?: boolean;
          sort_order?: number;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          kind?: Database["public"]["Enums"]["item_kind"];
          category?: string;
          name?: string;
          quantity?: string | null;
          assignee_id?: string | null;
          is_done?: boolean;
          is_preset?: boolean;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "quest_items_quest_id_fkey";
            columns: ["quest_id"];
            isOneToOne: false;
            referencedRelation: "quests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quest_items_assignee_id_fkey";
            columns: ["assignee_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quest_items_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      quest_photos: {
        Row: {
          guild_id: string;
          id: string;
          quest_id: string;
          path: string;
          thumb_path: string;
          width: number;
          height: number;
          caption: string | null;
          uploaded_by: string | null;
          created_at: string;
        };
        Insert: {
          guild_id?: string;
          id?: string;
          quest_id: string;
          path: string;
          thumb_path: string;
          width: number;
          height: number;
          caption?: string | null;
          uploaded_by?: string | null;
          created_at?: string;
        };
        Update: {
          caption?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "quest_photos_quest_id_fkey";
            columns: ["quest_id"];
            isOneToOne: false;
            referencedRelation: "quests";
            referencedColumns: ["id"];
          },
        ];
      };
      memory_notes: {
        Row: {
          guild_id: string;
          id: string;
          quest_id: string;
          user_id: string | null;
          body: string;
          created_at: string;
        };
        Insert: {
          guild_id?: string;
          id?: string;
          quest_id: string;
          user_id?: string | null;
          body: string;
          created_at?: string;
        };
        Update: {
          body?: string;
        };
        Relationships: [
          {
            foreignKeyName: "memory_notes_quest_id_fkey";
            columns: ["quest_id"];
            isOneToOne: false;
            referencedRelation: "quests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "memory_notes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      quest_sites: {
        Row: {
          quest_id: string;
          address: string | null;
          phone: string | null;
          booking_status: Database["public"]["Enums"]["booking_status"];
          booked_by: string | null;
          booking_ref: string | null;
          price: string | null;
          site_no: string | null;
          check_in: string | null;
          check_out: string | null;
          notes: string | null;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          quest_id: string;
          address?: string | null;
          phone?: string | null;
          booking_status?: Database["public"]["Enums"]["booking_status"];
          booked_by?: string | null;
          booking_ref?: string | null;
          price?: string | null;
          site_no?: string | null;
          check_in?: string | null;
          check_out?: string | null;
          notes?: string | null;
        };
        Update: {
          address?: string | null;
          phone?: string | null;
          booking_status?: Database["public"]["Enums"]["booking_status"];
          booked_by?: string | null;
          booking_ref?: string | null;
          price?: string | null;
          site_no?: string | null;
          check_in?: string | null;
          check_out?: string | null;
          notes?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "quest_sites_quest_id_fkey";
            columns: ["quest_id"];
            isOneToOne: true;
            referencedRelation: "quests";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      accept_quest: { Args: { p_quest_id: string }; Returns: undefined };
      add_quest_recipe_ingredients: {
        Args: { p_recipe_id: string; p_ingredients: Json };
        Returns: undefined;
      };
      add_quest_expense: {
        Args: {
          p_quest_id: string;
          p_title: string;
          p_amount: number;
          p_paid_by: string;
          p_user_ids: string[];
        };
        Returns: string;
      };
      update_quest_expense: {
        Args: {
          p_expense_id: string;
          p_title: string;
          p_amount: number;
          p_paid_by: string;
          p_user_ids: string[];
        };
        Returns: undefined;
      };
      add_quest_recipe: {
        Args: {
          p_quest_id: string;
          p_title: string;
          p_url: string;
          p_image_url: string | null;
          p_servings: string | null;
          p_ingredients: Json;
        };
        Returns: string;
      };
      back_to_period_step: { Args: { p_quest_id: string }; Returns: undefined };
      can_view_quest: { Args: { p_quest_id: string }; Returns: boolean };
      can_delete_quest: { Args: { p_quest_id: string }; Returns: boolean };
      clear_quest: { Args: { p_quest_id: string }; Returns: undefined };
      decide_campsite_direct: {
        Args: { p_quest_id: string; p_name: string; p_url: string | null };
        Returns: string;
      };
      create_guild: {
        Args: { p_name: string; p_description?: string | null };
        Returns: string;
      };
      create_quest: {
        Args: {
          p_guild_id: string;
          p_title: string;
          p_description: string | null;
          p_schedule_mode: Database["public"]["Enums"]["schedule_mode"];
          p_capacity?: number | null;
          p_start_date?: string | null;
          p_end_date?: string | null;
          p_periods?: Json;
          p_campsites?: Json;
          p_day_trip?: boolean;
        };
        Returns: string;
      };
      decide_campsite: {
        Args: { p_quest_id: string; p_candidate_id: string | null };
        Returns: undefined;
      };
      decide_schedule_dates: {
        Args: { p_quest_id: string; p_start_date: string; p_end_date: string };
        Returns: undefined;
      };
      submit_quest_answers: {
        Args: { p_quest_id: string; p_dates: Json | null; p_campsite_id: string | null };
        Returns: undefined;
      };
      decide_schedule: {
        Args: { p_quest_id: string; p_candidate_id: string };
        Returns: undefined;
      };
      delete_my_account: { Args: never; Returns: undefined };
      is_guild_member: { Args: { p_guild_id: string }; Returns: boolean };
      is_guild_owner: { Args: { p_guild_id: string }; Returns: boolean };
      is_quest_leader: { Args: { p_quest_id: string }; Returns: boolean };
      is_quest_member: { Args: { p_quest_id: string }; Returns: boolean };
      is_guest: { Args: never; Returns: boolean };
      join_guild_by_code: { Args: { p_code: string }; Returns: string };
      join_quest_by_invite: { Args: { p_quest_id: string; p_code: string }; Returns: string };
      leave_guild: { Args: { p_guild_id: string; p_user_id?: string }; Returns: undefined };
      leave_quest: { Args: { p_quest_id: string }; Returns: undefined };
      normalize_invite_code: { Args: { p_code: string }; Returns: string };
      preview_quest_invite: {
        Args: { p_quest_id: string; p_code: string };
        Returns: {
          quest_id: string;
          title: string;
          description: string | null;
          guild_name: string;
          leader_name: string | null;
          schedule_mode: Database["public"]["Enums"]["schedule_mode"];
          status: Database["public"]["Enums"]["quest_status"];
          recruiting: boolean;
          capacity: number | null;
          member_count: number;
          start_date: string | null;
          end_date: string | null;
          is_quest_member: boolean;
        }[];
      };
      preview_quest_invite_campsites: {
        Args: { p_quest_id: string; p_code: string };
        Returns: { id: string; name: string; url: string | null }[];
      };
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
      reopen_schedule: { Args: { p_quest_id: string }; Returns: undefined };
      select_schedule_period: {
        Args: { p_quest_id: string; p_candidate_id: string };
        Returns: undefined;
      };
      set_quest_recruiting: {
        Args: { p_quest_id: string; p_recruiting: boolean };
        Returns: undefined;
      };
      shares_guild_with: { Args: { p_user_id: string }; Returns: boolean };
    };
    Enums: {
      booking_status: "not_booked" | "booked" | "not_needed";
      date_answer: "yes" | "maybe" | "no";
      item_kind: "gear" | "shopping";
      guild_role: "owner" | "member";
      quest_role: "leader" | "member";
      quest_status: "planning" | "scheduled" | "preparing" | "cleared";
      schedule_mode: "fixed" | "poll";
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];
