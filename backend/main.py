import difflib
from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import json as _json
import re as _re
from fastapi import Request as _Request
from fastapi.responses import JSONResponse as _JSONResponse
from pydantic import BaseModel
from typing import Optional, Literal
from datetime import datetime, timedelta, timezone
from dotenv import load_dotenv
import sqlite3, uuid, os, hashlib, hmac, jwt

load_dotenv()
os.makedirs("uploads", exist_ok=True)

DB_PATH = os.path.join(os.path.dirname(__file__), "pulsevault.db")
JWT_SECRET = os.getenv("JWT_SECRET", "pulsevault-local-dev-secret-2026")
JWT_ALGO = "HS256"
security = HTTPBearer()


def _parse_utc(dt_val):
    if dt_val is None:
        return None
    if isinstance(dt_val, datetime):
        return dt_val.replace(tzinfo=timezone.utc) if dt_val.tzinfo is None else dt_val.astimezone(timezone.utc)
    s = str(dt_val).strip().replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(s)
    except ValueError:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)

app = FastAPI(title="PulseVault API (FastAPI + SQLite)")
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    conn = get_db()
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS patients (
            patient_id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            age INTEGER NOT NULL,
            address TEXT NOT NULL,
            phone_number TEXT NOT NULL,
            password_hash TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS doctors (
            doctor_id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            specialist_type TEXT NOT NULL,
            age INTEGER NOT NULL,
            address TEXT NOT NULL,
            phone_number TEXT NOT NULL,
            education TEXT NOT NULL DEFAULT '',
            hospital TEXT NOT NULL DEFAULT '',
            password_hash TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS workers (
            worker_id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            mapped_doctor_id TEXT NOT NULL REFERENCES doctors(doctor_id),
            age INTEGER NOT NULL,
            address TEXT NOT NULL,
            phone_number TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            doctor_change_approved INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS medical_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            pid TEXT NOT NULL REFERENCES patients(patient_id) ON DELETE CASCADE,
            specialist_type TEXT NOT NULL,
            disease TEXT NOT NULL,
            visit_count INTEGER NOT NULL,
            prescription TEXT NOT NULL,
            doctor_id TEXT NOT NULL REFERENCES doctors(doctor_id),
            dosage TEXT NOT NULL,
            scan_image_url TEXT NOT NULL DEFAULT '',
            active_duration TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS patient_vitals (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            pid TEXT NOT NULL REFERENCES patients(patient_id) ON DELETE CASCADE,
            recorded_by_id TEXT NOT NULL,
            doctor_id TEXT NOT NULL REFERENCES doctors(doctor_id),
            bp TEXT NOT NULL,
            pulse_rate INTEGER NOT NULL,
            spo2 INTEGER NOT NULL,
            other_vitals TEXT NOT NULL DEFAULT '',
            recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_records_pid_spec ON medical_records(pid, specialist_type);
        CREATE INDEX IF NOT EXISTS idx_vitals_pid ON patient_vitals(pid);
        """
    )
    for col in ("education", "hospital"):
        try:
            conn.execute(f"ALTER TABLE doctors ADD COLUMN {col} TEXT NOT NULL DEFAULT ''")
        except sqlite3.OperationalError:
            pass
    conn.commit()
    conn.close()


init_db()


def hash_password(password: str) -> str:
    salt = os.urandom(16).hex()
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100000).hex()
    return f"{salt}${dk}"


def verify_password(password: str, stored_hash: str) -> bool:
    if "$" not in stored_hash:
        return False
    salt, expected = stored_hash.split("$", 1)
    actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100000).hex()
    return hmac.compare_digest(actual, expected)


def create_access_token(
    user_id: str,
    role: str,
    specialist_type: Optional[str] = None,
    mapped_doctor_id: Optional[str] = None,
) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "specialist_type": specialist_type,
        "mapped_doctor_id": mapped_doctor_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=max(1, min(365, int(days if 'days' in locals() and days is not None else globals().get('ACCESS_TOKEN_EXPIRE_DAYS', 7))))),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


def get_current_user(creds: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired. Please log in again.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid authentication token.")

    uid = payload.get("sub")
    role = payload.get("role")
    conn = get_db()
    try:
        if role == "patient":
            row = conn.execute(
                "SELECT patient_id, name, age, address, phone_number, blood_group, gender, sex FROM patients WHERE patient_id = ?",
                (uid,),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=401, detail="Patient account not found.")
            return {
                "id": row["patient_id"],
                "role": "patient",
                "name": row["name"],
                "age": row["age"],
                "address": row["address"],
                "phone_number": row["phone_number"],
                "specialist_type": None,
                "mapped_doctor_id": None,
                "doctor_change_approved": False,
            }

        if role == "doctor":
            row = conn.execute(
                "SELECT doctor_id, name, specialist_type, age, address, phone_number, education, hospital FROM doctors WHERE doctor_id = ?",
                (uid,),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=401, detail="Doctor account not found.")
            return {
                "id": row["doctor_id"],
                "role": "doctor",
                "name": row["name"],
                "age": row["age"],
                "address": row["address"],
                "phone_number": row["phone_number"],
                "specialist_type": row["specialist_type"],
                "education": row["education"],
                "hospital": row["hospital"],
                "mapped_doctor_id": None,
                "doctor_change_approved": False,
            }

        if role == "worker":
            row = conn.execute(
                """
                SELECT w.worker_id, w.name, w.mapped_doctor_id, w.age, w.address,
                       w.phone_number, w.doctor_change_approved, d.specialist_type
                FROM workers w
                JOIN doctors d ON w.mapped_doctor_id = d.doctor_id
                WHERE w.worker_id = ?
                """,
                (uid,),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=401, detail="Worker account not found.")
            return {
                "id": row["worker_id"],
                "role": "worker",
                "name": row["name"],
                "age": row["age"],
                "address": row["address"],
                "phone_number": row["phone_number"],
                "specialist_type": row["specialist_type"],
                "mapped_doctor_id": row["mapped_doctor_id"],
                "doctor_change_approved": bool(row["doctor_change_approved"]),
            }

        raise HTTPException(status_code=401, detail="Invalid role in token.")
    finally:
        conn.close()


# --- Pydantic Models ---
class RegisterRequest(BaseModel):
    role: Literal["patient", "doctor", "worker"]
    name: str
    age: int
    address: str
    phone_number: str
    email: str = ''
    password: str
    specialist_type: Optional[str] = None
    education: Optional[str] = ''
    hospital: Optional[str] = ''
    mapped_doctor_id: Optional[str] = None
    blood_group: Optional[str] = ""
    sex: Optional[str] = ""
    gender: Optional[str] = ""


class LoginRequest(BaseModel):
    role: Literal["patient", "doctor", "worker"]
    id: str
    password: str


class VitalsRequest(BaseModel):
    pid: str
    bp: str
    pulse_rate: int
    spo2: int
    other_vitals: Optional[str] = ""


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = None
    age: int
    address: str
    phone_number: str
    email: Optional[str] = None
    specialist_type: Optional[str] = None
    education: Optional[str] = None
    hospital: Optional[str] = None


class ApproveTransferRequest(BaseModel):
    approved: bool


class RemapDoctorRequest(BaseModel):
    new_doctor_id: str


@app.get("/")
@app.get("/health")
def health_check():
    return {"status": "ok", "service": "PulseVault API", "docs": "/docs"}


# --- Auth Routes ---
@app.post("/api/auth/register")
def register_user(req: RegisterRequest):
    conn = get_db()
    try:
        pw_hash = hash_password(req.password)
        suffix = uuid.uuid4().hex[:6].upper()

        if req.role == "patient":
            pid = f"PAT-{suffix}"
            conn.execute(
                "INSERT INTO patients (patient_id, name, age, address, phone_number, password_hash) VALUES (?, ?, ?, ?, ?, ?)",
                (pid, req.name.strip(), req.age, req.address.strip(), req.phone_number.strip(), pw_hash),
            )
            _bg = (req.blood_group or "").strip()
            _sx = (req.sex or req.gender or "").strip()
            conn.execute(
                "UPDATE patients SET blood_group = ?, gender = ?, sex = ? WHERE patient_id = ?",
                (_bg, _sx, _sx, pid),
            )
            conn.commit()
            token = create_access_token(pid, "patient")
            return {"id": pid, "role": "patient", "name": req.name.strip(), "access_token": token}

        if req.role == "doctor":
            spec = (req.specialist_type or "").strip()
            if not spec:
                raise HTTPException(status_code=400, detail="specialist_type is required for Doctors.")
            did = f"DOC-{suffix}"
            conn.execute(
                "INSERT INTO doctors (doctor_id, name, specialist_type, age, address, phone_number, education, hospital, password_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (did, req.name.strip(), spec, req.age, req.address.strip(), req.phone_number.strip(), (req.education or '').strip(), (req.hospital or '').strip(), pw_hash),
            )
            conn.commit()
            token = create_access_token(did, "doctor", specialist_type=spec)
            return {
                "id": did,
                "role": "doctor",
                "name": req.name.strip(),
                "specialist_type": spec,
                "access_token": token,
            }

        mapped_doc_id = (req.mapped_doctor_id or "").strip().upper()
        if not mapped_doc_id:
            raise HTTPException(status_code=400, detail="mapped_doctor_id is required for Workers.")
        doc = conn.execute(
            "SELECT doctor_id, specialist_type FROM doctors WHERE doctor_id = ?",
            (mapped_doc_id,),
        ).fetchone()
        if not doc:
            raise HTTPException(status_code=404, detail="Specified mapped_doctor_id does not exist.")

        wid = f"WRK-{suffix}"
        conn.execute(
            """
            INSERT INTO workers
            (worker_id, name, mapped_doctor_id, age, address, phone_number, password_hash, doctor_change_approved)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0)
            """,
            (wid, req.name.strip(), doc["doctor_id"], req.age, req.address.strip(), req.phone_number.strip(), pw_hash),
        )
        conn.commit()
        token = create_access_token(
            wid, "worker", specialist_type=doc["specialist_type"], mapped_doctor_id=doc["doctor_id"]
        )
        return {
            "id": wid,
            "role": "worker",
            "name": req.name.strip(),
            "mapped_doctor_id": doc["doctor_id"],
            "access_token": token,
        }
    finally:
        conn.close()


@app.post("/api/auth/login")
def login_user(req: LoginRequest):
    uid = req.id.strip().upper()
    conn = get_db()
    try:
        if req.role == "patient":
            row = conn.execute("SELECT * FROM patients WHERE (UPPER(patient_id) = UPPER(?) OR LOWER(email) = LOWER(?) OR REPLACE(REPLACE(phone_number, ' ', ''), '-', '') = REPLACE(REPLACE(?, ' ', ''), '-', ''))", (uid, uid, uid)).fetchone()
            if not row or not verify_password(req.password, row["password_hash"]):
                raise HTTPException(status_code=401, detail="Invalid Patient ID or password.")
            token = create_access_token(row["patient_id"], "patient")
            return {"id": row["patient_id"], "role": "patient", "name": row["name"], "access_token": token}

        if req.role == "doctor":
            row = conn.execute("SELECT * FROM doctors WHERE (UPPER(doctor_id) = UPPER(?) OR LOWER(email) = LOWER(?) OR REPLACE(REPLACE(phone_number, ' ', ''), '-', '') = REPLACE(REPLACE(?, ' ', ''), '-', ''))", (uid, uid, uid)).fetchone()
            if not row or not verify_password(req.password, row["password_hash"]):
                raise HTTPException(status_code=401, detail="Invalid Doctor ID or password.")
            token = create_access_token(row["doctor_id"], "doctor", specialist_type=row["specialist_type"])
            return {
                "id": row["doctor_id"],
                "role": "doctor",
                "name": row["name"],
                "specialist_type": row["specialist_type"],
                "access_token": token,
            }

        row = conn.execute(
            """
            SELECT w.*, d.specialist_type
            FROM workers w
            JOIN doctors d ON w.mapped_doctor_id = d.doctor_id
            WHERE w.worker_id = ?
            """,
            (uid, uid, uid),
        ).fetchone()
        if not row or not verify_password(req.password, row["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid Worker ID or password.")
        token = create_access_token(
            row["worker_id"],
            "worker",
            specialist_type=row["specialist_type"],
            mapped_doctor_id=row["mapped_doctor_id"],
        )
        return {
            "id": row["worker_id"],
            "role": "worker",
            "name": row["name"],
            "mapped_doctor_id": row["mapped_doctor_id"],
            "access_token": token,
        }
    finally:
        conn.close()


@app.get("/api/auth/me")
def get_me(current_user: dict = Depends(get_current_user)):
    return {"user": current_user}


# --- Rules 1, 2, 4, 5: Patient Profile, Universal Visit Chart, Specialty Isolation & Peer Masking ---
@app.get("/api/patients/{pid}")
def get_patient_bundle(pid: str, current_user: dict = Depends(get_current_user)):
    pid = pid.strip().upper()
    if current_user["role"] == "patient" and current_user["id"] != pid:
        raise HTTPException(status_code=403, detail="Forbidden: Patients can only view their own profile.")

    conn = get_db()
    try:
        # RULE 1: Patient demographics
        pat = conn.execute(
            "SELECT patient_id, name, age, address, phone_number, blood_group, gender, sex FROM patients WHERE patient_id = ?",
            (pid,),
        ).fetchone()
        if not pat:
            raise HTTPException(status_code=404, detail=f"Patient {pid} not found.")

        # RULE 2: Unfiltered specialist visit counts across ALL specialties
        visit_rows = conn.execute(
            """
            SELECT specialist_type, MAX(visit_count) AS visits
            FROM medical_records
            WHERE pid = ?
            GROUP BY specialist_type
            ORDER BY visits DESC, specialist_type ASC
            """,
            (pid,),
        ).fetchall()
        visit_summary = [{"specialist_type": r["specialist_type"], "visits": r["visits"]} for r in visit_rows]

        # RULE 4: Same-Specialty Prescription Isolation enforced in SQL
        history_period = "all"
        if current_user["role"] == "patient":
            rec_rows = conn.execute(
                "SELECT * FROM medical_records WHERE pid = ? ORDER BY created_at DESC, id DESC",
                (pid,),
            ).fetchall()
        else:
            staff_doc_id = current_user["id"] if current_user["role"] == "doctor" else current_user.get("mapped_doctor_id")
            acc = conn.execute(
                "SELECT history_period, expires_at FROM doctor_patient_access WHERE UPPER(doctor_id) = UPPER(?) AND UPPER(patient_id) = UPPER(?)",
                (staff_doc_id, pid),
            ).fetchone()
            now_iso = datetime.now(timezone.utc).isoformat()
            if not acc or acc["expires_at"] <= now_iso:
                raise HTTPException(
                    status_code=403,
                    detail=f"No active 7-day patient consent for {staff_doc_id}. Ask the patient to scan your QR or grant access.",
                )
            history_period = acc["history_period"]
            days_map = {"30d": 30, "6m": 180, "1y": 365}
            if history_period in days_map:
                cutoff = (datetime.now(timezone.utc) - timedelta(days=days_map[history_period])).strftime("%Y-%m-%d %H:%M:%S")
                rec_rows = conn.execute(
                    "SELECT * FROM medical_records WHERE pid = ? AND specialist_type = ? AND created_at >= ? ORDER BY created_at DESC, id DESC",
                    (pid, current_user.get("specialist_type") or "", cutoff),
                ).fetchall()
            else:
                rec_rows = conn.execute(
                    "SELECT * FROM medical_records WHERE pid = ? AND specialist_type = ? ORDER BY created_at DESC, id DESC",
                    (pid, current_user.get("specialist_type") or ""),
                ).fetchall()

        vital_rows = conn.execute(
            "SELECT * FROM patient_vitals WHERE pid = ? ORDER BY recorded_at DESC, id DESC",
            (pid,),
        ).fetchall()
    finally:
        conn.close()

    # RULE 5: Server-side Doctor Identity Anonymity Across Staff
    own_doc_id = (
        current_user["id"]
        if current_user["role"] == "doctor"
        else (current_user.get("mapped_doctor_id") if current_user["role"] == "worker" else None)
    )

    medical_records = []
    for r in rec_rows:
        item = dict(r)
        if current_user["role"] == "patient":
            item["attribution"] = item["doctor_id"]
        else:
            is_own = item["doctor_id"] == own_doc_id
            item["doctor_id"] = item["doctor_id"] if is_own else None
            item["attribution"] = own_doc_id if is_own else "Same-Specialty Peer Record"
        medical_records.append(item)

    patient_vitals = []
    for v in vital_rows:
        item = dict(v)
        if current_user["role"] == "patient":
            item["attribution"] = f"{item['recorded_by_id']} ({item['doctor_id']})"
        else:
            is_own = item["doctor_id"] == own_doc_id
            if not is_own:
                item["doctor_id"] = None
                item["recorded_by_id"] = None
                item["attribution"] = "Peer Clinical Staff"
            else:
                item["attribution"] = f"{item['recorded_by_id']} ({item['doctor_id']})"
        patient_vitals.append(item)

    return {
        "patient": dict(pat),
        "visit_summary": visit_summary,
        "medical_records": medical_records,
        "patient_vitals": patient_vitals,
        "isolated_to_specialty": None if current_user["role"] == "patient" else current_user["specialist_type"],
    }


# --- Rules 3 & 6: Universal Medical Record Creation + Atomic visit_count + Scan Upload ---
@app.post("/api/medical-records")
async def create_medical_record(
    pid: str = Form(...),
    disease: str = Form(...),
    prescription: str = Form(...),
    dosage: str = Form(...),
    active_duration: str = Form(...),
    doctor_id: Optional[str] = Form(None),
    specialist_type: Optional[str] = Form(None),
    scan_image: Optional[UploadFile] = File(None),
    current_user: dict = Depends(get_current_user),
):
    conn = get_db()
    try:
        if current_user["role"] == "patient":
            target_pid = current_user["id"]
            doc_id = (doctor_id or "").strip().upper()
            if not doc_id:
                raise HTTPException(status_code=400, detail="doctor_id is required.")
            doc = conn.execute(
                "SELECT doctor_id, specialist_type FROM doctors WHERE doctor_id = ?",
                (doc_id,),
            ).fetchone()
            if not doc:
                raise HTTPException(status_code=404, detail="Specified doctor_id does not exist.")
            resolved_doctor_id = doc["doctor_id"]
            resolved_specialty = (specialist_type or "").strip() or doc["specialist_type"]
        elif current_user["role"] == "doctor":
            target_pid = pid.strip().upper()
            resolved_doctor_id = current_user["id"]
            resolved_specialty = current_user["specialist_type"]
        elif current_user["role"] == "worker":
            raise HTTPException(
                status_code=403,
                detail="Forbidden: Only Doctors can create diagnoses and prescriptions. Workers can record vitals and upload OCR scans.",
            )
        else:
            raise HTTPException(status_code=403, detail="Only Doctors, Workers, or Patients can add medical records.")

        if not conn.execute("SELECT 1 FROM patients WHERE patient_id = ?", (target_pid,)).fetchone():
            raise HTTPException(status_code=404, detail=f"Patient {target_pid} not found.")

        scan_image_url = ""
        if scan_image and scan_image.filename:
            ext = os.path.splitext(scan_image.filename)[1] or ".png"
            fname = f"scan_{target_pid}_{uuid.uuid4().hex[:8]}{ext}"
            fpath = os.path.join("uploads", fname)
            with open(fpath, "wb") as f:
                f.write(await scan_image.read())
            scan_image_url = f"http://localhost:8000/uploads/{fname}"

        next_count = conn.execute(
            "SELECT COALESCE(MAX(visit_count), 0) + 1 FROM medical_records WHERE pid = ? AND specialist_type = ?",
            (target_pid, resolved_specialty),
        ).fetchone()[0]

        cur = conn.execute(
            """
            INSERT INTO medical_records
            (pid, specialist_type, disease, visit_count, prescription, doctor_id, dosage, scan_image_url, active_duration)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                target_pid,
                resolved_specialty,
                disease.strip(),
                next_count,
                prescription.strip(),
                resolved_doctor_id,
                dosage.strip(),
                scan_image_url,
                active_duration.strip(),
            ),
        )
        conn.commit()
        return {
            "status": "created",
            "id": cur.lastrowid,
            "pid": target_pid,
            "specialist_type": resolved_specialty,
            "visit_count": next_count,
            "doctor_id": resolved_doctor_id,
            "scan_image_url": scan_image_url,
        }
    finally:
        conn.close()


# --- Clinical Vitals (Doctor & Worker ONLY; 403 for Patient) ---
@app.post("/api/vitals")
def record_vitals(req: VitalsRequest, current_user: dict = Depends(get_current_user)):
    if current_user["role"] == "patient":
        raise HTTPException(
            status_code=403,
            detail="Forbidden: Only Doctors and Workers can record clinical vitals.",
        )

    pid = req.pid.strip().upper()
    recorded_by_id = current_user["id"]
    if current_user["role"] not in ("doctor", "worker"):
        raise HTTPException(status_code=403, detail="Only Doctors and Workers can record clinical vitals.")
    doctor_id = current_user["id"] if current_user["role"] == "doctor" else current_user.get("mapped_doctor_id")

    conn = get_db()
    try:
        if not conn.execute("SELECT 1 FROM patients WHERE patient_id = ?", (pid,)).fetchone():
            raise HTTPException(status_code=404, detail=f"Patient {pid} not found.")

        cur = conn.execute(
            """
            INSERT INTO patient_vitals (pid, recorded_by_id, doctor_id, bp, pulse_rate, spo2, other_vitals)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (pid, recorded_by_id, doctor_id, req.bp.strip(), req.pulse_rate, req.spo2, (req.other_vitals or "").strip()),
        )
        conn.commit()
        return {"status": "recorded", "id": cur.lastrowid, "recorded_by_id": recorded_by_id, "doctor_id": doctor_id}
    finally:
        conn.close()


# --- Rule 7: Profile Edits & Doctor-Approved Worker Re-Mapping ---
@app.patch("/api/profile")
def update_profile(req: ProfileUpdateRequest, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    try:
        new_name = (req.name or current_user["name"]).strip()
        if current_user["role"] == "patient":
            conn.execute(
                "UPDATE patients SET name = ?, age = ?, address = ?, phone_number = ? WHERE patient_id = ?",
                (new_name, req.age, req.address.strip(), req.phone_number.strip(), current_user["id"]),
            )
        elif current_user["role"] == "doctor":
            new_spec = (req.specialist_type or current_user["specialist_type"] or "").strip()
            new_edu = (req.education if req.education is not None else current_user.get("education", "")).strip()
            new_hosp = (req.hospital if req.hospital is not None else current_user.get("hospital", "")).strip()
            conn.execute(
                """UPDATE doctors
                   SET name = ?, age = ?, address = ?, phone_number = ?,
                       specialist_type = ?, education = ?, hospital = ?
                   WHERE doctor_id = ?""",
                (new_name, req.age, req.address.strip(), req.phone_number.strip(), new_spec, new_edu, new_hosp, current_user["id"]),
            )
        else:
            conn.execute(
                "UPDATE workers SET name = ?, age = ?, address = ?, phone_number = ? WHERE worker_id = ?",
                (new_name, req.age, req.address.strip(), req.phone_number.strip(), current_user["id"]),
            )
        conn.commit()
        return {"status": "updated"}
    finally:
        conn.close()


@app.get("/api/doctor/workers")
def list_mapped_workers(current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "doctor":
        raise HTTPException(status_code=403, detail="Forbidden: Doctor role required.")
    conn = get_db()
    try:
        rows = conn.execute(
            """
            SELECT worker_id, name, age, phone_number, doctor_change_approved
            FROM workers
            WHERE mapped_doctor_id = ?
            ORDER BY worker_id ASC
            """,
            (current_user["id"],),
        ).fetchall()
        return {
            "workers": [
                {
                    "worker_id": r["worker_id"],
                    "name": r["name"],
                    "age": r["age"],
                    "phone_number": r["phone_number"],
                    "doctor_change_approved": bool(r["doctor_change_approved"]),
                }
                for r in rows
            ]
        }
    finally:
        conn.close()


@app.patch("/api/doctor/workers/{worker_id}/approve-transfer")
def approve_worker_transfer(
    worker_id: str,
    req: ApproveTransferRequest,
    current_user: dict = Depends(get_current_user),
):
    if current_user["role"] != "doctor":
        raise HTTPException(status_code=403, detail="Forbidden: Doctor role required.")
    conn = get_db()
    try:
        worker = conn.execute(
            "SELECT worker_id, mapped_doctor_id FROM workers WHERE worker_id = ?",
            (worker_id,),
        ).fetchone()
        if not worker or worker["mapped_doctor_id"] != current_user["id"]:
            raise HTTPException(status_code=403, detail="Worker is not mapped to your doctor account.")

        conn.execute(
            "UPDATE workers SET doctor_change_approved = ? WHERE worker_id = ?",
            (1 if req.approved else 0, worker_id),
        )
        conn.commit()
        return {"worker_id": worker_id, "doctor_change_approved": req.approved}
    finally:
        conn.close()


@app.patch("/api/worker/remap-doctor")
def remap_worker_doctor(req: RemapDoctorRequest, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "worker":
        raise HTTPException(status_code=403, detail="Forbidden: Worker role required.")

    new_doc_id = req.new_doctor_id.strip().upper()
    conn = get_db()
    try:
        worker = conn.execute(
            "SELECT worker_id, doctor_change_approved FROM workers WHERE worker_id = ?",
            (current_user["id"],),
        ).fetchone()
        if not worker or not worker["doctor_change_approved"]:
            raise HTTPException(
                status_code=403,
                detail="Doctor change has not been approved by your current Doctor.",
            )

        target_doc = conn.execute(
            "SELECT doctor_id, specialist_type FROM doctors WHERE doctor_id = ?",
            (new_doc_id,),
        ).fetchone()
        if not target_doc:
            raise HTTPException(status_code=404, detail=f"Target Doctor ID {new_doc_id} does not exist.")

        conn.execute(
            "UPDATE workers SET mapped_doctor_id = ?, doctor_change_approved = 0 WHERE worker_id = ?",
            (target_doc["doctor_id"], current_user["id"]),
        )
        conn.commit()

        new_token = create_access_token(
            current_user["id"],
            "worker",
            specialist_type=target_doc["specialist_type"],
            mapped_doctor_id=target_doc["doctor_id"],
        )
        return {
            "status": "remapped",
            "mapped_doctor_id": target_doc["doctor_id"],
            "specialist_type": target_doc["specialist_type"],
            "doctor_change_approved": False,
            "access_token": new_token,
        }
    finally:
        conn.close()

# =====================================================================
# RESTORED MAITRI SYNC FEATURES (Consent, Audit, Adherence, Intake, FHIR)
# =====================================================================

def init_extra_tables():
    conn = get_db()
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS doctor_patient_access (
            id TEXT PRIMARY KEY,
            doctor_id TEXT NOT NULL REFERENCES doctors(doctor_id) ON DELETE CASCADE,
            patient_id TEXT NOT NULL REFERENCES patients(patient_id) ON DELETE CASCADE,
            history_period TEXT NOT NULL DEFAULT 'all',
            granted_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            UNIQUE(doctor_id, patient_id)
        );

        CREATE TABLE IF NOT EXISTS access_logs (
            id TEXT PRIMARY KEY,
            patient_id TEXT NOT NULL REFERENCES patients(patient_id) ON DELETE CASCADE,
            doctor_id TEXT NOT NULL REFERENCES doctors(doctor_id) ON DELETE CASCADE,
            action TEXT NOT NULL DEFAULT 'VIEWED_DASHBOARD',
            accessed_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS medication_adherence (
            id TEXT PRIMARY KEY,
            patient_id TEXT NOT NULL REFERENCES patients(patient_id) ON DELETE CASCADE,
            reminder_id TEXT NOT NULL,
            medicine_name TEXT NOT NULL,
            meal_timing TEXT NOT NULL,
            taken_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS ocr_prescriptions (
            id TEXT PRIMARY KEY,
            patient_id TEXT NOT NULL REFERENCES patients(patient_id) ON DELETE CASCADE,
            extracted_text TEXT NOT NULL,
            confidence REAL NOT NULL,
            trust_grade INTEGER NOT NULL,
            abstained INTEGER NOT NULL DEFAULT 0,
            image_url TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS smart_intake_notes (
            id TEXT PRIMARY KEY,
            patient_id TEXT NOT NULL REFERENCES patients(patient_id) ON DELETE CASCADE,
            category TEXT NOT NULL,
            summary TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        """
    )
    conn.commit()
    conn.close()

init_extra_tables()


class GrantAccessRequest(BaseModel):
    doctor_id: str
    history_period: Literal["30d", "6m", "1y", "all"] = "all"


class SmartIntakeRequest(BaseModel):
    transcript: str


@app.post("/api/access/grant")
def grant_doctor_access(req: GrantAccessRequest, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "patient":
        raise HTTPException(status_code=403, detail="Only patients can grant 7-day doctor consent.")
    doc_id = req.doctor_id.strip().upper()
    patient_id = str(current_user.get("id") or current_user.get("sub") or "").strip().upper()
    conn = get_db()
    try:
        tables = {
            r[0]
            for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }
        doc_row = None
        if "doctors" in tables:
            doc_row = conn.execute(
                "SELECT 1 FROM doctors WHERE UPPER(doctor_id) = UPPER(?)",
                (doc_id,),
            ).fetchone()
        if not doc_row and "users" in tables:
            doc_row = conn.execute(
                "SELECT 1 FROM users WHERE UPPER(id) = UPPER(?) AND role = 'doctor'",
                (doc_id,),
            ).fetchone()
        if not doc_row:
            raise HTTPException(status_code=404, detail=f"Doctor {doc_id} not found.")

        now_dt = datetime.now(timezone.utc)
        now_iso = now_dt.isoformat()
        exp_iso = (now_dt + timedelta(days=max(1, min(365, int(days))))).isoformat()
        history_period = getattr(req, "history_period", None) or "6m"

        conn.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_doc_pat_access_pair ON doctor_patient_access(doctor_id, patient_id)"
        )
        conn.execute(
            """
            INSERT INTO doctor_patient_access (id, doctor_id, patient_id, history_period, granted_at, expires_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(doctor_id, patient_id)
            DO UPDATE SET history_period = excluded.history_period,
                          granted_at = excluded.granted_at,
                          expires_at = excluded.expires_at
            """,
            (f"ACC-{patient_id}-{doc_id}", doc_id, patient_id, history_period, now_iso, exp_iso),
        )
        conn.commit()
    finally:
        conn.close()

    return {
        "status": "granted",
        "doctor_id": doc_id,
        "patient_id": patient_id,
        "history_period": history_period,
        "expires_at": exp_iso,
    }
@app.get("/api/doctors/{doctor_id}/patients")
def list_doctor_patients(doctor_id: str, current_user: dict = Depends(get_current_user)):
    doctor_id = doctor_id.strip().upper()
    u_role = str(current_user.get("role") or "").strip().lower()
    u_id = str(current_user.get("id") or "").strip().upper()
    u_mapped = str(current_user.get("mapped_doctor_id") or "").strip().upper()
    if not ((u_role == "doctor" and u_id == doctor_id) or (u_role == "worker" and u_mapped == doctor_id)):
        raise HTTPException(status_code=403, detail="Workers can only access patients of their linked doctor.")
    now_dt = datetime.now(timezone.utc)
    conn = get_db()
    try:
        rows = conn.execute(
            """
            SELECT p.patient_id, p.name, p.age, a.history_period, a.granted_at, a.expires_at
            FROM doctor_patient_access a
            JOIN patients p ON UPPER(p.patient_id) = UPPER(a.patient_id)
            WHERE UPPER(a.doctor_id) = ?
            ORDER BY a.granted_at DESC
            """,
            (doctor_id,),
        ).fetchall()
    finally:
        conn.close()

    patients = []
    for r in rows:
        exp_raw = r["expires_at"]
        try:
            exp_dt = datetime.fromisoformat(str(exp_raw).replace("Z", "+00:00"))
            if exp_dt.tzinfo is None:
                exp_dt = exp_dt.replace(tzinfo=timezone.utc)
            if exp_dt <= now_dt:
                continue
        except Exception:
            pass
        patients.append(dict(r))
    return {"patients": patients}

@app.get("/api/patients/{pid}/doctors")
def list_connected_doctors(pid: str, current_user: dict = Depends(get_current_user)):
    pid = pid.strip().upper()
    if current_user["role"] != "patient" or str(current_user["id"]).strip().upper() != pid:
        raise HTTPException(status_code=403, detail="Forbidden.")
    conn = get_db()
    try:
        rows = conn.execute(
            """
            SELECT d.doctor_id, d.name, d.specialist_type, a.history_period, a.granted_at, a.expires_at
            FROM doctor_patient_access a
            JOIN doctors d ON a.doctor_id = d.doctor_id
            WHERE a.patient_id = ?
            ORDER BY a.granted_at DESC
            """,
            (pid,),
        ).fetchall()
    finally:
        conn.close()

    now_dt = datetime.now(timezone.utc)
    out = []
    for r in rows:
        exp_dt = datetime.fromisoformat(r["expires_at"])
        if exp_dt.tzinfo is None:
            exp_dt = exp_dt.replace(tzinfo=timezone.utc)
        is_exp = exp_dt <= now_dt
        days_left = max(0, (exp_dt - now_dt).days + 1) if not is_exp else 0
        out.append({
            "doctor_id": r["doctor_id"],
            "name": r["name"],
            "specialist_type": r["specialist_type"],
            "history_period": r["history_period"],
            "expires_at": r["expires_at"],
            "is_expired": is_exp,
            "days_left": days_left,
        })
    return out


@app.delete("/api/patients/{pid}/doctors/{doctor_id}")
def revoke_doctor_access(pid: str, doctor_id: str, current_user: dict = Depends(get_current_user)):
    pid = pid.strip().upper()
    if current_user["role"] != "patient" or current_user["id"] != pid:
        raise HTTPException(status_code=403, detail="Forbidden.")
    conn = get_db()
    try:
        conn.execute(
            "DELETE FROM doctor_patient_access WHERE patient_id = ? AND doctor_id = ?",
            (pid, doctor_id.strip().upper()),
        )
        conn.commit()
        return {"status": "revoked", "doctor_id": doctor_id}
    finally:
        conn.close()


@app.get("/api/patients/{pid}/audit-logs")
def get_audit_logs(pid: str, current_user: dict = Depends(get_current_user)):
    pid = pid.strip().upper()
    if current_user["role"] != "patient" or current_user["id"] != pid:
        raise HTTPException(status_code=403, detail="Forbidden.")
    conn = get_db()
    try:
        rows = conn.execute(
            """
            SELECT l.id, l.action, l.accessed_at, d.name AS doctor_name, d.specialist_type
            FROM access_logs l
            JOIN doctors d ON l.doctor_id = d.doctor_id
            WHERE l.patient_id = ?
            ORDER BY l.accessed_at DESC
            LIMIT 20
            """,
            (pid,),
        ).fetchall()
    finally:
        conn.close()
    return [dict(r) for r in rows]


@app.post("/api/patients/{pid}/reminders/{reminder_id}/take")
def mark_medication_taken(pid: str, reminder_id: str, current_user: dict = Depends(get_current_user)):
    pid = pid.strip().upper()
    if current_user["role"] != "patient" or current_user["id"] != pid:
        raise HTTPException(status_code=403, detail="Only the patient can log taken doses.")
    conn = get_db()
    try:
        rem = conn.execute(
            "SELECT medicine_name, meal_timing FROM medication_reminders WHERE id = ? AND patient_id = ?",
            (reminder_id, pid),
        ).fetchone()
        if not rem:
            raise HTTPException(status_code=404, detail="Medication reminder not found.")
        now_dt = datetime.now()
        time_str = now_dt.strftime("%I:%M %p")
        taken_iso = now_dt.strftime("%Y-%m-%d %I:%M %p")
        adh_id = f"ADH-{uuid.uuid4().hex[:6].upper()}"
        conn.execute(
            """
            INSERT INTO medication_adherence (id, patient_id, reminder_id, medicine_name, meal_timing, taken_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (adh_id, pid, reminder_id, rem["medicine_name"], rem["meal_timing"], taken_iso),
        )
        conn.commit()
        return {"status": "logged", "id": adh_id, "taken_at": time_str}
    finally:
        conn.close()


class StructuredIntakeOut(BaseModel):
    category: Literal["Symptom", "Diet & Lifestyle", "Medication", "Resolved"]
    summary: str


@app.post("/api/intake/smart")
def submit_smart_intake(req: SmartIntakeRequest, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "patient":
        raise HTTPException(status_code=403, detail="Only patients can submit pre-visit intake notes.")
    text = req.transcript.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Transcript cannot be empty.")

    cat = None
    summary = text
    api_key = os.getenv("GEMINI_API_KEY")
    if api_key:
        try:
            from google import genai
            client = genai.Client(api_key=api_key)
            resp = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=f"Classify and concisely summarize this patient voice/text intake into clinical JSON: {text}",
                config={
                    "response_mime_type": "application/json",
                    "response_schema": StructuredIntakeOut,
                },
            )
            parsed = StructuredIntakeOut.model_validate_json(resp.text)
            cat = parsed.category
            summary = parsed.summary
        except Exception:
            pass

    if not cat:
        t = text.lower()
        if any(k in t for k in ["dose", "tablet", "med", "pill", "missed", "capsule"]):
            cat = "Medication"
        elif any(k in t for k in ["diet", "eat", "food", "sleep", "water", "walk"]):
            cat = "Diet & Lifestyle"
        elif any(k in t for k in ["better", "gone", "resolved", "stopped"]):
            cat = "Resolved"
        else:
            cat = "Symptom"

    note_id = f"INT-{uuid.uuid4().hex[:6].upper()}"
    now_str = datetime.now().strftime("%Y-%m-%d %I:%M %p")
    conn = get_db()
    try:
        conn.execute(
            "INSERT INTO smart_intake_notes (id, patient_id, category, summary, created_at) VALUES (?, ?, ?, ?, ?)",
            (note_id, current_user["id"], cat, summary, now_str),
        )
        conn.commit()
        return {"status": "saved", "id": note_id, "category": cat, "summary": summary, "created_at": now_str}
    finally:
        conn.close()


@app.get("/api/patients/{pid}/extras")
def get_patient_extras(pid: str, current_user: dict = Depends(get_current_user)):
    pid = pid.strip().upper()
    if current_user["role"] == "patient" and current_user["id"] != pid:
        raise HTTPException(status_code=403, detail="Forbidden.")
    conn = get_db()
    try:
        if current_user["role"] in ("doctor", "worker"):
            doc_id = current_user["id"] if current_user["role"] == "doctor" else current_user["mapped_doctor_id"]
            conn.execute(
                "INSERT INTO access_logs (id, patient_id, doctor_id, action, accessed_at) VALUES (?, ?, ?, ?, ?)",
                (f"LOG-{uuid.uuid4().hex[:8].upper()}", pid, doc_id, "VIEWED_DASHBOARD", datetime.now(timezone.utc).isoformat()),
            )
            conn.commit()

        adherence = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM medication_adherence WHERE patient_id = ? ORDER BY taken_at DESC LIMIT 15",
                (pid,),
            ).fetchall()
        ]
        intake = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM smart_intake_notes WHERE patient_id = ? ORDER BY created_at DESC LIMIT 15",
                (pid,),
            ).fetchall()
        ]
        ocr_items = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM ocr_prescriptions WHERE patient_id = ? ORDER BY created_at DESC LIMIT 15",
                (pid,),
            ).fetchall()
        ]
        return {"adherence": adherence, "intake": intake, "ocr_items": ocr_items}
    finally:
        conn.close()


@app.get("/api/patients/{pid}/fhir")
def export_fhir_bundle(pid: str, current_user: dict = Depends(get_current_user)):
    bundle = get_patient_bundle(pid, current_user)
    return {
        "resourceType": "Bundle",
        "type": "document",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "entry": [
            {"resource": {"resourceType": "Patient", "id": bundle["patient"]["patient_id"], "name": [{"text": bundle["patient"]["name"]}]}},
            *[
                {
                    "resource": {
                        "resourceType": "MedicationRequest",
                        "id": str(r["id"]),
                        "status": "active",
                        "category": [{"text": r["specialist_type"]}],
                        "reasonCode": [{"text": r["disease"]}],
                        "medicationCodeableConcept": {"text": r["prescription"]},
                        "dosageInstruction": [{"text": f"{r['dosage']} ({r['active_duration']})"}],
                    }
                }
                for r in bundle["medical_records"]
            ],
        ],
    }


@app.post("/api/ocr/upload")
async def upload_ocr_prescription(
    patient_id: str = Form(...),
    extracted_text: str = Form(...),
    confidence: float = Form(...),
    file: Optional[UploadFile] = File(None),
    current_user: dict = Depends(get_current_user),
):
    pid = current_user["id"] if current_user["role"] == "patient" else patient_id.strip().upper()
    image_url = ""
    if file and file.filename:
        ext = os.path.splitext(file.filename)[1] or ".png"
        fname = f"ocr_{pid}_{uuid.uuid4().hex[:8]}{ext}"
        with open(os.path.join("uploads", fname), "wb") as f:
            f.write(await file.read())
        image_url = f"http://localhost:8000/uploads/{fname}"

    # --- Live OCR Patient Name-Mismatch Defense ---
    raw_text = (extracted_text or "").strip()
    name_mismatch = False
    detected_name = None
    registered_name = None
    mismatch_warning = None

    # Look for "Patient Name: ...", "Patient: ...", or "Name: ..." in the OCR text
    m_name = re.search(
        r"(?:patient\s*name|patient|name)\s*[:\-]\s*([A-Za-z][A-Za-z .]{1,50})",
        raw_text,
        flags=re.IGNORECASE,
    )
    if m_name:
        detected_name = re.split(r"[\r\n,|/]|\b(?:age|sex|dob|date|rx|dr)\b", m_name.group(1), flags=re.IGNORECASE)[0].strip()

    if detected_name:
        try:
            with get_db() as _conn_chk:
                _row = _conn_chk.execute(
                    "SELECT name FROM patients WHERE patient_id = ?", (pid,)
                ).fetchone()
                if not _row:
                    _row = _conn_chk.execute(
                        "SELECT name FROM users WHERE id = ?", (pid,)
                    ).fetchone()
                if _row and _row["name"]:
                    registered_name = str(_row["name"]).strip()
        except Exception:
            registered_name = None

        if registered_name:
            det_l = detected_name.lower()
            reg_l = registered_name.lower()
            ratio = difflib.SequenceMatcher(None, det_l, reg_l).ratio()
            # Match if similarity >= 0.65 or any significant name token overlaps
            det_tokens = {t for t in det_l.split() if len(t) >= 3}
            reg_tokens = {t for t in reg_l.split() if len(t) >= 3}
            if ratio < 0.65 and not (det_tokens & reg_tokens):
                name_mismatch = True
                mismatch_warning = (
                    f"[NAME MISMATCH WARNING: Slip says '{detected_name}' but account is '{registered_name}' - Doctor Review Required]"
                )

    abstained = (confidence < 0.70) or name_mismatch
    trust_grade = 2 if name_mismatch else (3 if abstained else 4)
    if name_mismatch:
        val = f"{mismatch_warning} | {raw_text}"
    elif abstained:
        val = "[ABSTAINED - Low legibility: requires clinician review]"
    else:
        val = raw_text
    ocr_id = f"OCR-{uuid.uuid4().hex[:6].upper()}"
    now_str = datetime.now().strftime("%Y-%m-%d %I:%M %p")

    conn = get_db()
    try:
        conn.execute(
            """INSERT INTO ocr_prescriptions
               (id, patient_id, extracted_text, confidence, trust_grade, abstained, image_url, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (ocr_id, pid, val, confidence, trust_grade, 1 if abstained else 0, image_url, now_str),
        )
        conn.commit()
        return {
            "status": "name_mismatch" if name_mismatch else ("abstained" if abstained else "extracted"),
            "id": ocr_id,
            "trust_grade": trust_grade,
            "name_mismatch": name_mismatch,
            "detected_name": detected_name,
            "registered_name": registered_name,
            "warning": mismatch_warning,
        }
    finally:
        conn.close()


@app.post("/api/ocr/{ocr_id}/verify")
def verify_ocr_prescription(ocr_id: str, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "doctor":
        raise HTTPException(status_code=403, detail="Only Doctors can verify OCR prescriptions.")
    conn = get_db()
    try:
        conn.execute(
            "UPDATE ocr_prescriptions SET trust_grade = 6, abstained = 0 WHERE id = ?",
            (ocr_id,),
        )
        conn.commit()
        return {"status": "verified", "id": ocr_id, "trust_grade": 6}
    finally:
        conn.close()


# --- 5-Minute Expiring QR Tokens ---
class QrResolveRequest(BaseModel):
    qr_payload: str
    days: Optional[int] = 7


@app.get("/api/qr/token")
def generate_qr_token(current_user: dict = Depends(get_current_user)):
    exp_dt = datetime.now(timezone.utc) + timedelta(minutes=5)
    payload = {
        "sub": current_user["id"],
        "role": current_user["role"],
        "purpose": "qr_connect",
        "jti": uuid.uuid4().hex[:8],
        "exp": exp_dt,
    }
    token = jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)
    return {
        "qr_payload": f"PVQR:{token}",
        "expires_at": exp_dt.isoformat(),
        "ttl_seconds": 300,
    }


@app.post("/api/qr/resolve")
def resolve_qr_token(req: QrResolveRequest, current_user: dict = Depends(get_current_user)):
    raw = req.qr_payload.strip()
    if not raw.startswith("PVQR:"):
        raise HTTPException(status_code=400, detail="Invalid QR format. Please scan a live PulseVault QR.")
    token = raw[5:]
    try:
        data = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=410, detail="QR code expired (5-min limit). Please scan the newly generated QR.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=400, detail="Invalid or tampered QR code.")

    if data.get("purpose") != "qr_connect":
        raise HTTPException(status_code=400, detail="Invalid QR token purpose.")

    target_id = str(data["sub"]).strip().upper()
    target_role = str(data["role"]).strip().lower()
    staff_role = str(current_user.get("role") or "").strip().lower()
    if staff_role != "doctor":
        raise HTTPException(
            status_code=403,
            detail="Only doctors can scan patient QR codes. Clinic workers can only view patients already linked to their assigned doctor.",
        )
    grant_doc_id = str(current_user.get("id") or "").strip().upper()

    raw_days = getattr(req, "days", None)
    grant_days = max(1, min(365, int(raw_days if raw_days is not None else 7)))

    if target_role == "patient" and grant_doc_id:
        now_utc = datetime.now(timezone.utc)
        exp_utc = now_utc + timedelta(days=grant_days)
        conn = get_db()
        try:
            cols_info = conn.execute("PRAGMA table_info(doctor_patient_access)").fetchall()
            conn.execute(
                "DELETE FROM doctor_patient_access WHERE UPPER(patient_id) = UPPER(?) AND UPPER(doctor_id) = UPPER(?)",
                (target_id, grant_doc_id),
            )
            values_map = {
                "id": f"ACC-{uuid.uuid4().hex[:8].upper()}",
                "patient_id": target_id,
                "doctor_id": grant_doc_id,
                "history_period": f"{grant_days}d",
                "granted_at": now_utc.isoformat(),
                "expires_at": exp_utc.isoformat(),
            }
            insert_cols, insert_vals = [], []
            for c in cols_info:
                cname, ctype, pk = c[1], (c[2] or "").upper(), c[5]
                if cname == "id" and pk == 1 and "INT" in ctype:
                    continue
                if cname in values_map:
                    insert_cols.append(cname)
                    insert_vals.append(values_map[cname])
            placeholders = ", ".join(["?"] * len(insert_cols))
            conn.execute(
                f"INSERT INTO doctor_patient_access ({', '.join(insert_cols)}) VALUES ({placeholders})",
                tuple(insert_vals),
            )
            conn.commit()
        finally:
            conn.close()

    return {
        "target_id": target_id,
        "role": target_role,
        "granted_doctor_id": grant_doc_id or None,
        "days": grant_days,
    }
@app.middleware("http")

async def validate_clinical_inputs(request: _Request, call_next):
    if request.method in ("POST", "PATCH", "PUT"):
        ctype = request.headers.get("content-type", "")
        if "application/json" in ctype:
            raw_body = await request.body()
            if raw_body:
                try:
                    data = _json.loads(raw_body)
                except Exception:
                    return _JSONResponse(status_code=400, content={"detail": "Invalid JSON payload."})

                if isinstance(data, dict):
                    if "name" in data and data["name"] is not None:
                        name = str(data["name"]).strip()
                        if not _re.fullmatch(r"[A-Za-z .]{2,60}", name):
                            return _JSONResponse(status_code=400, content={"detail": "Name must contain only letters and spaces (2-60 chars)."})


                    if "email" in data and data["email"] is not None and str(data["email"]).strip() != "":
                        em = str(data["email"]).strip()
                        if not _re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", em):
                            return _JSONResponse(status_code=400, content={"detail": "Please enter a valid email address."})

                    if "phone_number" in data and data["phone_number"] is not None:
                        phone = str(data["phone_number"]).strip()
                        if not _re.fullmatch(r"\+?[0-9]{10,15}", phone):
                            return _JSONResponse(status_code=400, content={"detail": "Phone number must contain only digits (10-15 digits, optional leading +)."})

                    if "age" in data and data["age"] is not None:
                        try:
                            age = int(data["age"])
                            if age < 0 or age > 120:
                                raise ValueError()
                        except Exception:
                            return _JSONResponse(status_code=400, content={"detail": "Age must be a whole number between 0 and 120."})

                    if "specialist_type" in data and data["specialist_type"]:
                        spec = str(data["specialist_type"]).strip()
                        if not _re.fullmatch(r"[A-Za-z \-/]{2,60}", spec):
                            return _JSONResponse(status_code=400, content={"detail": "Specialization must contain only letters and spaces."})

                    if "bp" in data and data["bp"] is not None:
                        bp = str(data["bp"]).strip()
                        m = _re.fullmatch(r"([0-9]{2,3})/([0-9]{2,3})", bp)
                        if not m or not (60 <= int(m.group(1)) <= 250) or not (40 <= int(m.group(2)) <= 150):
                            return _JSONResponse(status_code=400, content={"detail": "BP must be in systolic/diastolic format (e.g., 120/80)."})

                    if "pulse_rate" in data and data["pulse_rate"] is not None:
                        try:
                            pr = int(data["pulse_rate"])
                            if pr < 30 or pr > 220:
                                raise ValueError()
                        except Exception:
                            return _JSONResponse(status_code=400, content={"detail": "Pulse rate must be between 30 and 220 BPM."})

                    if "spo2" in data and data["spo2"] is not None:
                        try:
                            sp = int(data["spo2"])
                            if sp < 50 or sp > 100:
                                raise ValueError()
                        except Exception:
                            return _JSONResponse(status_code=400, content={"detail": "SpO2 must be between 50% and 100%."})

    return await call_next(request)


# --- Email Update Helper (used by Register & Profile) ---
class EmailSyncRequest(BaseModel):
    email: str

@app.patch("/api/profile/email")
def update_user_email(req: EmailSyncRequest, current_user: dict = Depends(get_current_user)):
    table_map = {
        "patient": ("patients", "patient_id"),
        "doctor": ("doctors", "doctor_id"),
        "worker": ("workers", "worker_id"),
    }
    tbl, id_col = table_map[current_user["role"]]
    conn = sqlite3.connect(DB_PATH)
    conn.execute(f"UPDATE {tbl} SET email = ? WHERE {id_col} = ?", (req.email.strip().lower(), current_user["id"]))
    conn.commit()
    conn.close()
    return {"email": req.email.strip().lower()}

@app.get("/api/profile/email")
def get_user_email(current_user: dict = Depends(get_current_user)):
    table_map = {
        "patient": ("patients", "patient_id"),
        "doctor": ("doctors", "doctor_id"),
        "worker": ("workers", "worker_id"),
    }
    tbl, id_col = table_map[current_user["role"]]
    conn = sqlite3.connect(DB_PATH)
    row = conn.execute(f"SELECT email FROM {tbl} WHERE {id_col} = ?", (current_user["id"],)).fetchone()
    conn.close()
    return {"email": row[0] if row and row[0] else ""}


def _ensure_email_columns():
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("""
        CREATE TABLE IF NOT EXISTS pharmacies (
            pharmacy_id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT DEFAULT '',
            phone_number TEXT DEFAULT '',
            address TEXT DEFAULT '',
            password_hash TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    """)
    for tbl in ("patients", "doctors", "workers"):
        try:
            cur.execute(f"ALTER TABLE {tbl} ADD COLUMN email TEXT DEFAULT ''")
        except Exception:
            pass
    conn.commit()
    conn.close()

_ensure_email_columns()


# --- Pharmacy Role Endpoints ---


# --- Multi-Doctor Mapping for Workers ---
class WorkerDoctorRequest(BaseModel):
    doctor_id: str


def _ensure_worker_doctor_table(conn):
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS worker_doctor_mappings (
            worker_id TEXT NOT NULL,
            doctor_id TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (worker_id, doctor_id)
        )
        """
    )


@app.get("/api/worker/doctors")
def list_worker_doctors(current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "worker":
        raise HTTPException(status_code=403, detail="Only workers can manage assigned doctors.")
    wid = str(current_user["id"]).strip().upper()
    conn = get_db()
    try:
        _ensure_worker_doctor_table(conn)
        wrow = conn.execute(
            "SELECT mapped_doctor_id FROM workers WHERE UPPER(worker_id) = UPPER(?)",
            (wid,),
        ).fetchone()
        active_doc = str(wrow["mapped_doctor_id"]).strip().upper() if wrow and wrow["mapped_doctor_id"] else ""
        if active_doc:
            conn.execute(
                "INSERT OR IGNORE INTO worker_doctor_mappings (worker_id, doctor_id) VALUES (?, ?)",
                (wid, active_doc),
            )
            conn.commit()

        mapped = conn.execute(
            """
            SELECT d.doctor_id, d.name, d.specialist_type
            FROM worker_doctor_mappings m
            JOIN doctors d ON UPPER(d.doctor_id) = UPPER(m.doctor_id)
            WHERE UPPER(m.worker_id) = UPPER(?)
            ORDER BY d.name ASC
            """,
            (wid,),
        ).fetchall()

        all_docs = conn.execute(
            "SELECT doctor_id, name, specialist_type FROM doctors ORDER BY name ASC"
        ).fetchall()

        return {
            "active_doctor_id": active_doc,
            "mapped_doctors": [dict(r) for r in mapped],
            "all_doctors": [dict(r) for r in all_docs],
        }
    finally:
        conn.close()


@app.post("/api/worker/doctors")
def add_worker_doctor(req: WorkerDoctorRequest, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "worker":
        raise HTTPException(status_code=403, detail="Only workers can add assigned doctors.")
    wid = str(current_user["id"]).strip().upper()
    did = req.doctor_id.strip().upper()
    conn = get_db()
    try:
        _ensure_worker_doctor_table(conn)
        doc = conn.execute(
            "SELECT doctor_id, name, specialist_type FROM doctors WHERE UPPER(doctor_id) = UPPER(?)",
            (did,),
        ).fetchone()
        if not doc:
            raise HTTPException(status_code=404, detail=f"Doctor {did} not found.")

        conn.execute(
            "INSERT OR IGNORE INTO worker_doctor_mappings (worker_id, doctor_id) VALUES (?, ?)",
            (wid, doc["doctor_id"].upper()),
        )
        wrow = conn.execute(
            "SELECT mapped_doctor_id FROM workers WHERE UPPER(worker_id) = UPPER(?)",
            (wid,),
        ).fetchone()
        if wrow and not (wrow["mapped_doctor_id"] or "").strip():
            conn.execute(
                "UPDATE workers SET mapped_doctor_id = ? WHERE UPPER(worker_id) = UPPER(?)",
                (doc["doctor_id"].upper(), wid),
            )
        conn.commit()
        return {"status": "added", "doctor": dict(doc)}
    finally:
        conn.close()


@app.delete("/api/worker/doctors/{doctor_id}")
def remove_worker_doctor(doctor_id: str, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "worker":
        raise HTTPException(status_code=403, detail="Only workers can remove assigned doctors.")
    wid = str(current_user["id"]).strip().upper()
    did = doctor_id.strip().upper()
    conn = get_db()
    try:
        _ensure_worker_doctor_table(conn)
        mapped = conn.execute(
            "SELECT doctor_id FROM worker_doctor_mappings WHERE UPPER(worker_id) = UPPER(?)",
            (wid,),
        ).fetchall()
        if len(mapped) <= 1:
            raise HTTPException(status_code=400, detail="Worker must remain linked to at least one doctor.")

        conn.execute(
            "DELETE FROM worker_doctor_mappings WHERE UPPER(worker_id) = UPPER(?) AND UPPER(doctor_id) = UPPER(?)",
            (wid, did),
        )
        wrow = conn.execute(
            "SELECT mapped_doctor_id FROM workers WHERE UPPER(worker_id) = UPPER(?)",
            (wid,),
        ).fetchone()
        next_active = str(wrow["mapped_doctor_id"]).strip().upper() if wrow and wrow["mapped_doctor_id"] else ""
        if next_active == did:
            fallback = conn.execute(
                "SELECT doctor_id FROM worker_doctor_mappings WHERE UPPER(worker_id) = UPPER(?) LIMIT 1",
                (wid,),
            ).fetchone()
            next_active = fallback["doctor_id"].upper() if fallback else ""
            conn.execute(
                "UPDATE workers SET mapped_doctor_id = ? WHERE UPPER(worker_id) = UPPER(?)",
                (next_active, wid),
            )
        conn.commit()
        return {"status": "removed", "doctor_id": did, "active_doctor_id": next_active}
    finally:
        conn.close()


@app.put("/api/worker/active-doctor")
def set_worker_active_doctor(req: WorkerDoctorRequest, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "worker":
        raise HTTPException(status_code=403, detail="Only workers can switch active doctor.")
    wid = str(current_user["id"]).strip().upper()
    did = req.doctor_id.strip().upper()
    conn = get_db()
    try:
        _ensure_worker_doctor_table(conn)
        link = conn.execute(
            "SELECT 1 FROM worker_doctor_mappings WHERE UPPER(worker_id) = UPPER(?) AND UPPER(doctor_id) = UPPER(?)",
            (wid, did),
        ).fetchone()
        if not link:
            raise HTTPException(status_code=403, detail=f"Doctor {did} is not in your assigned doctors list.")

        doc = conn.execute(
            "SELECT doctor_id, name, specialist_type FROM doctors WHERE UPPER(doctor_id) = UPPER(?)",
            (did,),
        ).fetchone()
        if not doc:
            raise HTTPException(status_code=404, detail=f"Doctor {did} not found.")

        conn.execute(
            "UPDATE workers SET mapped_doctor_id = ? WHERE UPPER(worker_id) = UPPER(?)",
            (doc["doctor_id"].upper(), wid),
        )
        conn.commit()

        token_payload = dict(current_user)
        token_payload["sub"] = current_user.get("sub") or wid
        token_payload["id"] = wid
        token_payload["mapped_doctor_id"] = doc["doctor_id"].upper()
        token_payload["specialist_type"] = doc["specialist_type"]
        token_payload["exp"] = datetime.now(timezone.utc) + timedelta(hours=12)
        new_token = jwt.encode(token_payload, JWT_SECRET, algorithm=JWT_ALGO)

        return {
            "status": "switched",
            "access_token": new_token,
            "active_doctor_id": doc["doctor_id"].upper(),
            "doctor_name": doc["name"],
            "specialist_type": doc["specialist_type"],
        }
    finally:
        conn.close()



# === TREATED PATIENTS DIRECTORY & CUSTOM-DAY CONSENT ===
class CustomConsentRequest(BaseModel):
    patient_id: Optional[str] = None
    doctor_id: str
    days: int = 7

@app.post("/api/consent/grant-custom")
def grant_custom_consent(
    payload: CustomConsentRequest,
    current_user: dict = Depends(get_current_user),
):
    days = max(1, min(365, int(payload.days or 7)))
    doc_id = payload.doctor_id.strip().upper()
    role = current_user.get("role")
    user_id = current_user.get("id") or current_user.get("sub") or ""

    if role == "patient":
        pat_id = str(user_id).strip().upper()
    elif payload.patient_id:
        pat_id = payload.patient_id.strip().upper()
    else:
        raise HTTPException(status_code=400, detail="patient_id is required")

    now_utc = datetime.now(timezone.utc)
    expires_utc = now_utc + timedelta(days=days)

    conn = get_db()
    cur = conn.cursor()
    cur.execute(
        "DELETE FROM doctor_patient_access WHERE UPPER(patient_id) = ? AND UPPER(doctor_id) = ?",
        (pat_id, doc_id),
    )
    cur.execute(
        """
        INSERT INTO doctor_patient_access
            (doctor_id, patient_id, history_period, granted_at, expires_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (doc_id, pat_id, f"{days}d", now_utc.isoformat(), expires_utc.isoformat()),
    )
    conn.commit()
    conn.close()

    return {
        "status": "granted",
        "patient_id": pat_id,
        "doctor_id": doc_id,
        "days": days,
        "granted_at": now_utc.isoformat(),
        "expires_at": expires_utc.isoformat(),
    }

@app.get("/api/consent/status")
def get_consent_status(
    patient_id: Optional[str] = None,
    doctor_id: Optional[str] = None,
    current_user: dict = Depends(get_current_user),
):
    role = current_user.get("role")
    user_id = str(current_user.get("id") or current_user.get("sub") or "").strip().upper()

    conn = get_db()
    cur = conn.cursor()
    if role == "patient":
        rows = cur.execute(
            """
            SELECT dpa.patient_id, dpa.doctor_id, dpa.granted_at, dpa.expires_at,
                   d.name, d.specialist_type, d.hospital
            FROM doctor_patient_access dpa
            LEFT JOIN doctors d ON UPPER(d.doctor_id) = UPPER(dpa.doctor_id)
            WHERE UPPER(dpa.patient_id) = ?
            ORDER BY dpa.id DESC
            """,
            (user_id,),
        ).fetchall()
    else:
        doc_id = (doctor_id or current_user.get("active_doctor_id") or user_id).strip().upper()
        if patient_id:
            rows = cur.execute(
                """
                SELECT dpa.patient_id, dpa.doctor_id, dpa.granted_at, dpa.expires_at,
                       p.name, p.age, p.phone_number
                FROM doctor_patient_access dpa
                LEFT JOIN patients p ON UPPER(p.patient_id) = UPPER(dpa.patient_id)
                WHERE UPPER(dpa.doctor_id) = ? AND UPPER(dpa.patient_id) = ?
                ORDER BY dpa.id DESC
                """,
                (doc_id, patient_id.strip().upper()),
            ).fetchall()
        else:
            rows = cur.execute(
                """
                SELECT dpa.patient_id, dpa.doctor_id, dpa.granted_at, dpa.expires_at,
                       p.name, p.age, p.phone_number
                FROM doctor_patient_access dpa
                LEFT JOIN patients p ON UPPER(p.patient_id) = UPPER(dpa.patient_id)
                WHERE UPPER(dpa.doctor_id) = ?
                ORDER BY dpa.id DESC
                """,
                (doc_id,),
            ).fetchall()
    conn.close()

    items = [
        {
            "patient_id": r[0],
            "doctor_id": r[1],
            "granted_at": r[2],
            "expires_at": r[3],
            "name": r[4],
            "meta_1": r[5],
            "meta_2": r[6],
        }
        for r in rows
    ]
    return {"grants": items}
@app.get("/api/doctor/treated-patients")
def get_doctor_treated_patients(
    doctor_id: str | None = None,
    current_user: dict = Depends(get_current_user),
):
    from datetime import datetime as _dt, timezone as _tz

    role = str(current_user.get("role") or "").strip().lower()
    if role == "doctor":
        target_doc_id = str(current_user.get("id") or "").strip().upper()
    elif role == "worker":
        target_doc_id = str(current_user.get("mapped_doctor_id") or "").strip().upper()
    elif role == "admin" and doctor_id:
        target_doc_id = doctor_id.strip().upper()
    else:
        raise HTTPException(status_code=403, detail="Only doctors or mapped clinic staff can view treated patients.")

    if not target_doc_id:
        return {
            "doctor_id": "",
            "summary": {"total": 0, "active": 0, "already_treated": 0},
            "active_patients": [],
            "treated_patients": [],
            "patients": [],
        }

    def _parse_dt(val):
        if not val:
            return None
        s = str(val).strip()
        if not s:
            return None
        try:
            if s.endswith("Z"):
                s = s[:-1] + "+00:00"
            dt = _dt.fromisoformat(s)
            return dt if dt.tzinfo else dt.replace(tzinfo=_tz.utc)
        except Exception:
            for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
                try:
                    return _dt.strptime(s[:19], fmt).replace(tzinfo=_tz.utc)
                except Exception:
                    continue
        return None

    def _fetch_dicts(conn, sql, params=()):
        cur = conn.execute(sql, params)
        cols = [c[0] for c in cur.description] if cur.description else []
        return [dict(zip(cols, row)) for row in cur.fetchall()]

    now_utc = _dt.now(_tz.utc)
    conn = get_db()
    try:
        tables = {
            r[0]
            for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }

        patient_map = {}

        def _ensure(pid: str):
            key = pid.strip().upper()
            if key not in patient_map:
                patient_map[key] = {
                    "patient_id": key,
                    "name": key,
                    "age": None,
                    "gender": None,
                    "blood_group": None,
                    "phone": None,
                    "status": "treated",
                    "is_active": False,
                    "granted_at": None,
                    "expires_at": None,
                    "remaining_seconds": 0,
                    "history_period": None,
                    "records_count": 0,
                    "last_diagnosis": None,
                    "last_treated_at": None,
                }
            return patient_map[key]

        # 1. Load active and expired consent grants for this doctor
        if "doctor_patient_access" in tables:
            grants = _fetch_dicts(
                conn,
                "SELECT * FROM doctor_patient_access WHERE UPPER(doctor_id) = UPPER(?)",
                (target_doc_id,),
            )
            for g in grants:
                pid = str(g.get("patient_id") or "").strip().upper()
                if not pid:
                    continue
                entry = _ensure(pid)
                exp_dt = _parse_dt(g.get("expires_at"))
                grant_dt = _parse_dt(g.get("granted_at"))
                prev_exp = _parse_dt(entry.get("expires_at"))

                if prev_exp is None or (exp_dt and exp_dt > prev_exp):
                    entry["granted_at"] = g.get("granted_at")
                    entry["expires_at"] = g.get("expires_at")
                    entry["history_period"] = g.get("history_period")
                    if exp_dt and exp_dt > now_utc:
                        entry["is_active"] = True
                        entry["status"] = "active"
                        entry["remaining_seconds"] = max(0, int((exp_dt - now_utc).total_seconds()))
                    else:
                        if not entry["is_active"]:
                            entry["status"] = "treated"
                            entry["remaining_seconds"] = 0

                if grant_dt:
                    prev_last = _parse_dt(entry.get("last_treated_at"))
                    if prev_last is None or grant_dt > prev_last:
                        entry["last_treated_at"] = g.get("granted_at")

        # 2. Load clinical history from every table linking doctor_id and patient_id
        for tbl in sorted(tables):
            if tbl in ("doctor_patient_access", "sqlite_sequence"):
                continue
            tcols = [c[1] for c in conn.execute(f"PRAGMA table_info({tbl})").fetchall()]
            if "doctor_id" not in tcols or "patient_id" not in tcols:
                continue
            rows = _fetch_dicts(
                conn,
                f"SELECT * FROM {tbl} WHERE UPPER(doctor_id) = UPPER(?)",
                (target_doc_id,),
            )
            for r in rows:
                pid = str(r.get("patient_id") or "").strip().upper()
                if not pid:
                    continue
                entry = _ensure(pid)
                entry["records_count"] += 1
                diag = (
                    r.get("diagnosis")
                    or r.get("title")
                    or r.get("condition")
                    or r.get("chief_complaint")
                    or r.get("notes")
                    or r.get("summary")
                )
                ts = (
                    r.get("created_at")
                    or r.get("visit_date")
                    or r.get("recorded_at")
                    or r.get("updated_at")
                    or r.get("date")
                )
                ts_dt = _parse_dt(ts)
                prev_dt = _parse_dt(entry.get("last_treated_at"))
                if ts_dt and (prev_dt is None or ts_dt >= prev_dt):
                    entry["last_treated_at"] = ts
                    if diag:
                        entry["last_diagnosis"] = str(diag)[:160]
                elif diag and not entry["last_diagnosis"]:
                    entry["last_diagnosis"] = str(diag)[:160]

        # 3. Enrich with patient profile details
        if patient_map and "patients" in tables:
            pcols = [c[1] for c in conn.execute("PRAGMA table_info(patients)").fetchall()]
            id_col = "patient_id" if "patient_id" in pcols else ("id" if "id" in pcols else None)
            if id_col:
                placeholders = ", ".join(["?"] * len(patient_map))
                prows = _fetch_dicts(
                    conn,
                    f"SELECT * FROM patients WHERE UPPER({id_col}) IN ({placeholders})",
                    tuple(patient_map.keys()),
                )
                for pr in prows:
                    pid = str(pr.get(id_col) or "").strip().upper()
                    if pid in patient_map:
                        e = patient_map[pid]
                        e["name"] = pr.get("name") or pr.get("full_name") or e["name"]
                        e["age"] = pr.get("age")
                        e["gender"] = pr.get("gender") or pr.get("sex")
                        e["blood_group"] = pr.get("blood_group") or pr.get("blood_type")
                        e["phone"] = pr.get("phone") or pr.get("contact")

        all_patients = list(patient_map.values())
        all_patients.sort(
            key=lambda x: (
                0 if x["is_active"] else 1,
                -(_parse_dt(x.get("last_treated_at") or x.get("granted_at")) or _dt.min.replace(tzinfo=_tz.utc)).timestamp(),
                x["patient_id"],
            )
        )
        active_list = [p for p in all_patients if p["is_active"]]
        treated_list = [p for p in all_patients if not p["is_active"]]

        return {
            "doctor_id": target_doc_id,
            "summary": {
                "total": len(all_patients),
                "active": len(active_list),
                "already_treated": len(treated_list),
            },
            "active_patients": active_list,
            "treated_patients": treated_list,
            "patients": all_patients,
        }
    finally:
        conn.close()


def _ensure_patient_bio_columns():
    conn = get_db()
    try:
        cols = {row["name"] for row in conn.execute("PRAGMA table_info(patients)").fetchall()}
        for col in ("blood_group", "gender", "sex"):
            if col not in cols:
                conn.execute(f"ALTER TABLE patients ADD COLUMN {col} TEXT DEFAULT ''")
        conn.commit()
    finally:
        conn.close()

_ensure_patient_bio_columns()
