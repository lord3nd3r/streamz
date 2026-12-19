export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          username: string | null
          full_name: string | null
          avatar_url: string | null
          role: 'dj' | 'listener' | null
          updated_at: string | null
          is_admin: boolean
          is_banned: boolean
          last_seen: string | null
        }
        Insert: {
          id: string
          username?: string | null
          full_name?: string | null
          avatar_url?: string | null
          role?: 'dj' | 'listener' | null
          updated_at?: string | null
          is_admin?: boolean
          is_banned?: boolean
          last_seen?: string | null
        }
        Update: {
          id?: string
          username?: string | null
          full_name?: string | null
          avatar_url?: string | null
          role?: 'dj' | 'listener' | null
          updated_at?: string | null
          is_admin?: boolean
          is_banned?: boolean
          last_seen?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'profiles_id_fkey'
            columns: ['id']
            referencedRelation: 'users'
            referencedColumns: ['id']
          }
        ]
      }
      live_streams: {
        Row: {
          id: string
          dj_id: string
          name: string
          mount: string
          is_live: boolean
          listeners_count: number
          created_at: string
          genre: string
          record_stream: boolean
          cover_url: string | null
          broadcast_enabled: boolean
          recording_status: 'idle' | 'recording' | 'stopping'
        }
        Insert: {
          id?: string
          dj_id: string
          name: string
          mount: string
          is_live?: boolean
          listeners_count?: number
          created_at?: string
          genre?: string
          record_stream?: boolean
          cover_url?: string | null
          broadcast_enabled?: boolean
          recording_status?: 'idle' | 'recording' | 'stopping'
        }
        Update: {
          id?: string
          dj_id?: string
          name?: string
          mount?: string
          is_live?: boolean
          listeners_count?: number
          created_at?: string
          genre?: string
          record_stream?: boolean
          cover_url?: string | null
          broadcast_enabled?: boolean
          recording_status?: 'idle' | 'recording' | 'stopping'
        }
        Relationships: [
          {
            foreignKeyName: 'live_streams_dj_id_fkey'
            columns: ['dj_id']
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          }
        ]
      }
      chat_messages: {
        Row: {
          id: string
          stream_id: string
          user_id: string | null
          username: string
          message: string
          created_at: string
        }
        Insert: {
          id?: string
          stream_id: string
          user_id?: string | null
          username: string
          message: string
          created_at?: string
        }
        Update: {
          id?: string
          stream_id?: string
          user_id?: string | null
          username?: string
          message?: string
          created_at?: string
        }
        Relationships: []
      }
      chat_bans: {
        Row: {
          id: string
          stream_id: string
          banned_user_id: string | null
          banned_username: string | null
          created_at: string
        }
        Insert: {
          id?: string
          stream_id: string
          banned_user_id?: string | null
          banned_username?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          stream_id?: string
          banned_user_id?: string | null
          banned_username?: string | null
          created_at?: string
        }
        Relationships: []
      }
      chat_mods: {
        Row: {
          id: string
          stream_id: string
          mod_user_id: string | null
          mod_username: string | null
          created_at: string
        }
        Insert: {
          id?: string
          stream_id: string
          mod_user_id?: string | null
          mod_username?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          stream_id?: string
          mod_user_id?: string | null
          mod_username?: string | null
          created_at?: string
        }
        Relationships: []
      }
      published_mixes: {
        Row: {
          id: string
          dj_id: string
          title: string
          filename: string
          created_at: string
          recording_id: string | null
        }
        Insert: {
          id?: string
          dj_id: string
          title: string
          filename: string
          created_at?: string
          recording_id?: string | null
        }
        Update: {
          id?: string
          dj_id?: string
          title?: string
          filename?: string
          created_at?: string
          recording_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'published_mixes_dj_id_fkey'
            columns: ['dj_id']
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          }
        ]
      }
      recordings: {
        Row: {
          id: string
          dj_id: string
          stream_id: string | null
          mount: string
          filename: string
          created_at: string
          status: 'recording' | 'complete' | 'failed'
          byte_size: number | null
          finalized_at: string | null
        }
        Insert: {
          id?: string
          dj_id: string
          stream_id?: string | null
          mount: string
          filename: string
          created_at?: string
          status?: 'recording' | 'complete' | 'failed'
          byte_size?: number | null
          finalized_at?: string | null
        }
        Update: {
          id?: string
          dj_id?: string
          stream_id?: string | null
          mount?: string
          filename?: string
          created_at?: string
          status?: 'recording' | 'complete' | 'failed'
          byte_size?: number | null
          finalized_at?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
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

export type Profile = Database['public']['Tables']['profiles']['Row']
export type LiveStream = Database['public']['Tables']['live_streams']['Row']
export type ChatMessage = Database['public']['Tables']['chat_messages']['Row']
export type PublishedMix = Database['public']['Tables']['published_mixes']['Row']
