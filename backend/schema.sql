-- Run this in Supabase SQL Editor or local PostgreSQL 18
CREATE TABLE clinics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL
);

CREATE TABLE patients (
    id TEXT PRIMARY KEY,
    clinic_id UUID NOT NULL REFERENCES clinics(id),
    name TEXT NOT NULL,
    age INT NOT NULL,
    last_visit DATE NOT NULL
);

CREATE TABLE clinical_facts (
    id TEXT PRIMARY KEY,
    clinic_id UUID NOT NULL REFERENCES clinics(id),
    patient_id TEXT NOT NULL REFERENCES patients(id),
    category TEXT NOT NULL,
    label TEXT NOT NULL,
    value TEXT NOT NULL,
    trust_grade INT CHECK (trust_grade BETWEEN 0 AND 6),
    status TEXT CHECK (status IN ('Permanent', 'Active', 'Historic')),
    confidence REAL NOT NULL,
    abstained BOOLEAN DEFAULT FALSE,
    bbox_json JSONB,
    valid_from TIMESTAMPTZ DEFAULT NOW(),
    valid_to TIMESTAMPTZ,
    updated_at DATE DEFAULT CURRENT_DATE
);

-- Cryptographic Multi-Tenant Isolation (Row-Level Security)
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical_facts ENABLE ROW LEVEL SECURITY;

CREATE POLICY clinic_isolation_patients ON patients
    USING (clinic_id = current_setting('app.current_clinic_id', true)::uuid);

CREATE POLICY clinic_isolation_facts ON clinical_facts
    USING (clinic_id = current_setting('app.current_clinic_id', true)::uuid);

-- Allow pharmacy role in users table
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('doctor', 'patient', 'pharmacy'));

CREATE TABLE IF NOT EXISTS pharmacy_patient_links (
    id TEXT PRIMARY KEY,
    pharmacy_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(pharmacy_id, patient_id)
);

CREATE TABLE IF NOT EXISTS medication_reminders (
    id TEXT PRIMARY KEY,
    pharmacy_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    medicine_name TEXT NOT NULL,
    meal_timing TEXT NOT NULL CHECK (meal_timing IN ('Before Food', 'After Food')),
    schedule TEXT NOT NULL,
    photo_url TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE medication_reminders ADD COLUMN IF NOT EXISTS in_stock BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS prescriptions (
    id TEXT PRIMARY KEY,
    doctor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    medicine_name TEXT NOT NULL,
    meal_timing TEXT NOT NULL CHECK (meal_timing IN ('Before Food', 'After Food')),
    schedule TEXT NOT NULL,
    duration_days INTEGER NOT NULL DEFAULT 7,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dispensed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);