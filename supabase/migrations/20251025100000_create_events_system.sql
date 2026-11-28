/*
  # Create Events Management System

  1. New Tables
    - `events`
      - `id` (uuid, primary key)
      - `title` (text, required) - Event title/name
      - `description` (text, required) - Event description
      - `event_date` (date, required) - Date of the event
      - `event_time` (time) - Time of the event
      - `location` (text) - Event location (physical or virtual)
      - `banner_url` (text) - Event banner/image URL
      - `category` (text) - Event category (workshop, webinar, meetup, etc.)
      - `status` (text) - Event status (draft, published, cancelled, completed)
      - `max_attendees` (integer) - Maximum number of attendees (optional)
      - `created_by` (uuid) - Admin who created the event
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

    - `event_attendances`
      - `id` (uuid, primary key)
      - `event_id` (uuid, foreign key) - Reference to events table
      - `user_id` (uuid, foreign key) - Reference to auth.users
      - `attendance_status` (text) - Status: 'going', 'maybe', 'not_going'
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)
      - Unique constraint on (event_id, user_id)

  2. Security
    - Enable RLS on both tables
    - Events: Public can read published events, admins can manage all
    - Event Attendances: Users can manage their own attendance, all can view counts

  3. Indexes
    - Index on event_date for faster date-based queries
    - Index on user_id in event_attendances for user lookup
    - Index on event_id in event_attendances for event attendance queries
*/

-- Create events table
CREATE TABLE IF NOT EXISTS events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL,
  event_date date NOT NULL,
  event_time time,
  location text,
  banner_url text,
  category text DEFAULT 'general',
  status text DEFAULT 'published' CHECK (status IN ('draft', 'published', 'cancelled', 'completed')),
  max_attendees integer,
  created_by uuid,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create event_attendances table
CREATE TABLE IF NOT EXISTS event_attendances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attendance_status text NOT NULL DEFAULT 'going' CHECK (attendance_status IN ('going', 'maybe', 'not_going')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(event_id, user_id)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_events_date ON events(event_date);
CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);
CREATE INDEX IF NOT EXISTS idx_events_category ON events(category);
CREATE INDEX IF NOT EXISTS idx_event_attendances_event_id ON event_attendances(event_id);
CREATE INDEX IF NOT EXISTS idx_event_attendances_user_id ON event_attendances(user_id);

-- Enable Row Level Security
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_attendances ENABLE ROW LEVEL SECURITY;

-- RLS Policies for events table

-- Anyone can view published events
CREATE POLICY "Anyone can view published events"
  ON events FOR SELECT
  USING (status = 'published' OR status = 'completed');

-- Admins can view all events (including drafts)
CREATE POLICY "Admins can view all events"
  ON events FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- Admins can insert events
CREATE POLICY "Admins can create events"
  ON events FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- Admins can update events
CREATE POLICY "Admins can update events"
  ON events FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- Admins can delete events
CREATE POLICY "Admins can delete events"
  ON events FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- RLS Policies for event_attendances table

-- Anyone can view attendance records for published events
CREATE POLICY "Anyone can view attendance for published events"
  ON event_attendances FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM events
      WHERE events.id = event_attendances.event_id
      AND (events.status = 'published' OR events.status = 'completed')
    )
  );

-- Authenticated users can mark their attendance
CREATE POLICY "Users can mark their own attendance"
  ON event_attendances FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own attendance
CREATE POLICY "Users can update their own attendance"
  ON event_attendances FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can delete their own attendance
CREATE POLICY "Users can delete their own attendance"
  ON event_attendances FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_events_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for events
DROP TRIGGER IF EXISTS trigger_update_events_updated_at ON events;
CREATE TRIGGER trigger_update_events_updated_at
  BEFORE UPDATE ON events
  FOR EACH ROW
  EXECUTE FUNCTION update_events_updated_at();

-- Create trigger for event_attendances
DROP TRIGGER IF EXISTS trigger_update_event_attendances_updated_at ON event_attendances;
CREATE TRIGGER trigger_update_event_attendances_updated_at
  BEFORE UPDATE ON event_attendances
  FOR EACH ROW
  EXECUTE FUNCTION update_events_updated_at();

-- Create storage bucket for event banners
INSERT INTO storage.buckets (id, name, public)
VALUES ('event-banners', 'event-banners', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for event banners
CREATE POLICY "Anyone can view event banners"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'event-banners');

CREATE POLICY "Admins can upload event banners"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'event-banners' AND
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

CREATE POLICY "Admins can update event banners"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'event-banners' AND
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

CREATE POLICY "Admins can delete event banners"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'event-banners' AND
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );
