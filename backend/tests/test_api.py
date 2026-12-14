import io
import json
import fitz
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_sample_document():
    res = client.get("/api/documents/sample")
    assert res.status_code == 200
    data = res.json()
    assert data["metadata"]["source_type"] == "sample"
    assert len(data["chapters"]) >= 2
    assert data["metadata"]["word_count"] > 50


def test_ingest_text_and_cleaning():
    payload = {
        "title": "Test Note",
        "text": '# Heading One\n\n"Hello there!" she said.\n\n- Bullet one\n- Bullet two',
        "format": "md",
    }
    res = client.post("/api/documents/text", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["metadata"]["title"] == "Test Note"
    blocks = data["chapters"][0]["blocks"]
    assert blocks[0]["type"] == "heading"
    assert blocks[1]["sentences"][0]["is_dialogue"] is True
    assert blocks[2]["type"] == "bullet"


def test_voice_catalog_and_preview():
    res = client.get("/api/tts/voices")
    assert res.status_code == 200
    voices = res.json()
    ages = {v["age_group"] for v in voices}
    assert {"Child", "Young Adult", "Adult", "Senior"}.issubset(ages)

    prev = client.post("/api/tts/preview", json={"voice_id": "ana-young-girl"})
    assert prev.status_code == 200
    assert len(prev.content) > 100


def test_pdf_cross_page_hyphen_merge_and_sse_stream():
    pdf = fitz.open()
    p1 = pdf.new_page()
    p1.insert_text((72, 72), "HEADER\n\nThe neural archi-\n\nPage 1")
    p2 = pdf.new_page()
    p2.insert_text((72, 72), "HEADER\n\ntecture works seamlessly.\n\nPage 2")

    res = client.post(
        "/api/documents/upload-stream",
        files={"file": ("split.pdf", pdf.tobytes(), "application/pdf")},
    )
    assert res.status_code == 200
    assert "progress" in res.text
    assert "complete" in res.text
    assert "architecture" in res.text


def test_ai_assist_and_qa():
    res = client.post(
        "/api/ai/assist",
        json={
            "action": "qa",
            "text": "Tactile Reader uses Warm Amber #D97706 for active word highlighting and supports 10 ambient soundscapes.",
            "question": "What color is used for active word highlighting?",
        },
    )
    assert res.status_code == 200
    assert "D97706" in res.json()["result"] or "Amber" in res.json()["result"]


def test_tts_stream_scenarios_and_smart_skip():
    res = client.post(
        "/api/tts/stream",
        json={
            "text": 'See [12] at https://example.com. "Are you ready?" asked Timmy.',
            "persona": "storytelling",
            "sub_scenario": "kids_bedtime",
            "speed": 1.0,
            "smart_skip": {"skip_citations": True, "skip_urls": True, "skip_tables": False},
        },
    )
    assert res.status_code == 200
    lines = [json.loads(l) for l in res.text.strip().splitlines() if l.strip()]
    speakers = [l.get("speaker") for l in lines if l.get("type") in ("audio", "fallback_webspeech")]
    assert "child_girl" in speakers


def test_import_phonetics_pdf_and_csv():
    pdf = fitz.open()
    page = pdf.new_page()
    page.insert_text((72, 72), "Word -> Pronunciation\nHermes -> Her-meez\nFastAPI (Fast A P I)\nSQLite: Sequel Light")

    res = client.post(
        "/api/tts/import-phonetics",
        files={"file": ("glossary.pdf", pdf.tobytes(), "application/pdf")},
    )
    assert res.status_code == 200
    rules = res.json()
    patterns = {r["pattern"]: r["replacement"] for r in rules}
    assert patterns["Hermes"] == "Her-meez"
    assert patterns["FastAPI"] == "Fast A P I"
    assert patterns["SQLite"] == "Sequel Light"

    csv_bytes = b"Term,Pronunciation\nNGINX,Engine X\n"
    res_csv = client.post(
        "/api/tts/import-phonetics",
        files={"file": ("terms.csv", csv_bytes, "text/csv")},
    )
    assert res_csv.status_code == 200
    assert res_csv.json()[0]["pattern"] == "NGINX"
    assert res_csv.json()[0]["replacement"] == "Engine X"


def test_v2_nlp_cast_translate_podcast_oral_exam_and_clone():
    # 1. Semantic Multi-Voice Auto-Casting
    cast = client.post(
        "/api/nlp/cast-dialogue",
        json={"text": 'Once upon a time. "Where is my teddy?" asked Leo. *He wondered quietly.*', "sub_scenario": "kids_bedtime"},
    )
    assert cast.status_code == 200
    tags = [s["tag"] for s in cast.json()["segments"]]
    assert "Narrator" in tags and "Child Dialogue" in tags and "Inner Monologue" in tags

    # 2. Languages (50+) & Translate
    langs = client.get("/api/languages")
    assert langs.status_code == 200 and langs.json()["count"] >= 50
    tr = client.post("/api/translate", json={"text": "Hello world", "source_lang": "en", "target_lang": "es"})
    assert tr.status_code == 200 and "localized_voice_id" in tr.json()

    # 3. Podcast & Oral Exam & Voice QA
    pod = client.post("/api/ai/podcast", json={"text": "Working memory holds seven items. Chunking improves recall."})
    assert pod.status_code == 200 and len(pod.json()["script"]) >= 2

    exam = client.post(
        "/api/ai/oral-exam",
        json={"passage": "Working memory holds seven items.", "user_answer": "Working memory holds seven items"},
    )
    assert exam.status_code == 200 and exam.json()["feedback"]

    qa = client.post("/api/ai/qa", json={"passage": "Miller's law states seven items.", "question": "What does Miller's law state?"})
    assert qa.status_code == 200 and "seven" in qa.json()["result"].lower()

    # 4. Custom Voice Clone
    cl = client.post(
        "/api/tts/clone-voice",
        data={"name": "Mom Voice", "gender": "Female", "age_group": "Adult", "style": "Warm"},
        files={"sample": ("sample.webm", b"fake-audio-bytes", "audio/webm")},
    )
    assert cl.status_code == 200 and cl.json()["is_custom_clone"] is True
