from main import get_db, init_db, hash_password

def seed():
    init_db()
    conn = get_db()
    pw = hash_password("password123")

    conn.executescript(
        """
        DELETE FROM patient_vitals;
        DELETE FROM medical_records;
        DELETE FROM workers;
        DELETE FROM doctors;
        DELETE FROM patients;
        """
    )

    # Patients
    conn.executemany(
        "INSERT INTO patients (patient_id, name, age, address, phone_number, password_hash) VALUES (?, ?, ?, ?, ?, ?)",
        [
            ("PAT-1001", "Aarav Sharma", 34, "12 MG Road, Bengaluru", "+91-9876543210", pw),
            ("PAT-1002", "Meera Nair", 29, "45 Indiranagar, Bengaluru", "+91-9876543211", pw),
        ],
    )

    # Doctors (2 Orthopedic doctors for Rule 5 peer masking + 1 Dermatologist for Rule 4 isolation)
    conn.executemany(
        "INSERT INTO doctors (doctor_id, name, specialist_type, age, address, phone_number, password_hash) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("DOC-ORTHO-1", "Dr. Vikram Rao", "Orthopedic", 45, "Apollo Ortho Clinic, Bengaluru", "+91-9000011111", pw),
            ("DOC-ORTHO-2", "Dr. Kavita Menon", "Orthopedic", 41, "City Bone Center, Bengaluru", "+91-9000022222", pw),
            ("DOC-DERM-1", "Dr. Rohan Verma", "Dermatologist", 38, "SkinCare Institute, Bengaluru", "+91-9000033333", pw),
        ],
    )

    # Workers
    conn.executemany(
        "INSERT INTO workers (worker_id, name, mapped_doctor_id, age, address, phone_number, password_hash, doctor_change_approved) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [
            ("WRK-2001", "Suresh Kumar", "DOC-ORTHO-1", 28, "Electronic City, Bengaluru", "+91-9111122222", pw, 0),
            ("WRK-2002", "Ananya Das", "DOC-DERM-1", 26, "Koramangala, Bengaluru", "+91-9111133333", pw, 0),
        ],
    )

    # Medical Records (9 core fields)
    conn.executemany(
        """
        INSERT INTO medical_records
        (pid, specialist_type, disease, visit_count, prescription, doctor_id, dosage, scan_image_url, active_duration)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            ("PAT-1001", "Orthopedic", "Mild ACL Sprain", 1, "Aceclofenac 100mg + Knee Brace", "DOC-ORTHO-1", "1 tablet twice daily after food", "", "14 days"),
            ("PAT-1001", "Orthopedic", "ACL Follow-up & Physiotherapy", 2, "Calcium + Vitamin D3 Supplement", "DOC-ORTHO-2", "1 tablet once daily in the morning", "", "3 months"),
            ("PAT-1001", "Orthopedic", "Patellar Tendinitis", 3, "Diclofenac Topical Gel", "DOC-ORTHO-1", "Apply thinly twice daily", "", "21 days"),
            ("PAT-1001", "Dermatologist", "Contact Dermatitis", 1, "Hydrocortisone 1% Cream", "DOC-DERM-1", "Apply once daily at night", "", "10 days"),
            ("PAT-1001", "Dermatologist", "Seasonal Eczema Flare", 2, "Cetirizine 10mg + Ceramide Moisturizer", "DOC-DERM-1", "1 tablet at bedtime", "", "14 days"),
            ("PAT-1002", "Orthopedic", "Cervical Spondylosis", 1, "Thiocolchicoside 4mg", "DOC-ORTHO-1", "1 tablet nightly after dinner", "", "7 days"),
            ("PAT-1002", "Dermatologist", "Acne Vulgaris", 1, "Adapalene 0.1% Gel", "DOC-DERM-1", "Pea-sized amount at night", "", "6 weeks"),
        ],
    )

    # Clinical Vitals
    conn.executemany(
        "INSERT INTO patient_vitals (pid, recorded_by_id, doctor_id, bp, pulse_rate, spo2, other_vitals) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("PAT-1001", "WRK-2001", "DOC-ORTHO-1", "120/80", 74, 99, "Temp 98.4F, Weight 72kg"),
            ("PAT-1001", "DOC-ORTHO-2", "DOC-ORTHO-2", "124/82", 78, 98, "Mild swelling around left knee"),
            ("PAT-1001", "DOC-DERM-1", "DOC-DERM-1", "118/78", 72, 99, "Skin patch test negative"),
            ("PAT-1002", "WRK-2002", "DOC-DERM-1", "114/74", 70, 99, "Temp 98.2F"),
        ],
    )

    conn.commit()
    conn.close()
    print("PulseVault SQLite database seeded successfully.")

if __name__ == "__main__":
    seed()