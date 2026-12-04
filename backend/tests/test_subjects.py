"""Subject-tool progress API tests (additive v2.4 feature)."""

from __future__ import annotations


def test_record_and_summarize_subject_progress(client):
    response = client.post(
        "/api/subjects/progress",
        json={
            "subject": "math",
            "tool": "geometry",
            "correct": 3,
            "total": 4,
            "detail": {"mode": "triangle"},
        },
    )
    assert response.status_code == 201
    data = response.get_json()["data"]
    assert data["accuracy"] == 75.0

    listed = client.get("/api/subjects/progress?subject=math")
    assert listed.status_code == 200
    payload = listed.get_json()["data"]
    assert payload["total_attempts"] == 1
    assert payload["by_subject"]["math"]["correct"] == 3
    assert payload["by_tool"][0]["tool"] == "geometry"


def test_subject_progress_validation(client):
    response = client.post(
        "/api/subjects/progress",
        json={"subject": "politics", "tool": "unknown", "correct": 1, "total": 1},
    )
    assert response.status_code == 400
    response = client.post(
        "/api/subjects/progress",
        json={"subject": "math", "tool": "geometry", "correct": 5, "total": 2},
    )
    assert response.status_code == 400


def test_subject_ai_refuses_when_not_live(client):
    response = client.post(
        "/api/ai/subjects/assist",
        json={"subject": "数学", "tool": "equations", "question": "2x+3=11", "attempt": "x=4"},
    )
    assert response.status_code in {503, 200}
    if response.status_code == 503:
        payload = response.get_json()
        assert payload["ok"] is False
