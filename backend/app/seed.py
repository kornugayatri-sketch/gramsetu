"""Realistic, clearly labeled demo seed data for GRAM SETU hackathon showcase."""

from datetime import date, datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.models import (
    Announcement,
    Assignment,
    CitizenVerification,
    CompensationRecord,
    CompensationVerification,
    Complaint,
    ComplaintCluster,
    ComplaintUpdate,
    FarmerObjection,
    GramSabhaReport,
    LandAcquisitionProject,
    LandRecord,
    Notification,
    Role,
    Scheme,
    User,
    Village,
)
from app.services.ai_service import generate_gram_sabha_report_data
from app.services.clustering_service import assign_complaint_to_cluster, recompute_cluster_stats


def seed_database(db: Session) -> None:
    """Idempotently populate demo database if empty."""
    if db.query(Role).count() > 0:
        return

    now = datetime.now(timezone.utc)

    # 1. Roles
    role_citizen = Role(name="citizen", display_name_en="Citizen / Farmer", display_name_te="పౌరుడు / రైతు", description="Rural resident or farmer")
    role_officer = Role(name="officer", display_name_en="Panchayat Officer", display_name_te="పంచాయతీ అధికారి", description="Grievance and land record officer")
    role_admin = Role(name="admin", display_name_en="Village Administrator", display_name_te="గ్రామ పరిపాలనాధికారి", description="Sarpanch / Village analytics administrator")
    db.add_all([role_citizen, role_officer, role_admin])
    db.flush()

    # 2. Demo Village (Kondapur Gram Panchayat, Suryapet — clearly flagged demo)
    village = Village(
        code="GP-SRY-KDP-DEMO",
        name_en="Kondapur Gram Panchayat (Demo)",
        name_te="కొండాపూర్ గ్రామ పంచాయతీ (డెమో)",
        mandal="Suryapet",
        district="Suryapet",
        state="Telangana",
        total_wards=8,
        population=4680,
        center_lat=17.1372,
        center_lng=79.6248,
        is_demo_data=True,
    )
    db.add(village)
    db.flush()

    # 3. Demo Users (password: demo1234)
    pw_hash = hash_password("demo1234")
    citizen1 = User(
        full_name="Ramesh Naik (Demo Farmer)",
        phone="9000000001",
        email="ramesh.demo@gramsetu.local",
        password_hash=pw_hash,
        role_id=role_citizen.id,
        village_id=village.id,
        ward_number=3,
        preferred_language="te",
        voice_call_consent=True,
        sms_consent=True,
        whatsapp_consent=False,
        is_demo_account=True,
    )
    citizen2 = User(
        full_name="Lakshmi Devi (Demo Citizen)",
        phone="9000000004",
        email="lakshmi.demo@gramsetu.local",
        password_hash=pw_hash,
        role_id=role_citizen.id,
        village_id=village.id,
        ward_number=5,
        preferred_language="te",
        voice_call_consent=True,
        sms_consent=True,
        is_demo_account=False,
    )
    citizen3 = User(
        full_name="Venkat Reddy (Demo Farmer)",
        phone="9000000005",
        email="venkat.demo@gramsetu.local",
        password_hash=pw_hash,
        role_id=role_citizen.id,
        village_id=village.id,
        ward_number=2,
        preferred_language="te",
        voice_call_consent=False,
        sms_consent=True,
        is_demo_account=False,
    )
    officer = User(
        full_name="Srinivas Rao (Panchayat Officer)",
        phone="9000000002",
        email="officer.demo@gramsetu.local",
        password_hash=pw_hash,
        role_id=role_officer.id,
        village_id=village.id,
        ward_number=1,
        preferred_language="en",
        voice_call_consent=True,
        sms_consent=True,
        is_demo_account=True,
    )
    admin = User(
        full_name="Padma Kumari (Village Admin)",
        phone="9000000003",
        email="admin.demo@gramsetu.local",
        password_hash=pw_hash,
        role_id=role_admin.id,
        village_id=village.id,
        ward_number=1,
        preferred_language="en",
        voice_call_consent=True,
        sms_consent=True,
        is_demo_account=True,
    )
    db.add_all([citizen1, citizen2, citizen3, officer, admin])
    db.flush()

    # 4. Flagship Cluster: 35 Drinking Water Complaints in Ward 3 (preserving EVERY individual complaint)
    water_cluster = ComplaintCluster(
        cluster_code="CLU-03-WAT-001",
        village_id=village.id,
        title_en="Ward 3 Drinking Water Supply Disruption near Main Tank",
        title_te="వార్డు 3 మెయిన్ ట్యాంక్ వద్ద త్రాగునీటి సరఫరా అంతరాయం",
        summary_en="35 residents reported zero or low-pressure drinking water supply for 3+ days along the Main Overhead Tank pipeline.",
        summary_te="మెయిన్ ట్యాంక్ పైప్ లైన్ వెంట 3 రోజులుగా త్రాగునీరు రావడం లేదని 35 మంది పౌరులు ఫిర్యాదు చేశారు.",
        category="water",
        ward_number=3,
        landmark="Main Overhead Water Tank, Ward 3",
        latitude=17.1384,
        longitude=79.6261,
        complaint_count=0,
        priority_score=0.0,
        severity="critical",
        status="recurring",
        first_reported_at=now - timedelta(days=5),
        last_reported_at=now - timedelta(hours=3),
        ai_generated=True,
    )
    db.add(water_cluster)
    db.flush()

    water_msgs = [
        ("మా వీధిలో మూడు రోజులుగా నీళ్లు రావడం లేదు.", "Main Overhead Tank Lane"),
        ("Drinking water tap completely dry since Monday morning.", "Near Anganwadi Center"),
        ("నల్లా నీళ్లు అస్సలు రావడం లేదు, పిల్లలు ఇబ్బంది పడుతున్నారు.", "Temple Street Ward 3"),
        ("Very low water pressure in Ward 3 east pipeline.", "East Pipeline Junction"),
        ("3 days no water supply near Ramesh shop lane.", "Main Tank Road"),
    ]
    for i in range(1, 36):
        msg_text, lm = water_msgs[(i - 1) % len(water_msgs)]
        owner = citizen1 if i in {1, 2, 3, 4} else (citizen2 if i % 2 == 0 else citizen3)
        status_val = "registered"
        if i == 2:
            status_val = "resolved_pending_verification"
        elif i == 3:
            status_val = "disputed"
        elif i <= 10:
            status_val = "in_progress"
        elif i <= 15:
            status_val = "assigned"

        days_ago = max(0, 5 - (i % 5))
        c = Complaint(
            tracking_id=f"GS-20261201-W{i:03d}",
            citizen_id=owner.id,
            village_id=village.id,
            cluster_id=water_cluster.id,
            category="water",
            title=f"Drinking water shortage — Ward 3 (Report #{i})",
            description=f"{msg_text} (House lane #{i}, demo citizen report).",
            language="mixed" if i % 3 == 0 else ("te" if i % 2 == 1 else "en"),
            ward_number=3,
            landmark=lm,
            latitude=17.1384 + ((i % 7) - 3) * 0.00028,
            longitude=79.6261 + (((i // 7) % 5) - 2) * 0.00032,
            priority="urgent" if i <= 12 else "high",
            status=status_val,
            source_channel="voice" if i % 2 == 1 else "web",
            ai_category_confidence=0.92,
            ai_summary="Drinking water disruption near Main Overhead Tank in Ward 3.",
            due_date=now + timedelta(days=2) if i > 10 else now - timedelta(days=1),
            officer_resolved_at=(now - timedelta(hours=18)) if status_val in {"resolved_pending_verification", "disputed"} else None,
            is_demo_data=True,
            created_at=now - timedelta(days=days_ago, hours=i % 12),
        )
        db.add(c)
        db.flush()
        db.add(ComplaintUpdate(
            complaint_id=c.id, actor_id=owner.id, actor_role="citizen",
            old_status=None, new_status="registered",
            remark="Reported via GRAM SETU demo platform.", created_at=c.created_at,
        ))
        if status_val in {"assigned", "in_progress", "resolved_pending_verification", "disputed"}:
            db.add(Assignment(
                complaint_id=c.id, officer_id=officer.id, staff_name="M. Krishna (Lineman)",
                department="Rural Water Supply", notes="Valve and feeder line inspection scheduled.",
            ))
        if status_val == "disputed":
            db.add(CitizenVerification(
                complaint_id=c.id, citizen_id=owner.id, channel="voice_agent",
                response="no_unresolved", feedback="Water still did not come in our street tap after valve repair.",
                verified_at=now - timedelta(hours=6),
            ))

    recompute_cluster_stats(db, water_cluster)

    # 5. Additional realistic complaints across categories, wards, and past months (for trends & predictions)
    extra_specs = [
        # (cat, ward, title, desc, lm, lat, lng, status, days_ago, owner)
        ("drainage", 5, "Drainage overflow near ZP High School", "కాలువ మురుగు నీరు రోడ్డుపైకి వస్తోంది, దోమలు ఎక్కువగా ఉన్నాయి.", "ZP High School Gate", 17.1355, 79.6228, "in_progress", 4, citizen2),
        ("drainage", 5, "Blocked culvert causing bad smell", "Open drain clogged with plastic waste near school bus stop.", "ZP School Bus Stop", 17.1357, 79.6231, "registered", 3, citizen2),
        ("drainage", 5, "Dirty water stagnating near Ration Shop", "రేషన్ షాప్ ముందు మురుగు నీరు నిలిచిపోతోంది.", "Ration Shop Ward 5", 17.1352, 79.6225, "resolved_pending_verification", 6, citizen1),
        ("drainage", 5, "Recurring drainage choke after rain", "Rainwater mixes with sewer water every week.", "School Colony Lane 2", 17.1354, 79.6229, "disputed", 22, citizen2),
        ("drainage", 5, "Broken drain slab unsafe for children", "Drain slab cracked on school walkway.", "ZP High School Gate", 17.1356, 79.6227, "citizen_confirmed", 45, citizen3),
        ("drainage", 5, "Overflowing gutter near clinic", "Stagnant drain water outside primary health sub-center.", "Health Sub-Center", 17.1358, 79.6233, "citizen_confirmed", 72, citizen2),

        ("roads", 2, "Deep potholes on Milk Dairy Approach Road", "పాల డెయిరీ రోడ్డులో పెద్ద గుంతలు పడ్డాయి, బైకులు పడిపోతున్నాయి.", "Milk Collection Center", 17.1394, 79.6216, "assigned", 8, citizen3),
        ("roads", 2, "Tractor access road eroded", "Farm-to-market mud road washed out near culvert.", "Canal Bridge Ward 2", 17.1398, 79.6212, "registered", 12, citizen3),
        ("roads", 2, "Pothole repair incomplete after gravel fill", "Gravel washed away within 5 days.", "Milk Collection Center", 17.1393, 79.6219, "reopened", 35, citizen1),
        ("roads", 2, "Damaged culvert edge on Ward 2 road", "Culvert side wall broken, risky at night.", "Canal Bridge Ward 2", 17.1396, 79.6214, "citizen_confirmed", 62, citizen3),
        ("roads", 4, "Speed breaker damaged near temple", "Cracked cement speed breaker causing bike skids.", "Hanuman Temple Cross", 17.1369, 79.6272, "citizen_confirmed", 90, citizen1),

        ("streetlight", 6, "Six streetlights not working on Station Road", "రాత్రిపూట వీధి దీపాలు వెలగడం లేదు, చీకటిగా ఉంది.", "Old Bus Stand", 17.1342, 79.6264, "in_progress", 5, citizen1),
        ("streetlight", 6, "LED pole blinking near Panchayat Office", "Pole #14 streetlight flickering continuously.", "Panchayat Office Road", 17.1345, 79.6268, "resolved_pending_verification", 9, citizen2),
        ("streetlight", 6, "No light on women SHG building lane", "Dark street corner after 6:30 PM.", "SHG Building Ward 6", 17.1340, 79.6261, "registered", 28, citizen2),
        ("streetlight", 6, "Timer switch fault on Ward 6 feeder", "Streetlights stay off during evening hours.", "Old Bus Stand", 17.1344, 79.6265, "citizen_confirmed", 55, citizen3),

        ("sanitation", 7, "Irregular garbage tractor pickup", "చెత్త బండి నాలుగు రోజులుగా రావడం లేదు.", "Market Yard East", 17.1362, 79.6285, "assigned", 7, citizen2),
        ("sanitation", 7, "Overflowing community dustbin", "Waste bin full near vegetable stalls.", "Vegetable Market", 17.1365, 79.6288, "citizen_confirmed", 38, citizen1),
        ("sanitation", 1, "Public toilet water tap broken", "Community toilet near bus stop lacks running water.", "Main Bus Stop", 17.1376, 79.6242, "citizen_confirmed", 80, citizen3),
        ("pension_welfare", 8, "Old age pension delay inquiry", "మా తాతగారికి రెండు నెలలుగా పెన్షన్ రాలేదు.", "Ward 8 Colony", 17.1331, 79.6238, "in_progress", 14, citizen1),
        ("land", 4, "Survey boundary marker missing on Sy 112", "సర్వే నంబర్ 112 వద్ద సరిహద్దు రాళ్లు కనిపించడం లేదు.", "East Canal Fields", 17.1408, 79.6281, "assigned", 18, citizen1),
    ]

    for idx, (cat, ward, title, desc, lm, lat, lng, st, days_ago, owner) in enumerate(extra_specs, start=1):
        created = now - timedelta(days=days_ago)
        c = Complaint(
            tracking_id=f"GS-202611{days_ago:02d}-E{idx:03d}",
            citizen_id=owner.id,
            village_id=village.id,
            category=cat,
            title=title,
            description=desc,
            language="mixed" if idx % 2 == 0 else "te",
            ward_number=ward,
            landmark=lm,
            latitude=lat,
            longitude=lng,
            priority="high" if st in {"disputed", "reopened"} else "medium",
            status=st,
            source_channel="voice" if idx % 3 == 0 else "web",
            ai_category_confidence=0.87,
            ai_summary=title,
            due_date=created + timedelta(days=10),
            officer_resolved_at=(created + timedelta(days=3)) if st in {"citizen_confirmed", "resolved_pending_verification", "disputed"} else None,
            citizen_verified_at=(created + timedelta(days=4)) if st in {"citizen_confirmed", "disputed"} else None,
            is_demo_data=True,
            created_at=created,
        )
        db.add(c)
        db.flush()
        assign_complaint_to_cluster(db, c)
        db.add(ComplaintUpdate(complaint_id=c.id, actor_id=owner.id, actor_role="citizen", new_status="registered", remark="Registered (Demo Data).", created_at=created))
        if st == "citizen_confirmed":
            db.add(CitizenVerification(complaint_id=c.id, citizen_id=owner.id, channel="web", response="yes_resolved", feedback="Work verified on ground.", verified_at=c.citizen_verified_at))
        elif st == "disputed":
            db.add(CitizenVerification(complaint_id=c.id, citizen_id=owner.id, channel="voice_agent", response="no_unresolved", feedback="Issue returned after first rain.", verified_at=c.citizen_verified_at))

    # 6. Land Acquisition Projects (Clearly Demo Data)
    proj1 = LandAcquisitionProject(
        project_code="LA-DEMO-2026-01",
        title_en="Suryapet–Kondapur Rural Bypass Road Widening (Demo)",
        title_te="సూర్యాపేట–కొండాపూర్ రూరల్ బైపాస్ రోడ్డు విస్తరణ (డెమో)",
        department="State Roads & Buildings Department (Demo Notice)",
        description_en="Illustrative demonstration notice for a 2-lane bypass corridor affecting agricultural parcels east of Kondapur village.",
        description_te="కొండాపూర్ గ్రామానికి తూర్పు వైపు ఉన్న వ్యవసాయ భూములను ప్రభావితం చేసే డెమో రోడ్డు విస్తరణ నోటీసు.",
        affected_villages=["Kondapur (Demo)", "Kesaram (Demo)"],
        notification_number="DEMO-LA/SRY/2026/104",
        notification_date=date(2026, 11, 10),
        public_hearing_date=date(2027, 1, 18),
        public_hearing_venue="Kondapur Gram Panchayat Community Hall",
        objection_deadline=date(2027, 1, 28),
        status="hearing_scheduled",
        total_area_acres=24.5,
        official_base_rate_per_acre=1200000.0,  # Demo reference rate clearly labeled
        rate_source_reference="DEMO SAMPLE RATE ONLY — verify actual SRO Market Value / District Gazette before relying",
        rate_verified=False,
        solatium_multiplier=1.0,
        boundary_coords=[[17.1418, 79.6272], [17.1424, 79.6312], [17.1394, 79.6318], [17.1391, 79.6279]],
        is_demo_data=True,
    )
    proj2 = LandAcquisitionProject(
        project_code="LA-DEMO-2026-02",
        title_en="Minor Irrigation Feeder Canal Reinforcement (Demo)",
        title_te="చిన్న నీటిపారుదల ఫీడర్ కాలువ బలోపేతం (డెమో)",
        department="Irrigation & CAD Department (Demo Notice)",
        description_en="Demonstration project covering buffer strips along the northern feeder canal. No verified official base rate loaded yet.",
        description_te="ఉత్తర ఫీడర్ కాలువ వెంబడి భూ సేకరణ డెమో ప్రకటన. ధృవీకరించబడిన రేటు ఇంకా నమోదు కాలేదు.",
        affected_villages=["Kondapur (Demo)"],
        notification_number="DEMO-LA/IRR/2026/048",
        notification_date=date(2026, 10, 22),
        public_hearing_date=date(2027, 1, 9),
        public_hearing_venue="Mandal Praja Parishad Office, Suryapet",
        objection_deadline=date(2027, 1, 15),
        status="notification_issued",
        total_area_acres=8.2,
        official_base_rate_per_acre=None,  # Intentionally blank to prove simulator never invents rates!
        rate_source_reference=None,
        rate_verified=False,
        solatium_multiplier=1.0,
        boundary_coords=[[17.1412, 79.6202], [17.1419, 79.6238], [17.1404, 79.6241], [17.1398, 79.6205]],
        is_demo_data=True,
    )
    db.add_all([proj1, proj2])
    db.flush()

    # 7. Demo Land Records
    lr1 = LandRecord(project_id=proj1.id, village_id=village.id, survey_number="112/A (DEMO)", owner_user_id=citizen1.id, land_category="agricultural_wet", area_acres=1.75, is_survey_verified=True, verified_valuation_inr=2100000.0, acquisition_stage="hearing_scheduled", latitude=17.1406, longitude=79.6290, is_demo_data=True)
    lr2 = LandRecord(project_id=proj1.id, village_id=village.id, survey_number="114/B (DEMO)", owner_user_id=citizen3.id, land_category="agricultural_dry", area_acres=2.10, is_survey_verified=False, verified_valuation_inr=None, acquisition_stage="notified", latitude=17.1411, longitude=79.6301, is_demo_data=True)
    lr3 = LandRecord(project_id=proj2.id, village_id=village.id, survey_number="78/C (DEMO)", owner_user_id=citizen1.id, land_category="agricultural_wet", area_acres=0.90, is_survey_verified=True, verified_valuation_inr=None, acquisition_stage="notified", latitude=17.1409, longitude=79.6221, is_demo_data=True)
    db.add_all([lr1, lr2, lr3])

    # 8. Farmer Objections across all issue groups
    objections = [
        FarmerObjection(objection_code="OBJ-DEMO-001", project_id=proj1.id, farmer_id=citizen1.id, survey_number="112/A (DEMO)", issue_group="valuation_dispute", summary="Irrigated crop land valued as dry land", details="మా భూమికి బోరు నీటి సదుపాయం ఉన్నా మెట్ట భూమిగా మదింపు చేశారు. దయచేసి పునఃసమీక్షించండి.", language="te", source_channel="voice", status="under_review", officer_notes="Referred to revenue surveyor for field check.", is_demo_data=True),
        FarmerObjection(objection_code="OBJ-DEMO-002", project_id=proj1.id, farmer_id=citizen3.id, survey_number="114/B (DEMO)", issue_group="access_road", summary="Remaining farmland loses tractor access", details="Bypass alignment splits survey 114/B leaving 0.8 acre without a cart track.", language="en", source_channel="web", status="hearing_listed", officer_notes="Added to Jan 18 public hearing agenda.", is_demo_data=True),
        FarmerObjection(objection_code="OBJ-DEMO-003", project_id=proj1.id, farmer_id=citizen2.id, survey_number="115/A (DEMO)", issue_group="compensation_concerns", summary="Delay in solatium breakdown disclosure", details="Requested written breakdown before agreeing to award amount.", language="en", source_channel="web", status="submitted", is_demo_data=True),
        FarmerObjection(objection_code="OBJ-DEMO-004", project_id=proj2.id, farmer_id=citizen1.id, survey_number="78/C (DEMO)", issue_group="missing_notification", summary="Did not receive Telugu individual notice", details="మాకు తెలుగులో వ్యక్తిగత నోటీసు అందలేదు. గ్రామ సభ ద్వారా మాత్రమే తెలిసింది.", language="te", source_channel="voice", status="under_review", is_demo_data=True),
        FarmerObjection(objection_code="OBJ-DEMO-005", project_id=proj1.id, farmer_id=citizen3.id, survey_number="116/D (DEMO)", issue_group="livelihood_impact", summary="Primary family livelihood depends on mango trees", details="18 mature mango trees stand inside the proposed widening corridor.", language="en", source_channel="web", status="submitted", is_demo_data=True),
        FarmerObjection(objection_code="OBJ-DEMO-006", project_id=proj1.id, farmer_id=citizen2.id, survey_number="112/C (DEMO)", issue_group="survey_discrepancy", summary="Extent mismatch between notice and pattadar passbook", details="Notice lists 0.65 acre instead of 0.82 acre on passbook.", language="mixed", source_channel="web", status="officer_responded", officer_notes="Re-survey scheduled with mandal surveyor.", is_demo_data=True),
    ]
    db.add_all(objections)

    # 9. Compensation Records (demonstrating strictly separated Officer vs Citizen Verification!)
    comp1 = CompensationRecord(
        compensation_code="CMP-DEMO-101", project_id=proj1.id, farmer_id=citizen1.id,
        survey_number="112/A (DEMO)", area_acres=1.75, assessed_amount_inr=2100000.0,
        recorded_paid_amount_inr=1500000.0, payment_date=date(2026, 12, 12), payment_reference="DEMO-TXN-88412",
        officer_status="partial_paid", citizen_verification_status="awaiting_verification",
        rate_source_note="Demo sample record — awaiting citizen voice/app confirmation.", is_demo_data=True,
    )
    comp2 = CompensationRecord(
        compensation_code="CMP-DEMO-102", project_id=proj1.id, farmer_id=citizen1.id,
        survey_number="113/A (DEMO)", area_acres=0.60, assessed_amount_inr=720000.0,
        recorded_paid_amount_inr=720000.0, payment_date=date(2026, 12, 5), payment_reference="DEMO-TXN-77201",
        officer_status="marked_paid", citizen_verification_status="disputed",
        rate_source_note="Officer marked paid; citizen disputed amount received.", is_demo_data=True,
    )
    comp3 = CompensationRecord(
        compensation_code="CMP-DEMO-103", project_id=proj1.id, farmer_id=citizen3.id,
        survey_number="110/B (DEMO)", area_acres=1.00, assessed_amount_inr=1200000.0,
        recorded_paid_amount_inr=1200000.0, payment_date=date(2026, 11, 28), payment_reference="DEMO-TXN-65109",
        officer_status="marked_paid", citizen_verification_status="citizen_confirmed",
        rate_source_note="Demo record confirmed by beneficiary.", is_demo_data=True,
    )
    db.add_all([comp1, comp2, comp3])
    db.flush()

    db.add(CompensationVerification(
        compensation_id=comp2.id, citizen_id=citizen1.id, channel="voice_agent",
        response="disputed_amount", claimed_amount_inr=590000.0,
        notes="Only ₹5,90,000 credited to bank account instead of ₹7,20,000 recorded.",
    ))
    db.add(CompensationVerification(
        compensation_id=comp3.id, citizen_id=citizen3.id, channel="web",
        response="confirmed_received", claimed_amount_inr=1200000.0,
        notes="Received full amount in bank account.",
    ))

    # 10. Verified-style Government Schemes (with real official URLs, no fabricated guarantees)
    schemes = [
        Scheme(
            code="PM-KISAN", name_en="PM-KISAN Samman Nidhi", name_te="పీఎం-కిసాన్ సమ్మాన్ నిధి",
            category="agriculture", level="Central",
            summary_en="Income support scheme providing eligible landholding farmer families financial assistance in installments.",
            summary_te="అర్హులైన భూమి కలిగిన రైతు కుటుంబాలకు వాయిదాల రూపంలో ఆర్థిక సహాయం అందించే కేంద్ర పథకం.",
            eligibility_en="Small/marginal landholding farmer families subject to official exclusion criteria. Check portal for individual eligibility.",
            eligibility_te="అధికారిక నిబంధనల ప్రకారం అర్హులైన భూమి కలిగిన రైతు కుటుంబాలు. పోర్టల్‌లో అర్హత తనిఖీ చేసుకోండి.",
            required_documents=["Aadhaar Card", "Landholding Records (RoR / Passbook)", "Bank Account Details", "Mobile Number"],
            application_process_en="Apply or verify e-KYC via the official PM-KISAN portal or local CSC / MeeSeva center.",
            application_process_te="అధికారిక PM-KISAN పోర్టల్ లేదా మీ-సేవ / CSC కేంద్రంలో దరఖాస్తు / e-KYC చేసుకోండి.",
            deadline_note="e-KYC required before installment cycles — check official portal.",
            official_source_url="https://pmkisan.gov.in", official_source_name="PM-KISAN Official Portal",
            last_verified_date=date(2026, 12, 1), is_demo_data=True,
        ),
        Scheme(
            code="PMFBY", name_en="Pradhan Mantri Fasal Bima Yojana (Crop Insurance)", name_te="ప్రధాన మంత్రి ఫసల్ బీమా యోజన (పంట బీమా)",
            category="agriculture", level="Central",
            summary_en="Crop insurance coverage against non-preventable natural risks from pre-sowing to post-harvest.",
            summary_te="విపత్తుల వల్ల పంట నష్టపోయిన రైతులకు రక్షణ కల్పించే పంట బీమా పథకం.",
            eligibility_en="All farmers growing notified crops in notified areas (loanee and non-loanee).",
            eligibility_te="నోటిఫైడ్ ప్రాంతాల్లో పంటలు సాగు చేసే రైతులందరూ.",
            required_documents=["Aadhaar Card", "Bank Passbook", "Sowing Certificate / Land Record"],
            application_process_en="Enroll through bank branch, CSC center, or PMFBY portal before seasonal cut-off dates.",
            application_process_te="బ్యాంకు శాఖ, CSC కేంద్రం లేదా PMFBY పోర్టల్ ద్వారా సీజన్ గడువు లోపు నమోదు చేసుకోండి.",
            deadline_note="Seasonal Rabi / Kharif cut-off dates apply (verify portal).",
            official_source_url="https://pmfby.gov.in", official_source_name="PMFBY Official Portal",
            last_verified_date=date(2026, 12, 1), is_demo_data=True,
        ),
        Scheme(
            code="JJM", name_en="Jal Jeevan Mission (Har Ghar Jal)", name_te="జల్ జీవన్ మిషన్ (ప్రతి ఇంటికి నీరు)",
            category="water", level="Central",
            summary_en="Program aimed at providing safe and adequate drinking water through functional household tap connections in rural areas.",
            summary_te="గ్రామీణ ప్రాంతాల్లో ప్రతి ఇంటికి నల్లా ద్వారా శుద్ధి చేసిన త్రాగునీరు అందించే పథకం.",
            eligibility_en="Rural households covered under the village action plan implemented by the Gram Panchayat.",
            eligibility_te="గ్రామ పంచాయతీ కార్యాచరణ ప్రణాళిక కింద ఉన్న గ్రామీణ కుటుంబాలు.",
            required_documents=["Household Address Proof", "Gram Panchayat Registration"],
            application_process_en="Coordinate with the Gram Panchayat / Village Water & Sanitation Committee (VWSC).",
            application_process_te="గ్రామ పంచాయతీ / గ్రామ నీటి మరియు పారిశుధ్య కమిటీని సంప్రదించండి.",
            deadline_note="Ongoing infrastructure rollout.",
            official_source_url="https://jaljeevanmission.gov.in", official_source_name="Jal Jeevan Mission Portal",
            last_verified_date=date(2026, 12, 1), is_demo_data=True,
        ),
        Scheme(
            code="MGNREGA", name_en="Mahatma Gandhi NREGA", name_te="మహాత్మా గాంధీ జాతీయ గ్రామీణ ఉపాధి హామీ పథకం",
            category="livelihood", level="Central",
            summary_en="Provides guaranteed wage employment for rural households volunteering for unskilled manual work.",
            summary_te="గ్రామీణ కుటుంబాలకు నైపుణ్యం లేని పనుల ద్వారా వేతన ఉపాధి కల్పించే పథకం.",
            eligibility_en="Adult members of any rural household willing to do unskilled manual work.",
            eligibility_te="గ్రామీణ ప్రాంతంలో పని చేయడానికి సిద్ధంగా ఉన్న వయోజనులు.",
            required_documents=["Job Card Application", "Aadhaar Card", "Bank / Post Office Account", "Photograph"],
            application_process_en="Apply at the Gram Panchayat office for a Job Card and submit work demand slip.",
            application_process_te="గ్రామ పంచాయతీ కార్యాలయంలో జాబ్ కార్డు కోసం దరఖాస్తు చేయండి.",
            deadline_note="Open year-round.",
            official_source_url="https://nrega.nic.in", official_source_name="MGNREGA Official Portal",
            last_verified_date=date(2026, 12, 1), is_demo_data=True,
        ),
        Scheme(
            code="PMAY-G", name_en="Pradhan Mantri Awaas Yojana – Gramin", name_te="ప్రధాన మంత్రి ఆవాస్ యోజన – గ్రామీణ",
            category="housing", level="Central",
            summary_en="Financial assistance for eligible rural households to construct pucca houses with basic amenities.",
            summary_te="అర్హులైన గ్రామీణ కుటుంబాలకు పక్కా ఇళ్ల నిర్మాణానికి ఆర్థిక సహాయం.",
            eligibility_en="Beneficiaries identified via SECC / Awaas+ survey and verified by the Gram Sabha.",
            eligibility_te="గ్రామ సభ ద్వారా ధృవీకరించబడిన SECC / Awaas+ జాబితాలోని కుటుంబాలు.",
            required_documents=["Aadhaar Card", "Job Card", "Bank Account", "Consent Form"],
            application_process_en="Selection happens through verified Gram Sabha lists; inquire at Panchayat office.",
            application_process_te="గ్రామ సభ ధృవీకరణ జాబితా ద్వారా ఎంపిక; పంచాయతీ కార్యాలయంలో సంప్రదించండి.",
            deadline_note="Verify active survey windows with Gram Panchayat.",
            official_source_url="https://pmayg.nic.in", official_source_name="PMAY-G Official Portal",
            last_verified_date=date(2026, 12, 1), is_demo_data=True,
        ),
    ]
    db.add_all(schemes)

    # 11. Village Announcements
    anns = [
        Announcement(
            village_id=village.id, category="gram_sabha",
            title_en="Monthly Gram Sabha Meeting — January 2027",
            title_te="నెలవారీ గ్రామ సభ సమావేశం — జనవరి 2027",
            body_en="Residents are invited to attend the Gram Sabha at the Community Hall on Jan 10, 2027 at 10:00 AM. Agenda includes Ward 3 water supply and Ward 5 drainage priorities.",
            body_te="జనవరి 10, 2027 ఉదయం 10:00 గంటలకు కమ్యూనిటీ హాల్‌లో గ్రామ సభ జరుగును. వార్డు 3 త్రాగునీరు మరియు వార్డు 5 డ్రైనేజీపై చర్చ ఉంటుంది.",
            event_date=date(2027, 1, 10), priority="important", published_by_id=admin.id, is_demo_data=True,
        ),
        Announcement(
            village_id=village.id, category="public_hearing",
            title_en="Land Acquisition Public Hearing — Rural Bypass Road (Demo)",
            title_te="భూ సేకరణ ప్రజా విచారణ — రూరల్ బైపాస్ రోడ్డు (డెమో)",
            body_en="Affected farmers for survey numbers east of Kondapur may present objections at the Community Hall on Jan 18, 2027. Written objection deadline is Jan 28, 2027.",
            body_te="కొండాపూర్ తూర్పు సర్వే నంబర్ల రైతులు జనవరి 18, 2027 న ప్రజా విచారణలో అభ్యంతరాలు తెలియజేయవచ్చు. గడువు: జనవరి 28, 2027.",
            event_date=date(2027, 1, 18), priority="urgent", published_by_id=officer.id, is_demo_data=True,
        ),
        Announcement(
            village_id=village.id, category="scheme_deadline",
            title_en="PM-KISAN e-KYC Reminder",
            title_te="పీఎం-కిసాన్ e-KYC గడువు సూచన",
            body_en="Farmers are advised to verify their e-KYC status on pmkisan.gov.in or at the village MeeSeva center.",
            body_te="రైతులు pmkisan.gov.in లో లేదా గ్రామ మీ-సేవ కేంద్రంలో e-KYC స్థితిని తనిఖీ చేసుకోండి.",
            event_date=date(2027, 1, 31), priority="normal", published_by_id=officer.id, is_demo_data=True,
        ),
    ]
    db.add_all(anns)

    # 12. Citizen Notifications (honest delivery statuses!)
    notifs = [
        Notification(
            user_id=citizen1.id, category="complaint_verification",
            title_en="Verify Resolution: GS-20261201-W002",
            title_te="పరిష్కారాన్ని ధృవీకరించండి: GS-20261201-W002",
            message_en="Officer marked Ward 3 water supply complaint as resolved. Please confirm whether water is flowing now.",
            message_te="వార్డు 3 నీటి సమస్య పరిష్కారమైనట్లు అధికారి నమోదు చేశారు. ఇప్పుడు నీళ్లు వస్తున్నాయో లేదో నిర్ధారించండి.",
            channel="voice_call", delivery_status="awaiting_provider", is_read=False,
            related_entity_type="complaint", related_entity_id=2,
        ),
        Notification(
            user_id=citizen1.id, category="compensation_verification",
            title_en="Confirm Compensation Receipt: CMP-DEMO-101",
            title_te="పరిహారం అందినట్లు నిర్ధారించండి: CMP-DEMO-101",
            message_en="Officer recorded ₹15,00,000 paid for Survey 112/A (DEMO). Please confirm or dispute receipt.",
            message_te="సర్వే 112/A కోసం ₹15,00,000 చెల్లించినట్లు అధికారి నమోదు చేశారు. ఆ మొత్తం అందిందో లేదో ధృవీకరించండి.",
            channel="in_app", delivery_status="in_app_ready", is_read=False,
            related_entity_type="compensation", related_entity_id=comp1.id,
        ),
        Notification(
            user_id=citizen1.id, category="gram_sabha",
            title_en="Gram Sabha Scheduled — Jan 10, 2027",
            title_te="గ్రామ సభ సమావేశం — జనవరి 10, 2027",
            message_en="Monthly Gram Sabha at Community Hall at 10:00 AM. Water & drainage budgets on the agenda.",
            message_te="ఉదయం 10:00 గంటలకు కమ్యూనిటీ హాల్‌లో గ్రామ సభ. నీటి మరియు డ్రైనేజీ అంశాలపై చర్చ.",
            channel="sms", delivery_status="queued_demo", is_read=False,
        ),
    ]
    db.add_all(notifs)

    # 13. Pre-seeded Gram Sabha Priority Report
    report_data = generate_gram_sabha_report_data(db, village, "2026-12")
    report_data["executive_summary"] = (
        "Kondapur Gram Panchayat (Demo) recorded 55 citizen grievances, anchored by a critical 35-report drinking-water "
        "cluster in Ward 3 and recurring drainage issues in Ward 5. Two compensation records require citizen verification "
        "or dispute review alongside 6 preserved farmer objections. Human Gram Sabha deliberation is required before budget approval."
    )
    db.add(GramSabhaReport(
        report_code="GSR-2026-12-DEMO",
        village_id=village.id,
        report_month="2026-12",
        generated_by_id=admin.id,
        ai_mode="demo_local",
        report_json=report_data,
        human_reviewed=True,
        reviewer_notes="Initial demo priority brief prepared for Gram Sabha showcase.",
    ))

    # 14. Load verified Andhra Pradesh Gram Panchayats & AP State Schemes
    from app.routers.dataset import load_ap_real_records
    load_ap_real_records(db)

    db.commit()
