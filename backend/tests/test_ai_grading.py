"""AI grading sessions and error-book integration."""

from __future__ import annotations


def _completed_task(client):
    created = client.post(
        "/api/tasks",
        json={
            "title": "完成函数练习",
            "subject": "数学",
            "description": "已知 f(x)=2x+1，求 f(3)。",
            "estimated_minutes": 30,
        },
    )
    assert created.status_code == 201
    task = created.get_json()["data"]
    completed = client.post(f"/api/tasks/{task['id']}/complete", json={})
    assert completed.status_code == 200
    return task


def test_grade_completed_task_creates_session_and_error(client):
    task = _completed_task(client)
    response = client.post(
        "/api/ai-grading/grade",
        json={
            "task_id": task["id"],
            "question": "已知 f(x)=2x+1，求 f(3)。",
            "reference_answer": "f(3)=2×3+1=7。",
            "student_answer": "f(3)=6",
            "max_score": 10,
            "add_to_errors": True,
        },
    )
    assert response.status_code == 201, response.get_json()
    payload = response.get_json()["data"]
    session = payload["session"]
    error = payload["error"]
    assert session["task_id"] == task["id"]
    assert session["subject"] == "数学"
    assert session["score"] <= session["max_score"]
    assert error["source"] == "ai-grading"
    assert error["question"].startswith("已知 f(x)")

    listed = client.get("/api/errors?limit=20")
    assert listed.status_code == 200
    assert any(item["id"] == error["id"] for item in listed.get_json()["data"]["errors"])


def test_grade_without_auto_error_and_manual_link(client):
    response = client.post(
        "/api/ai-grading/grade",
        json={
            "subject": "语文",
            "question": "概括文章主旨。",
            "reference_answer": "表达了作者对故乡的思念。",
            "student_answer": "写了故乡的风景。",
            "max_score": 5,
            "add_to_errors": False,
        },
    )
    assert response.status_code == 201, response.get_json()
    payload = response.get_json()["data"]
    assert payload["error"] is None
    session_id = payload["session"]["id"]
    assert payload["session"]["error_id"] is None

    linked = client.post(f"/api/ai-grading/{session_id}/error")
    assert linked.status_code == 201, linked.get_json()
    error = linked.get_json()["data"]
    assert error["source"] == "ai-grading"

    again = client.post(f"/api/ai-grading/{session_id}/error")
    assert again.status_code == 200
    assert again.get_json()["data"]["id"] == error["id"]


def test_grade_rejects_incomplete_task_and_lists_history(client):
    created = client.post(
        "/api/tasks",
        json={"title": "未完成作业", "subject": "英语", "estimated_minutes": 20},
    )
    task = created.get_json()["data"]
    rejected = client.post(
        "/api/ai-grading/grade",
        json={
            "task_id": task["id"],
            "question": "Question",
            "reference_answer": "Reference",
            "student_answer": "Answer",
        },
    )
    assert rejected.status_code == 400
    assert rejected.get_json()["error"]["code"] == "TASK_NOT_COMPLETED"

    history = client.get("/api/ai-grading/history?limit=20")
    assert history.status_code == 200
    assert "sessions" in history.get_json()["data"]


def test_demo_numeric_answer_gets_credit(client):
    correct = client.post(
        "/api/ai-grading/grade",
        json={
            "subject": "数学",
            "question": "已知 f(x)=2x+1，求 f(3)。",
            "reference_answer": "f(3)=2×3+1=7。",
            "student_answer": "7",
            "max_score": 10,
            "add_to_errors": False,
            "demo": True,
        },
    )
    assert correct.status_code == 201, correct.get_json()
    assert correct.get_json()["data"]["session"]["score"] == 10

    wrong = client.post(
        "/api/ai-grading/grade",
        json={
            "subject": "数学",
            "question": "已知 f(x)=2x+1，求 f(3)。",
            "reference_answer": "f(3)=2×3+1=7。",
            "student_answer": "6",
            "max_score": 10,
            "add_to_errors": False,
            "demo": True,
        },
    )
    assert wrong.status_code == 201, wrong.get_json()
    assert wrong.get_json()["data"]["session"]["score"] == 0
