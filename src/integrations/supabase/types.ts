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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      app_user_connections: {
        Row: {
          connection_key_ciphertext: string
          connector_id: string
          created_at: string
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          connection_key_ciphertext: string
          connector_id: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          connection_key_ciphertext?: string
          connector_id?: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      appraisals: {
        Row: {
          created_at: string
          created_by: string | null
          current_fixed: number
          current_variable: number
          effective_date: string
          fixed_increment_type: Database["public"]["Enums"]["appraisal_increment_type"]
          fixed_increment_value: number
          id: string
          new_designation: string | null
          new_fixed: number
          new_variable: number
          notes: string | null
          previous_designation: string | null
          updated_at: string
          user_id: string
          variable_increment_type: Database["public"]["Enums"]["appraisal_increment_type"]
          variable_increment_value: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          current_fixed?: number
          current_variable?: number
          effective_date: string
          fixed_increment_type?: Database["public"]["Enums"]["appraisal_increment_type"]
          fixed_increment_value?: number
          id?: string
          new_designation?: string | null
          new_fixed?: number
          new_variable?: number
          notes?: string | null
          previous_designation?: string | null
          updated_at?: string
          user_id: string
          variable_increment_type?: Database["public"]["Enums"]["appraisal_increment_type"]
          variable_increment_value?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          current_fixed?: number
          current_variable?: number
          effective_date?: string
          fixed_increment_type?: Database["public"]["Enums"]["appraisal_increment_type"]
          fixed_increment_value?: number
          id?: string
          new_designation?: string | null
          new_fixed?: number
          new_variable?: number
          notes?: string | null
          previous_designation?: string | null
          updated_at?: string
          user_id?: string
          variable_increment_type?: Database["public"]["Enums"]["appraisal_increment_type"]
          variable_increment_value?: number
        }
        Relationships: [
          {
            foreignKeyName: "appraisals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appraisals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          clock_in: string
          clock_out: string | null
          created_at: string
          distance_meters: number | null
          id: string
          is_wfh: boolean
          notes: string | null
          platform: string | null
          status: string
          user_id: string
        }
        Insert: {
          clock_in?: string
          clock_out?: string | null
          created_at?: string
          distance_meters?: number | null
          id?: string
          is_wfh?: boolean
          notes?: string | null
          platform?: string | null
          status?: string
          user_id: string
        }
        Update: {
          clock_in?: string
          clock_out?: string | null
          created_at?: string
          distance_meters?: number | null
          id?: string
          is_wfh?: boolean
          notes?: string | null
          platform?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      attendance_correction_requests: {
        Row: {
          attendance_date: string
          attendance_id: string | null
          correction_type: string
          created_at: string
          id: string
          proposed_time: string
          reason: string
          user_id: string
        }
        Insert: {
          attendance_date: string
          attendance_id?: string | null
          correction_type: string
          created_at?: string
          id?: string
          proposed_time: string
          reason: string
          user_id: string
        }
        Update: {
          attendance_date?: string
          attendance_id?: string | null
          correction_type?: string
          created_at?: string
          id?: string
          proposed_time?: string
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_correction_requests_attendance_id_fkey"
            columns: ["attendance_id"]
            isOneToOne: false
            referencedRelation: "attendance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_correction_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      authorized_emails: {
        Row: {
          added_by: string | null
          created_at: string
          email: string
          id: string
        }
        Insert: {
          added_by?: string | null
          created_at?: string
          email: string
          id?: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      company_info: {
        Row: {
          address: string
          email: string
          id: string
          logo_url: string | null
          name: string
          phone: string
          updated_at: string
          website: string
        }
        Insert: {
          address?: string
          email?: string
          id?: string
          logo_url?: string | null
          name?: string
          phone?: string
          updated_at?: string
          website?: string
        }
        Update: {
          address?: string
          email?: string
          id?: string
          logo_url?: string | null
          name?: string
          phone?: string
          updated_at?: string
          website?: string
        }
        Relationships: []
      }
      daily_energy: {
        Row: {
          created_at: string
          energy_date: string
          id: string
          mood: Database["public"]["Enums"]["energy_mood"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          energy_date?: string
          id?: string
          mood: Database["public"]["Enums"]["energy_mood"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          energy_date?: string
          id?: string
          mood?: Database["public"]["Enums"]["energy_mood"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      departments: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      docket_items: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          description: string | null
          drive_url: string
          id: string
          is_active: boolean
          item_type: string
          sort_order: number
          thumbnail_url: string | null
          title: string
          updated_at: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          drive_url: string
          id?: string
          is_active?: boolean
          item_type: string
          sort_order?: number
          thumbnail_url?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          drive_url?: string
          id?: string
          is_active?: boolean
          item_type?: string
          sort_order?: number
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      event_invitees: {
        Row: {
          created_at: string
          event_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_invitees_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          end_at: string | null
          id: string
          location_type: string
          meeting_link: string | null
          reminder_minutes: number
          reminder_sent_at: string | null
          start_at: string
          title: string
          updated_at: string
          venue: string | null
          visibility: string
        }
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          end_at?: string | null
          id?: string
          location_type?: string
          meeting_link?: string | null
          reminder_minutes?: number
          reminder_sent_at?: string | null
          start_at: string
          title: string
          updated_at?: string
          venue?: string | null
          visibility?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          end_at?: string | null
          id?: string
          location_type?: string
          meeting_link?: string | null
          reminder_minutes?: number
          reminder_sent_at?: string | null
          start_at?: string
          title?: string
          updated_at?: string
          venue?: string | null
          visibility?: string
        }
        Relationships: []
      }
      feather_redemptions: {
        Row: {
          cost_at_redemption: number
          created_at: string
          id: string
          reward_id: string
          status: string
          swap_note: string | null
          swapped_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          cost_at_redemption: number
          created_at?: string
          id?: string
          reward_id: string
          status?: string
          swap_note?: string | null
          swapped_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cost_at_redemption?: number
          created_at?: string
          id?: string
          reward_id?: string
          status?: string
          swap_note?: string | null
          swapped_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feather_redemptions_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "feather_rewards"
            referencedColumns: ["id"]
          },
        ]
      }
      feather_rewards: {
        Row: {
          accent: string | null
          cost: number
          created_at: string
          created_by: string | null
          description: string | null
          emoji: string | null
          id: string
          is_active: boolean
          quantity_redeemed: number
          quantity_total: number
          title: string
          updated_at: string
        }
        Insert: {
          accent?: string | null
          cost: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          emoji?: string | null
          id?: string
          is_active?: boolean
          quantity_redeemed?: number
          quantity_total?: number
          title: string
          updated_at?: string
        }
        Update: {
          accent?: string | null
          cost?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          emoji?: string | null
          id?: string
          is_active?: boolean
          quantity_redeemed?: number
          quantity_total?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      feature_requests: {
        Row: {
          app_name: string
          created_at: string
          description: string | null
          feature: string
          id: string
          priority: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          app_name: string
          created_at?: string
          description?: string | null
          feature: string
          id?: string
          priority?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          app_name?: string
          created_at?: string
          description?: string | null
          feature?: string
          id?: string
          priority?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      feedback_assignments: {
        Row: {
          assignee_id: string
          completed_at: string | null
          created_at: string
          id: string
          is_completed: boolean
          review_id: string
          subject_id: string | null
        }
        Insert: {
          assignee_id: string
          completed_at?: string | null
          created_at?: string
          id?: string
          is_completed?: boolean
          review_id: string
          subject_id?: string | null
        }
        Update: {
          assignee_id?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          is_completed?: boolean
          review_id?: string
          subject_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feedback_assignments_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "feedback_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_group_members: {
        Row: {
          created_at: string
          group_id: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "feedback_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_groups: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      feedback_reviews: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          end_date: string
          form_url: string
          frequency: string
          group_id: string
          id: string
          review_type: string
          start_date: string
          title: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date: string
          form_url: string
          frequency: string
          group_id: string
          id?: string
          review_type?: string
          start_date: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string
          form_url?: string
          frequency?: string
          group_id?: string
          id?: string
          review_type?: string
          start_date?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_reviews_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "feedback_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      focus_hidden_users: {
        Row: {
          created_at: string
          hidden_by: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          hidden_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          hidden_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      focus_tasks: {
        Row: {
          actual_hours: number | null
          completed: boolean
          completed_at: string | null
          created_at: string
          due_date: string | null
          estimated_hours: number | null
          goal_id: string | null
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          actual_hours?: number | null
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          due_date?: string | null
          estimated_hours?: number | null
          goal_id?: string | null
          id?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_hours?: number | null
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          due_date?: string | null
          estimated_hours?: number | null
          goal_id?: string | null
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "focus_tasks_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
        ]
      }
      generated_documents: {
        Row: {
          created_at: string
          created_by: string | null
          data: Json
          doc_type: string
          employee_id: string | null
          employee_name: string
          id: string
          issue_date: string | null
          ref_no: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          data?: Json
          doc_type: string
          employee_id?: string | null
          employee_name: string
          id?: string
          issue_date?: string | null
          ref_no?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: Json
          doc_type?: string
          employee_id?: string | null
          employee_name?: string
          id?: string
          issue_date?: string | null
          ref_no?: string | null
        }
        Relationships: []
      }
      goals: {
        Row: {
          assignee_id: string
          completed_at: string | null
          consumed_hours: number | null
          created_at: string
          created_by: string
          description: string | null
          due_date: string
          estimated_hours: number | null
          id: string
          priority: string
          project_id: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          assignee_id: string
          completed_at?: string | null
          consumed_hours?: number | null
          created_at?: string
          created_by: string
          description?: string | null
          due_date: string
          estimated_hours?: number | null
          id?: string
          priority?: string
          project_id?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string
          completed_at?: string | null
          consumed_hours?: number | null
          created_at?: string
          created_by?: string
          description?: string | null
          due_date?: string
          estimated_hours?: number | null
          id?: string
          priority?: string
          project_id?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      holidays: {
        Row: {
          created_at: string
          created_by: string | null
          date: string
          id: string
          name: string
          type: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          date: string
          id?: string
          name: string
          type?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          date?: string
          id?: string
          name?: string
          type?: string
        }
        Relationships: []
      }
      kpi_cycles: {
        Row: {
          created_at: string
          created_by: string | null
          end_date: string
          group_id: string
          id: string
          name: string
          period_type: string
          published_at: string | null
          start_date: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          end_date: string
          group_id: string
          id?: string
          name: string
          period_type: string
          published_at?: string | null
          start_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_date?: string
          group_id?: string
          id?: string
          name?: string
          period_type?: string
          published_at?: string | null
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      kpi_grade_bands: {
        Row: {
          created_at: string
          grade: string
          id: string
          label: string
          min_score: number
          points: number
          sort_order: number
          text_color: string
          tone_from: string
          tone_to: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          grade: string
          id?: string
          label: string
          min_score?: number
          points?: number
          sort_order?: number
          text_color?: string
          tone_from?: string
          tone_to?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          grade?: string
          id?: string
          label?: string
          min_score?: number
          points?: number
          sort_order?: number
          text_color?: string
          tone_from?: string
          tone_to?: string
          updated_at?: string
        }
        Relationships: []
      }
      kpi_overall_feedback: {
        Row: {
          created_at: string
          cycle_id: string
          feedback: string
          id: string
          rated_by: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          cycle_id: string
          feedback?: string
          id?: string
          rated_by?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          cycle_id?: string
          feedback?: string
          id?: string
          rated_by?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kpi_overall_feedback_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kpi_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      kpi_published_reports: {
        Row: {
          cycle_id: string
          published_at: string
          published_by: string | null
          user_id: string
        }
        Insert: {
          cycle_id: string
          published_at?: string
          published_by?: string | null
          user_id: string
        }
        Update: {
          cycle_id?: string
          published_at?: string
          published_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kpi_published_reports_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kpi_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      kpi_ratings: {
        Row: {
          created_at: string
          cycle_id: string
          feedback: string | null
          id: string
          kpi_id: string
          rated_by: string | null
          score: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          cycle_id: string
          feedback?: string | null
          id?: string
          kpi_id: string
          rated_by?: string | null
          score: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          cycle_id?: string
          feedback?: string | null
          id?: string
          kpi_id?: string
          rated_by?: string | null
          score?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kpi_ratings_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kpi_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kpi_ratings_kpi_id_fkey"
            columns: ["kpi_id"]
            isOneToOne: false
            referencedRelation: "kpis"
            referencedColumns: ["id"]
          },
        ]
      }
      kpis: {
        Row: {
          created_at: string
          description: string | null
          id: string
          kra_id: string
          sort_order: number
          title: string
          weight: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          kra_id: string
          sort_order?: number
          title: string
          weight?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          kra_id?: string
          sort_order?: number
          title?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "kpis_kra_id_fkey"
            columns: ["kra_id"]
            isOneToOne: false
            referencedRelation: "kras"
            referencedColumns: ["id"]
          },
        ]
      }
      kras: {
        Row: {
          created_at: string
          cycle_id: string
          description: string | null
          id: string
          sort_order: number
          title: string
          weight: number
        }
        Insert: {
          created_at?: string
          cycle_id: string
          description?: string | null
          id?: string
          sort_order?: number
          title: string
          weight?: number
        }
        Update: {
          created_at?: string
          cycle_id?: string
          description?: string | null
          id?: string
          sort_order?: number
          title?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "kras_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kpi_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_balance_adjustments: {
        Row: {
          created_at: string
          created_by: string | null
          days: number
          id: string
          leave_type_id: string
          reason: string | null
          updated_at: string
          user_id: string
          year: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          days?: number
          id?: string
          leave_type_id: string
          reason?: string | null
          updated_at?: string
          user_id: string
          year: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          days?: number
          id?: string
          leave_type_id?: string
          reason?: string | null
          updated_at?: string
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "leave_balance_adjustments_leave_type_id_fkey"
            columns: ["leave_type_id"]
            isOneToOne: false
            referencedRelation: "leave_types"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_requests: {
        Row: {
          created_at: string
          end_date: string
          half_day_period: string | null
          id: string
          is_half_day: boolean
          leave_type: string
          reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          start_date: string
          status: Database["public"]["Enums"]["leave_status"]
          user_id: string
        }
        Insert: {
          created_at?: string
          end_date: string
          half_day_period?: string | null
          id?: string
          is_half_day?: boolean
          leave_type?: string
          reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["leave_status"]
          user_id: string
        }
        Update: {
          created_at?: string
          end_date?: string
          half_day_period?: string | null
          id?: string
          is_half_day?: boolean
          leave_type?: string
          reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["leave_status"]
          user_id?: string
        }
        Relationships: []
      }
      leave_types: {
        Row: {
          accrual_frequency: string
          available_in_probation: boolean
          carry_forward: boolean
          color: string
          created_at: string
          description: string | null
          distribution: string
          id: string
          is_active: boolean
          is_paid: boolean
          max_days: number
          name: string
          tenure_tiers: Json
        }
        Insert: {
          accrual_frequency?: string
          available_in_probation?: boolean
          carry_forward?: boolean
          color?: string
          created_at?: string
          description?: string | null
          distribution?: string
          id?: string
          is_active?: boolean
          is_paid?: boolean
          max_days?: number
          name: string
          tenure_tiers?: Json
        }
        Update: {
          accrual_frequency?: string
          available_in_probation?: boolean
          carry_forward?: boolean
          color?: string
          created_at?: string
          description?: string | null
          distribution?: string
          id?: string
          is_active?: boolean
          is_paid?: boolean
          max_days?: number
          name?: string
          tenure_tiers?: Json
        }
        Relationships: []
      }
      monthly_component_inputs: {
        Row: {
          amount: number
          component_id: string
          created_at: string
          id: string
          month: number
          note: string | null
          updated_at: string
          user_id: string
          year: number
        }
        Insert: {
          amount?: number
          component_id: string
          created_at?: string
          id?: string
          month: number
          note?: string | null
          updated_at?: string
          user_id: string
          year: number
        }
        Update: {
          amount?: number
          component_id?: string
          created_at?: string
          id?: string
          month?: number
          note?: string | null
          updated_at?: string
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "monthly_component_inputs_component_id_fkey"
            columns: ["component_id"]
            isOneToOne: false
            referencedRelation: "salary_components"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_component_inputs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          link: string | null
          message: string
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message: string
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message?: string
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      onboarding_assignment_tasks: {
        Row: {
          assignment_id: string
          completed_at: string | null
          description: string | null
          id: string
          is_completed: boolean
          sort_order: number
          title: string
        }
        Insert: {
          assignment_id: string
          completed_at?: string | null
          description?: string | null
          id?: string
          is_completed?: boolean
          sort_order?: number
          title: string
        }
        Update: {
          assignment_id?: string
          completed_at?: string | null
          description?: string | null
          id?: string
          is_completed?: boolean
          sort_order?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_assignment_tasks_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "onboarding_assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          completed_at: string | null
          created_at: string
          id: string
          template_id: string | null
          template_name: string
          user_id: string
        }
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          template_id?: string | null
          template_name: string
          user_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          template_id?: string | null
          template_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_assignments_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "onboarding_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_template_tasks: {
        Row: {
          created_at: string
          description: string | null
          id: string
          sort_order: number
          template_id: string
          title: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          sort_order?: number
          template_id: string
          title: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          sort_order?: number
          template_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_template_tasks_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "onboarding_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_templates: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      payslips: {
        Row: {
          absent_days: number | null
          created_at: string
          deductions_breakdown: Json
          earnings_breakdown: Json
          employment_note: string | null
          generated_by: string | null
          gross_salary: number
          id: string
          leave_days: number | null
          month: number
          net_pay: number
          present_days: number | null
          status: string
          total_deductions: number
          total_earnings: number
          total_working_days: number | null
          unpaid_leave_days: number
          user_id: string
          working_days: number | null
          year: number
        }
        Insert: {
          absent_days?: number | null
          created_at?: string
          deductions_breakdown?: Json
          earnings_breakdown?: Json
          employment_note?: string | null
          generated_by?: string | null
          gross_salary?: number
          id?: string
          leave_days?: number | null
          month: number
          net_pay?: number
          present_days?: number | null
          status?: string
          total_deductions?: number
          total_earnings?: number
          total_working_days?: number | null
          unpaid_leave_days?: number
          user_id: string
          working_days?: number | null
          year: number
        }
        Update: {
          absent_days?: number | null
          created_at?: string
          deductions_breakdown?: Json
          earnings_breakdown?: Json
          employment_note?: string | null
          generated_by?: string | null
          gross_salary?: number
          id?: string
          leave_days?: number | null
          month?: number
          net_pay?: number
          present_days?: number | null
          status?: string
          total_deductions?: number
          total_earnings?: number
          total_working_days?: number | null
          unpaid_leave_days?: number
          user_id?: string
          working_days?: number | null
          year?: number
        }
        Relationships: []
      }
      playground_announcements: {
        Row: {
          color: string
          created_at: string
          created_by: string
          emoji: string | null
          id: string
          message: string
          title: string
          updated_at: string
        }
        Insert: {
          color?: string
          created_at?: string
          created_by: string
          emoji?: string | null
          id?: string
          message: string
          title: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          created_by?: string
          emoji?: string | null
          id?: string
          message?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      playground_poll_options: {
        Row: {
          created_at: string
          id: string
          label: string
          poll_id: string
          position: number
        }
        Insert: {
          created_at?: string
          id?: string
          label: string
          poll_id: string
          position?: number
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          poll_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "playground_poll_options_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "playground_polls"
            referencedColumns: ["id"]
          },
        ]
      }
      playground_poll_votes: {
        Row: {
          created_at: string
          id: string
          option_id: string
          poll_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          option_id: string
          poll_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          option_id?: string
          poll_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "playground_poll_votes_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "playground_poll_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "playground_poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "playground_polls"
            referencedColumns: ["id"]
          },
        ]
      }
      playground_polls: {
        Row: {
          closes_at: string | null
          created_at: string
          created_by: string
          id: string
          is_closed: boolean
          question: string
          show_results_before_close: boolean
          updated_at: string
        }
        Insert: {
          closes_at?: string | null
          created_at?: string
          created_by: string
          id?: string
          is_closed?: boolean
          question: string
          show_results_before_close?: boolean
          updated_at?: string
        }
        Update: {
          closes_at?: string | null
          created_at?: string
          created_by?: string
          id?: string
          is_closed?: boolean
          question?: string
          show_results_before_close?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      playground_team_goals: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          id: string
          is_complete: boolean
          progress: number
          reward: string | null
          target_date: string | null
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          is_complete?: boolean
          progress?: number
          reward?: string | null
          target_date?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          is_complete?: boolean
          progress?: number
          reward?: string | null
          target_date?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          address_line1: string | null
          address_line2: string | null
          avatar_url: string | null
          bank_account_number: string | null
          bank_ifsc: string | null
          bank_name: string | null
          bio: string | null
          can_create_goals: boolean
          city: string | null
          country: string | null
          created_at: string
          date_of_birth: string | null
          department_id: string | null
          designation: string | null
          email: string
          employee_id: string | null
          esi_ip_number: string | null
          exit_reason: string | null
          full_name: string
          id: string
          is_active: boolean
          is_on_probation: boolean
          joined_at: string | null
          last_working_day: string | null
          notice_period_days: number | null
          pan: string | null
          pf_number: string | null
          phone: string | null
          pincode: string | null
          position: string | null
          probation_end_date: string | null
          resignation_date: string | null
          state: string | null
          uan_number: string | null
          updated_at: string
        }
        Insert: {
          address_line1?: string | null
          address_line2?: string | null
          avatar_url?: string | null
          bank_account_number?: string | null
          bank_ifsc?: string | null
          bank_name?: string | null
          bio?: string | null
          can_create_goals?: boolean
          city?: string | null
          country?: string | null
          created_at?: string
          date_of_birth?: string | null
          department_id?: string | null
          designation?: string | null
          email?: string
          employee_id?: string | null
          esi_ip_number?: string | null
          exit_reason?: string | null
          full_name?: string
          id: string
          is_active?: boolean
          is_on_probation?: boolean
          joined_at?: string | null
          last_working_day?: string | null
          notice_period_days?: number | null
          pan?: string | null
          pf_number?: string | null
          phone?: string | null
          pincode?: string | null
          position?: string | null
          probation_end_date?: string | null
          resignation_date?: string | null
          state?: string | null
          uan_number?: string | null
          updated_at?: string
        }
        Update: {
          address_line1?: string | null
          address_line2?: string | null
          avatar_url?: string | null
          bank_account_number?: string | null
          bank_ifsc?: string | null
          bank_name?: string | null
          bio?: string | null
          can_create_goals?: boolean
          city?: string | null
          country?: string | null
          created_at?: string
          date_of_birth?: string | null
          department_id?: string | null
          designation?: string | null
          email?: string
          employee_id?: string | null
          esi_ip_number?: string | null
          exit_reason?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          is_on_probation?: boolean
          joined_at?: string | null
          last_working_day?: string | null
          notice_period_days?: number | null
          pan?: string | null
          pf_number?: string | null
          phone?: string | null
          pincode?: string | null
          position?: string | null
          probation_end_date?: string | null
          resignation_date?: string | null
          state?: string | null
          uan_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          color: string
          created_at: string
          created_by: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          color?: string
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      reimbursement_advances: {
        Row: {
          added_by: string | null
          amount: number
          created_at: string
          id: string
          note: string | null
        }
        Insert: {
          added_by?: string | null
          amount?: number
          created_at?: string
          id?: string
          note?: string | null
        }
        Update: {
          added_by?: string | null
          amount?: number
          created_at?: string
          id?: string
          note?: string | null
        }
        Relationships: []
      }
      reimbursement_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      reimbursements: {
        Row: {
          amount: number
          category_id: string | null
          created_at: string
          expense_date: string
          files: Json
          id: string
          notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount?: number
          category_id?: string | null
          created_at?: string
          expense_date: string
          files?: Json
          id?: string
          notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          category_id?: string | null
          created_at?: string
          expense_date?: string
          files?: Json
          id?: string
          notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reimbursements_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "reimbursement_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_components: {
        Row: {
          calc_type: string
          created_at: string
          default_value: number
          id: string
          is_active: boolean
          is_monthly_input: boolean
          name: string
          sort_order: number
          type: string
        }
        Insert: {
          calc_type?: string
          created_at?: string
          default_value?: number
          id?: string
          is_active?: boolean
          is_monthly_input?: boolean
          name: string
          sort_order?: number
          type?: string
        }
        Update: {
          calc_type?: string
          created_at?: string
          default_value?: number
          id?: string
          is_active?: boolean
          is_monthly_input?: boolean
          name?: string
          sort_order?: number
          type?: string
        }
        Relationships: []
      }
      salary_structure_components: {
        Row: {
          component_id: string
          id: string
          structure_id: string
          value: number
        }
        Insert: {
          component_id: string
          id?: string
          structure_id: string
          value?: number
        }
        Update: {
          component_id?: string
          id?: string
          structure_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "salary_structure_components_component_id_fkey"
            columns: ["component_id"]
            isOneToOne: false
            referencedRelation: "salary_components"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_structure_components_structure_id_fkey"
            columns: ["structure_id"]
            isOneToOne: false
            referencedRelation: "salary_structures"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_structures: {
        Row: {
          created_at: string
          effective_from: string
          gross_salary: number
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          effective_from?: string
          gross_salary?: number
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          effective_from?: string
          gross_salary?: number
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_documents: {
        Row: {
          category: string
          doc_type: string
          file_name: string
          file_path: string
          file_size: number
          id: string
          mime_type: string | null
          uploaded_at: string
          user_id: string
        }
        Insert: {
          category: string
          doc_type: string
          file_name: string
          file_path: string
          file_size: number
          id?: string
          mime_type?: string | null
          uploaded_at?: string
          user_id: string
        }
        Update: {
          category?: string
          doc_type?: string
          file_name?: string
          file_path?: string
          file_size?: number
          id?: string
          mime_type?: string | null
          uploaded_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_feathers: {
        Row: {
          created_at: string
          cycle_id: string | null
          grade: string | null
          id: string
          points: number
          reason: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          cycle_id?: string | null
          grade?: string | null
          id?: string
          points?: number
          reason?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          cycle_id?: string | null
          grade?: string | null
          id?: string
          points?: number
          reason?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_feathers_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kpi_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wfh_allowances: {
        Row: {
          created_at: string
          created_by: string | null
          days_allowed: number
          id: string
          updated_at: string
          used_override: number | null
          used_override_at: string | null
          user_id: string
          year: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          days_allowed?: number
          id?: string
          updated_at?: string
          used_override?: number | null
          used_override_at?: string | null
          user_id: string
          year: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          days_allowed?: number
          id?: string
          updated_at?: string
          used_override?: number | null
          used_override_at?: string | null
          user_id?: string
          year?: number
        }
        Relationships: []
      }
      wfh_requests: {
        Row: {
          created_at: string
          end_date: string
          id: string
          reason: string | null
          start_date: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          reason?: string | null
          start_date: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          reason?: string | null
          start_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      work_time_config: {
        Row: {
          early_departure_minutes: number
          first_half_end: string
          grace_period_minutes: number
          half_day_threshold_minutes: number
          id: string
          off_days: string[]
          office_lat: number
          office_lng: number
          office_radius_meters: number
          overtime_after_minutes: number
          second_half_start: string
          shift_end: string
          shift_start: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          early_departure_minutes?: number
          first_half_end?: string
          grace_period_minutes?: number
          half_day_threshold_minutes?: number
          id?: string
          off_days?: string[]
          office_lat?: number
          office_lng?: number
          office_radius_meters?: number
          overtime_after_minutes?: number
          second_half_start?: string
          shift_end?: string
          shift_start?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          early_departure_minutes?: number
          first_half_end?: string
          grace_period_minutes?: number
          half_day_threshold_minutes?: number
          id?: string
          off_days?: string[]
          office_lat?: number
          office_lng?: number
          office_radius_meters?: number
          overtime_after_minutes?: number
          second_half_start?: string
          shift_end?: string
          shift_start?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_create_goals: { Args: { _user_id: string }; Returns: boolean }
      create_notification: {
        Args: {
          _link?: string
          _message: string
          _title: string
          _type?: string
          _user_id: string
        }
        Returns: string
      }
      dispatch_event_reminders: { Args: never; Returns: undefined }
      get_feather_balance: { Args: { _user_id: string }; Returns: number }
      get_team_focus_goal_titles: {
        Args: never
        Returns: {
          id: string
          title: string
        }[]
      }
      get_today_wfh_user_ids: {
        Args: never
        Returns: {
          user_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_email_authorized: { Args: { _email: string }; Returns: boolean }
      is_event_creator: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      is_event_invitee: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      is_org_member: { Args: never; Returns: boolean }
      leave_type_label: { Args: { p_name: string }; Returns: string }
      mark_missed_clock_outs_absent: { Args: never; Returns: undefined }
      redeem_feather_reward: { Args: { _reward_id: string }; Returns: string }
      resolve_attendance_correction: {
        Args: { _approved: boolean; _id: string }
        Returns: undefined
      }
      swap_feather_redemption: {
        Args: { _note?: string; _redemption_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "manager" | "employee" | "hr"
      appraisal_increment_type: "percent" | "amount"
      energy_mood: "on_fire" | "calm" | "low" | "sick"
      leave_status: "pending" | "approved" | "rejected" | "withdrawn"
      leave_type: "annual" | "sick" | "personal" | "unpaid"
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
      app_role: ["admin", "manager", "employee", "hr"],
      appraisal_increment_type: ["percent", "amount"],
      energy_mood: ["on_fire", "calm", "low", "sick"],
      leave_status: ["pending", "approved", "rejected", "withdrawn"],
      leave_type: ["annual", "sick", "personal", "unpaid"],
    },
  },
} as const
