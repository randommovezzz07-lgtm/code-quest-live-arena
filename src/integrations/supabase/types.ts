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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      admin_invitations: {
        Row: {
          created_at: string
          email: string
          id: string
          invited_by: string
          used_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          invited_by: string
          used_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          invited_by?: string
          used_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      answers: {
        Row: {
          answered_at: string
          choice: number
          is_correct: boolean
          player_id: string
          points: number
          position: number
          question_id: string
          response_ms: number
        }
        ComputedFields: never
        Insert: {
          answered_at?: string
          choice: number
          is_correct: boolean
          player_id: string
          points: number
          position: number
          question_id: string
          response_ms: number
        }
        Update: {
          answered_at?: string
          choice?: number
          is_correct?: boolean
          player_id?: string
          points?: number
          position?: number
          question_id?: string
          response_ms?: number
        }
        Relationships: [
          {
            foreignKeyName: "answers_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      jokers: {
        Row: {
          deck: Database["public"]["Enums"]["quiz_deck"]
          player_id: string
          position: number
          removed_options: number[]
          used_at: string
        }
        ComputedFields: never
        Insert: {
          deck: Database["public"]["Enums"]["quiz_deck"]
          player_id: string
          position: number
          removed_options: number[]
          used_at?: string
        }
        Update: {
          deck?: Database["public"]["Enums"]["quiz_deck"]
          player_id?: string
          position?: number
          removed_options?: number[]
          used_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "jokers_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_achievements: {
        Row: {
          earned_at: string
          key: string
          player_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          earned_at?: string
          key: string
          player_id: string
          position: number
        }
        Update: {
          earned_at?: string
          key?: string
          player_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "player_achievements_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_sessions: {
        Row: {
          last_seen_at: string
          player_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          last_seen_at?: string
          player_id: string
          token_hash: string
        }
        Update: {
          last_seen_at?: string
          player_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_sessions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          answered_count: number
          best_streak: number
          correct_count: number
          id: string
          joined_at: string
          language: Database["public"]["Enums"]["quiz_language"]
          last_correct_position: number | null
          name: string
          removed_at: string | null
          room_id: string
          score: number
          streak: number
          total_response_ms: number
        }
        ComputedFields: never
        Insert: {
          answered_count?: number
          best_streak?: number
          correct_count?: number
          id?: string
          joined_at?: string
          language: Database["public"]["Enums"]["quiz_language"]
          last_correct_position?: number | null
          name: string
          removed_at?: string | null
          room_id: string
          score?: number
          streak?: number
          total_response_ms?: number
        }
        Update: {
          answered_count?: number
          best_streak?: number
          correct_count?: number
          id?: string
          joined_at?: string
          language?: Database["public"]["Enums"]["quiz_language"]
          last_correct_position?: number | null
          name?: string
          removed_at?: string | null
          room_id?: string
          score?: number
          streak?: number
          total_response_ms?: number
        }
        Relationships: [
          {
            foreignKeyName: "players_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          code: string
          correct_option: number
          deck: Database["public"]["Enums"]["quiz_deck"]
          difficulty: Database["public"]["Enums"]["quiz_difficulty"]
          explanation: string
          hint: string
          id: string
          language: Database["public"]["Enums"]["quiz_language"]
          options: string[]
          options_are_code: boolean
          prompt: string
        }
        ComputedFields: never
        Insert: {
          code: string
          correct_option: number
          deck: Database["public"]["Enums"]["quiz_deck"]
          difficulty: Database["public"]["Enums"]["quiz_difficulty"]
          explanation: string
          hint: string
          id?: string
          language: Database["public"]["Enums"]["quiz_language"]
          options: string[]
          options_are_code?: boolean
          prompt: string
        }
        Update: {
          code?: string
          correct_option?: number
          deck?: Database["public"]["Enums"]["quiz_deck"]
          difficulty?: Database["public"]["Enums"]["quiz_difficulty"]
          explanation?: string
          hint?: string
          id?: string
          language?: Database["public"]["Enums"]["quiz_language"]
          options?: string[]
          options_are_code?: boolean
          prompt?: string
        }
        Relationships: []
      }
      room_questions: {
        Row: {
          language: Database["public"]["Enums"]["quiz_language"]
          position: number
          question_id: string
          room_id: string
        }
        ComputedFields: never
        Insert: {
          language: Database["public"]["Enums"]["quiz_language"]
          position: number
          question_id: string
          room_id: string
        }
        Update: {
          language?: Database["public"]["Enums"]["quiz_language"]
          position?: number
          question_id?: string
          room_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_questions_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          allow_late_join: boolean
          code: string
          created_at: string
          finished_at: string | null
          host_id: string
          id: string
          max_players: number
          name: string
          paused_at: string | null
          paused_ms: number
          skipped_ms: number
          started_at: string | null
          status: Database["public"]["Enums"]["room_status"]
        }
        ComputedFields: never
        Insert: {
          allow_late_join?: boolean
          code: string
          created_at?: string
          finished_at?: string | null
          host_id: string
          id?: string
          max_players?: number
          name: string
          paused_at?: string | null
          paused_ms?: number
          skipped_ms?: number
          started_at?: string | null
          status?: Database["public"]["Enums"]["room_status"]
        }
        Update: {
          allow_late_join?: boolean
          code?: string
          created_at?: string
          finished_at?: string | null
          host_id?: string
          id?: string
          max_players?: number
          name?: string
          paused_at?: string | null
          paused_ms?: number
          skipped_ms?: number
          started_at?: string | null
          status?: Database["public"]["Enums"]["room_status"]
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      commit_answer: {
        Args: {
          p_achievements: string[]
          p_choice: number
          p_correct: boolean
          p_player_id: string
          p_points: number
          p_position: number
          p_question_id: string
          p_response_ms: number
          p_streak: number
        }
        Returns: boolean
      }
      control_room: {
        Args: { p_action: string; p_room_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      join_room: {
        Args: {
          p_code: string
          p_language: Database["public"]["Enums"]["quiz_language"]
          p_name: string
          p_token_hash: string
        }
        Returns: string
      }
      player_snapshot: { Args: { p_token_hash: string }; Returns: Json }
      room_standings: {
        Args: { p_current: number; p_hide_from: number; p_room_id: string }
        Returns: {
          achievement_count: number
          answered_count: number
          answered_current: boolean
          best_streak: number
          correct_count: number
          joined_at: string
          language: Database["public"]["Enums"]["quiz_language"]
          last_seen_at: string
          name: string
          player_id: string
          rank: number
          response_ms: number
          score: number
        }[]
      }
      skip_room: {
        Args: { p_expected_skipped: number; p_ms: number; p_room_id: string }
        Returns: boolean
      }
      start_game: { Args: { p_room_id: string }; Returns: undefined }
      start_room: { Args: { p_room_id: string }; Returns: undefined }
    }
    Enums: {
      app_role: "owner" | "admin"
      quiz_deck: "output" | "bug" | "detective" | "reverse"
      quiz_difficulty: "easy" | "moderate" | "hard"
      quiz_language: "sql" | "python" | "c" | "java"
      room_status: "lobby" | "live" | "paused" | "finished"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      app_role: ["owner", "admin"],
      quiz_deck: ["output", "bug", "detective", "reverse"],
      quiz_difficulty: ["easy", "moderate", "hard"],
      quiz_language: ["sql", "python", "c", "java"],
      room_status: ["lobby", "live", "paused", "finished"],
    },
  },
} as const
