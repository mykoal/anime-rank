
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "anime": {
                  Row: {
                    "duration_seconds": number | null,"episodes": number | null,"external_score": number | null,"id": number,"poster_url": string,"related_source_urls": (string)[],"retired_at": string | null,"season": string | null,"source_urls": (string)[],"status": string,"studios": (string)[],"synonyms": (string)[],"tags": (string)[],"thumbnail_url": string,"title": string,"type": string,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "duration_seconds"?: number | null,"episodes"?: number | null,"external_score"?: number | null,"id"?: never,"poster_url": string,"related_source_urls": (string)[],"retired_at"?: string | null,"season"?: string | null,"source_urls": (string)[],"status": string,"studios": (string)[],"synonyms": (string)[],"tags": (string)[],"thumbnail_url": string,"title": string,"type": string,"year"?: number | null
                  }
                  Update: {
                    "duration_seconds"?: number | null,"episodes"?: number | null,"external_score"?: number | null,"id"?: never,"poster_url"?: string,"related_source_urls"?: (string)[],"retired_at"?: string | null,"season"?: string | null,"source_urls"?: (string)[],"status"?: string,"studios"?: (string)[],"synonyms"?: (string)[],"tags"?: (string)[],"thumbnail_url"?: string,"title"?: string,"type"?: string,"year"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"anime_import": {
                  Row: {
                    "duration_seconds": number | null,"episodes": number | null,"external_score": number | null,"id": number,"poster_url": string,"related_source_urls": (string)[],"season": string | null,"source_urls": (string)[],"status": string,"studios": (string)[],"synonyms": (string)[],"tags": (string)[],"thumbnail_url": string,"title": string,"type": string,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "duration_seconds"?: number | null,"episodes"?: number | null,"external_score"?: number | null,"id"?: never,"poster_url": string,"related_source_urls": (string)[],"season"?: string | null,"source_urls": (string)[],"status": string,"studios": (string)[],"synonyms": (string)[],"tags": (string)[],"thumbnail_url": string,"title": string,"type": string,"year"?: number | null
                  }
                  Update: {
                    "duration_seconds"?: number | null,"episodes"?: number | null,"external_score"?: number | null,"id"?: never,"poster_url"?: string,"related_source_urls"?: (string)[],"season"?: string | null,"source_urls"?: (string)[],"status"?: string,"studios"?: (string)[],"synonyms"?: (string)[],"tags"?: (string)[],"thumbnail_url"?: string,"title"?: string,"type"?: string,"year"?: number | null
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "clear_anime_import":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"import_anime":
{ Args: Record<PropertyKey, never>; Returns: {
              "added": number,"restored": number,"retired": number,"unchanged": number,"updated": number
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
