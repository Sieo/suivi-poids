import type { WorkbookData } from '../models/workbook-data.model';
import type {
  SportEquipmentType,
  SportMeasurementType,
  SportMuscleGroup,
} from '../models/sport-exercise.model';
import type {
  SportActivityType,
  SportSessionStatus,
  SportSetType,
} from '../models/sport-session.model';
import type { SportDashboardItemKey } from '../models/sport-preferences.model';

type Relationship = {
  foreignKeyName: string;
  columns: string[];
  isOneToOne: boolean;
  referencedRelation: string;
  referencedColumns: string[];
};

type TableDefinition<Row, Insert, Update, Relationships extends Relationship[] = []> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: Relationships;
};

type IdTimestamps = {
  id: string;
  created_at: string;
  updated_at: string;
};

type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      user_workbooks: TableDefinition<
        { user_id: string; workbook_data: WorkbookData; updated_at: string },
        { user_id: string; workbook_data: WorkbookData; updated_at?: string },
        { user_id?: string; workbook_data?: WorkbookData; updated_at?: string }
      >;
      sport_exercises: TableDefinition<
        IdTimestamps & {
          user_id: string;
          template_key: string | null;
          name: string;
          description: string | null;
          primary_muscle_group: SportMuscleGroup;
          secondary_muscle_groups: SportMuscleGroup[];
          equipment_type: SportEquipmentType;
          measurement_type: SportMeasurementType;
          image_url: string | null;
          notes: string | null;
          is_archived: boolean;
        },
        {
          id?: string;
          user_id: string;
          template_key?: string | null;
          name: string;
          description?: string | null;
          primary_muscle_group?: SportMuscleGroup;
          secondary_muscle_groups?: SportMuscleGroup[];
          equipment_type?: SportEquipmentType;
          measurement_type?: SportMeasurementType;
          image_url?: string | null;
          notes?: string | null;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        {
          user_id?: string;
          template_key?: string | null;
          name?: string;
          description?: string | null;
          primary_muscle_group?: SportMuscleGroup;
          secondary_muscle_groups?: SportMuscleGroup[];
          equipment_type?: SportEquipmentType;
          measurement_type?: SportMeasurementType;
          image_url?: string | null;
          notes?: string | null;
          is_archived?: boolean;
          updated_at?: string;
        }
      >;
      sport_programs: TableDefinition<
        IdTimestamps & {
          user_id: string;
          name: string;
          description: string | null;
          is_archived: boolean;
        },
        {
          id?: string;
          user_id: string;
          name: string;
          description?: string | null;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        {
          user_id?: string;
          name?: string;
          description?: string | null;
          is_archived?: boolean;
          updated_at?: string;
        }
      >;
      sport_user_preferences: TableDefinition<
        {
          user_id: string;
          weekly_session_goal: number;
          dashboard_order: SportDashboardItemKey[];
          hidden_dashboard_items: SportDashboardItemKey[];
          updated_at: string;
        },
        {
          user_id: string;
          weekly_session_goal?: number;
          dashboard_order?: SportDashboardItemKey[];
          hidden_dashboard_items?: SportDashboardItemKey[];
          updated_at?: string;
        },
        {
          user_id?: string;
          weekly_session_goal?: number;
          dashboard_order?: SportDashboardItemKey[];
          hidden_dashboard_items?: SportDashboardItemKey[];
          updated_at?: string;
        }
      >;
      sport_program_exercises: TableDefinition<
        IdTimestamps & {
          user_id: string;
          program_id: string;
          exercise_id: string;
          position: number;
          target_sets: number | null;
          target_reps: number | null;
          target_weight_kg: number | null;
          target_duration_seconds: number | null;
          rest_seconds: number | null;
          notes: string | null;
        },
        {
          id?: string;
          user_id: string;
          program_id: string;
          exercise_id: string;
          position: number;
          target_sets?: number | null;
          target_reps?: number | null;
          target_weight_kg?: number | null;
          target_duration_seconds?: number | null;
          rest_seconds?: number | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          user_id?: string;
          program_id?: string;
          exercise_id?: string;
          position?: number;
          target_sets?: number | null;
          target_reps?: number | null;
          target_weight_kg?: number | null;
          target_duration_seconds?: number | null;
          rest_seconds?: number | null;
          notes?: string | null;
          updated_at?: string;
        },
        [
          {
            foreignKeyName: 'sport_program_exercises_user_id_program_id_fkey';
            columns: ['user_id', 'program_id'];
            isOneToOne: false;
            referencedRelation: 'sport_programs';
            referencedColumns: ['user_id', 'id'];
          },
          {
            foreignKeyName: 'sport_program_exercises_user_id_exercise_id_fkey';
            columns: ['user_id', 'exercise_id'];
            isOneToOne: false;
            referencedRelation: 'sport_exercises';
            referencedColumns: ['user_id', 'id'];
          },
        ]
      >;
      sport_sessions: TableDefinition<
        IdTimestamps & {
          user_id: string;
          program_id: string | null;
          program_name_snapshot: string | null;
          activity_type: SportActivityType;
          status: SportSessionStatus;
          session_date: string;
          started_at: string | null;
          ended_at: string | null;
          duration_seconds: number | null;
          distance_meters: number | null;
          elevation_gain_meters: number | null;
          steps_count: number | null;
          difficulty: number | null;
          average_heart_rate_bpm: number | null;
          feeling: string | null;
          fatigue_level: number | null;
          notes: string | null;
        },
        {
          id?: string;
          user_id: string;
          program_id?: string | null;
          program_name_snapshot?: string | null;
          activity_type: SportActivityType;
          status?: SportSessionStatus;
          session_date?: string;
          started_at?: string | null;
          ended_at?: string | null;
          duration_seconds?: number | null;
          distance_meters?: number | null;
          elevation_gain_meters?: number | null;
          steps_count?: number | null;
          difficulty?: number | null;
          average_heart_rate_bpm?: number | null;
          feeling?: string | null;
          fatigue_level?: number | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          user_id?: string;
          program_id?: string | null;
          program_name_snapshot?: string | null;
          activity_type?: SportActivityType;
          status?: SportSessionStatus;
          session_date?: string;
          started_at?: string | null;
          ended_at?: string | null;
          duration_seconds?: number | null;
          distance_meters?: number | null;
          elevation_gain_meters?: number | null;
          steps_count?: number | null;
          difficulty?: number | null;
          average_heart_rate_bpm?: number | null;
          feeling?: string | null;
          fatigue_level?: number | null;
          notes?: string | null;
          updated_at?: string;
        },
        [
          {
            foreignKeyName: 'sport_sessions_user_id_program_id_fkey';
            columns: ['user_id', 'program_id'];
            isOneToOne: false;
            referencedRelation: 'sport_programs';
            referencedColumns: ['user_id', 'id'];
          },
        ]
      >;
      sport_session_exercises: TableDefinition<
        IdTimestamps & {
          user_id: string;
          session_id: string;
          exercise_id: string | null;
          exercise_name_snapshot: string;
          measurement_type_snapshot: SportMeasurementType;
          position: number;
          notes: string | null;
          discomfort_notes: string | null;
        },
        {
          id?: string;
          user_id: string;
          session_id: string;
          exercise_id?: string | null;
          exercise_name_snapshot: string;
          measurement_type_snapshot: SportMeasurementType;
          position: number;
          notes?: string | null;
          discomfort_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          user_id?: string;
          session_id?: string;
          exercise_id?: string | null;
          exercise_name_snapshot?: string;
          measurement_type_snapshot?: SportMeasurementType;
          position?: number;
          notes?: string | null;
          discomfort_notes?: string | null;
          updated_at?: string;
        },
        [
          {
            foreignKeyName: 'sport_session_exercises_user_id_session_id_fkey';
            columns: ['user_id', 'session_id'];
            isOneToOne: false;
            referencedRelation: 'sport_sessions';
            referencedColumns: ['user_id', 'id'];
          },
          {
            foreignKeyName: 'sport_session_exercises_user_id_exercise_id_fkey';
            columns: ['user_id', 'exercise_id'];
            isOneToOne: false;
            referencedRelation: 'sport_exercises';
            referencedColumns: ['user_id', 'id'];
          },
        ]
      >;
      sport_session_sets: TableDefinition<
        IdTimestamps & {
          user_id: string;
          session_exercise_id: string;
          set_number: number;
          set_type: SportSetType;
          weight_kg: number | null;
          repetitions: number | null;
          duration_seconds: number | null;
          distance_meters: number | null;
          assistance_kg: number | null;
          rir: number | null;
          rpe: number | null;
          is_completed: boolean;
          notes: string | null;
        },
        {
          id?: string;
          user_id: string;
          session_exercise_id: string;
          set_number: number;
          set_type?: SportSetType;
          weight_kg?: number | null;
          repetitions?: number | null;
          duration_seconds?: number | null;
          distance_meters?: number | null;
          assistance_kg?: number | null;
          rir?: number | null;
          rpe?: number | null;
          is_completed?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          user_id?: string;
          session_exercise_id?: string;
          set_number?: number;
          set_type?: SportSetType;
          weight_kg?: number | null;
          repetitions?: number | null;
          duration_seconds?: number | null;
          distance_meters?: number | null;
          assistance_kg?: number | null;
          rir?: number | null;
          rpe?: number | null;
          is_completed?: boolean;
          notes?: string | null;
          updated_at?: string;
        },
        [
          {
            foreignKeyName: 'sport_session_sets_user_id_session_exercise_id_fkey';
            columns: ['user_id', 'session_exercise_id'];
            isOneToOne: false;
            referencedRelation: 'sport_session_exercises';
            referencedColumns: ['user_id', 'id'];
          },
        ]
      >;
    };
    Views: Record<string, never>;
    Functions: {
      get_sport_previous_performance: {
        Args: {
          p_exercise_ids: string[];
          p_before_date: string;
        };
        Returns: Array<{
          exercise_id: string;
          session_date: string;
          set_type: SportSetType;
          weight_kg: number | null;
          repetitions: number | null;
          duration_seconds: number | null;
          distance_meters: number | null;
          assistance_kg: number | null;
          rir: number | null;
          rpe: number | null;
          notes: string | null;
        }>;
      };
      save_sport_session: {
        Args: {
          p_session_id: string;
          p_session: Json;
        };
        Returns: string;
      };
      save_sport_program: {
        Args: {
          p_program_id: string | null;
          p_name: string;
          p_description: string | null;
          p_exercises: Json;
        };
        Returns: string;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
