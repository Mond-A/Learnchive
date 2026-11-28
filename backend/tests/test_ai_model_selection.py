"""Per-user AI model selection and admin-managed provider catalog tests."""

from __future__ import annotations

import json
import sqlite3
import time

import pytest

from backend.services.ai_providers import AIModelCatalog
from backend.services.ai_service import AIService
from backend.utils.exceptions import AIServiceError


def _client_for(app, user_id: int):
    client = app.test_client()
    with client.session_transaction() as session:
        session["authenticated"] = True
        session["auth_at"] = int(time.time())
        session["auth_nonce"] = f"ai-user-{user_id}"
        session["user_id"] = user_id
        session.permanent = True
    return client


def _add_second_user(app) -> None:
    conn = sqlite3.connect(app.config["DATABASE_PATH"])
    try:
        conn.execute(
            """INSERT OR IGNORE INTO users
               (id, username, display_name, created_at, updated_at)
               VALUES (2, 'other-ai', 'Other AI', ?, ?)""",
            ("2025-01-01T00:00:00+00:00", "2025-01-01T00:00:00+00:00"),
        )
        conn.commit()
    finally:
        conn.close()


AI_TEST_CONFIG = {
    "AI_DEMO_MODE": "off",
    "AI_TIMEOUT": 5,
    "AI_TEXT_PROVIDER": "deepseek",
    "AI_TEXT_API_KEY": "deepseek-test-key",
    "AI_TEXT_BASE_URL": "https://api.deepseek.test/v1",
    "AI_TEXT_MODEL": "deepseek-chat",
    "AI_TEXT_MODELS": "deepseek-chat,deepseek-reasoner",
    "AI_VISION_PROVIDER": "qwen",
    "AI_VISION_API_KEY": "qwen-test-key",
    "AI_VISION_BASE_URL": "https://qwen.test/compatible-mode/v1",
    "AI_VISION_MODEL": "qwen-vl-max",
    "AI_VISION_MODELS": "qwen-vl-max",
    "AI_KIMI_API_KEY": "kimi-test-key",
    "AI_KIMI_BASE_URL": "https://api.moonshot.test/v1",
    "AI_KIMI_TEXT_MODELS": "moonshot-v1-8k",
    "AI_KIMI_VISION_MODELS": "",
    "AI_GLM_API_KEY": "glm-test-key",
    "AI_GLM_BASE_URL": "https://open.bigmodel.test/api/paas/v4",
    "AI_GLM_TEXT_MODELS": "glm-4-flash",
    "AI_GLM_VISION_MODELS": "glm-4v-flash",
}


@pytest.fixture()
def ai_app(app_factory):
    return app_factory(**AI_TEST_CONFIG)


def test_catalog_only_exposes_configured_models(ai_app):
    with ai_app.app_context():
        catalog = AIModelCatalog(ai_app.config)
        payload = catalog.public_payload()
        ids = {
            model["id"]
            for provider in payload["providers"]
            for model in provider["models"]
        }
        assert "kimi:moonshot-v1-8k" in ids
        assert "glm:glm-4-flash" in ids
        assert "glm:glm-4v-flash" in ids
        assert "deepseek:deepseek-chat" in ids
        assert all(model["capabilities"] for provider in payload["providers"] for model in provider["models"])


def test_unconfigured_provider_is_not_selectable(app_factory):
    app = app_factory(
        **{
            **AI_TEST_CONFIG,
            "AI_KIMI_API_KEY": "",
            "AI_GLM_API_KEY": "",
        }
    )
    with app.app_context():
        payload = AIModelCatalog(app.config).public_payload()
    ids = {
        model["id"]
        for provider in payload["providers"]
        for model in provider["models"]
    }
    assert not any(model_id.startswith(("kimi:", "glm:")) for model_id in ids)
    assert "deepseek:deepseek-chat" in ids


def test_users_select_independent_models(ai_app):
    _add_second_user(ai_app)
    alice = _client_for(ai_app, 1)
    bob = _client_for(ai_app, 2)

    response = alice.put(
        "/api/settings/ai",
        json={
            "text_model_id": "kimi:moonshot-v1-8k",
            "vision_model_id": "glm:glm-4v-flash",
        },
    )
    assert response.status_code == 200, response.get_json()
    assert response.get_json()["ok"] is True

    alice_settings = alice.get("/api/settings").get_json()["data"]
    bob_settings = bob.get("/api/settings").get_json()["data"]
    assert alice_settings["ai"]["selection"] == {
        "text_model_id": "kimi:moonshot-v1-8k",
        "vision_model_id": "glm:glm-4v-flash",
    }
    assert bob_settings["ai"]["selection"] == {
        "text_model_id": None,
        "vision_model_id": None,
    }

    with ai_app.app_context():
        alice_text = AIService.from_app(1)._capability_config("text")
        alice_vision = AIService.from_app(1)._capability_config("vision")
        bob_text = AIService.from_app(2)._capability_config("text")
    assert alice_text["provider"] == "kimi"
    assert alice_text["model"] == "moonshot-v1-8k"
    assert alice_vision["provider"] == "glm"
    assert alice_vision["model"] == "glm-4v-flash"
    assert bob_text["provider"] == "deepseek"
    assert bob_text["model"] == "deepseek-chat"


def test_two_users_can_use_different_custom_providers(ai_app):
    _add_second_user(ai_app)
    alice = _client_for(ai_app, 1)
    bob = _client_for(ai_app, 2)
    assert alice.put(
        "/api/settings/ai",
        json={"text_model_id": "kimi:moonshot-v1-8k", "vision_model_id": None},
    ).status_code == 200
    assert bob.put(
        "/api/settings/ai",
        json={"text_model_id": "glm:glm-4-flash", "vision_model_id": None},
    ).status_code == 200

    with ai_app.app_context():
        alice_text = AIService.from_app(1)._capability_config("text")
        bob_text = AIService.from_app(2)._capability_config("text")
    assert (alice_text["provider"], alice_text["model"]) == ("kimi", "moonshot-v1-8k")
    assert (bob_text["provider"], bob_text["model"]) == ("glm", "glm-4-flash")


def test_restore_default_uses_existing_global_model(ai_app):
    alice = _client_for(ai_app, 1)
    assert alice.put(
        "/api/settings/ai",
        json={"text_model_id": "glm:glm-4-flash", "vision_model_id": None},
    ).status_code == 200
    assert alice.put(
        "/api/settings/ai",
        json={"text_model_id": None, "vision_model_id": None},
    ).status_code == 200

    with ai_app.app_context():
        text = AIService.from_app(1)._capability_config("text")
        vision = AIService.from_app(1)._capability_config("vision")
    assert text["provider"] == "deepseek"
    assert text["model"] == "deepseek-chat"
    assert vision["provider"] == "qwen"
    assert vision["model"] == "qwen-vl-max"


def test_unavailable_or_wrong_capability_is_rejected(ai_app):
    alice = _client_for(ai_app, 1)
    response = alice.put(
        "/api/settings/ai",
        json={"text_model_id": "glm:glm-4v-flash", "vision_model_id": None},
    )
    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "AI_MODEL_UNAVAILABLE"

    response = alice.put(
        "/api/settings/ai",
        json={"text_model_id": "kimi:not-configured", "vision_model_id": None},
    )
    assert response.status_code == 400


def test_user_id_in_body_cannot_target_another_user(ai_app):
    _add_second_user(ai_app)
    alice = _client_for(ai_app, 1)
    bob = _client_for(ai_app, 2)
    response = alice.put(
        "/api/settings/ai",
        json={
            "user_id": 2,
            "text_model_id": "kimi:moonshot-v1-8k",
            "vision_model_id": None,
        },
    )
    assert response.status_code == 200
    assert bob.get("/api/settings").get_json()["data"]["ai"]["selection"]["text_model_id"] is None


def test_settings_and_errors_do_not_expose_api_keys(ai_app):
    alice = _client_for(ai_app, 1)
    settings = alice.get("/api/settings").get_json()
    serialized = json.dumps(settings, ensure_ascii=False)
    for secret in (
        "deepseek-test-key",
        "qwen-test-key",
        "kimi-test-key",
        "glm-test-key",
    ):
        assert secret not in serialized


class _FakeResponse:
    def __init__(self, content: str, model: str, status_code: int = 200):
        self.status_code = status_code
        self._content = content
        self._model = model

    def json(self):
        return {
            "model": self._model,
            "choices": [{"message": {"content": self._content}}],
            "usage": {},
        }


class _FakeSession:
    def __init__(self, content: str = '{"ok": true}', status_code: int = 200):
        self.calls = []
        self._content = content
        self._status_code = status_code

    def post(self, url, *, headers, json, timeout):
        self.calls.append({"url": url, "headers": headers, "json": json, "timeout": timeout})
        return _FakeResponse(self._content, json["model"], self._status_code)


def test_kimi_glm_request_uses_admin_url_model_and_key(ai_app):
    alice = _client_for(ai_app, 1)
    assert alice.put(
        "/api/settings/ai",
        json={
            "text_model_id": "kimi:moonshot-v1-8k",
            "vision_model_id": "glm:glm-4v-flash",
        },
    ).status_code == 200

    session = _FakeSession()
    with ai_app.app_context():
        service = AIService(ai_app.config, http_session=session, user_id=1)
        result, _usage, info = service.complete_json(
            capability="text",
            system_prompt="Return JSON.",
            user_prompt="Return JSON.",
            validator=lambda value: value,
            temperature=0,
            max_tokens=20,
        )
        assert result == {"ok": True}
        assert info["provider"] == "kimi"

        vision_result, _vision_usage, vision_info = service.complete_json(
            capability="vision",
            system_prompt="Return JSON.",
            user_prompt="Return JSON.",
            images=["data:image/png;base64,AAAA"],
            validator=lambda value: value,
            temperature=0,
            max_tokens=20,
        )
        assert vision_result == {"ok": True}
        assert vision_info["provider"] == "glm"

    assert session.calls[0]["url"] == "https://api.moonshot.test/v1/chat/completions"
    assert session.calls[0]["json"]["model"] == "moonshot-v1-8k"
    assert session.calls[0]["headers"]["Authorization"] == "Bearer kimi-test-key"
    assert session.calls[1]["url"] == "https://open.bigmodel.test/api/paas/v4/chat/completions"
    assert session.calls[1]["json"]["model"] == "glm-4v-flash"
    assert session.calls[1]["headers"]["Authorization"] == "Bearer glm-test-key"


def test_unknown_model_at_runtime_is_not_silently_fallback(ai_app):
    _add_second_user(ai_app)
    conn = sqlite3.connect(ai_app.config["DATABASE_PATH"])
    try:
        conn.execute(
            """INSERT INTO user_ai_settings
               (user_id, text_model_id, vision_model_id, updated_at)
               VALUES (2, 'kimi:removed-model', NULL, ?)""",
            ("2025-01-01T00:00:00+00:00",),
        )
        conn.commit()
    finally:
        conn.close()

    with ai_app.app_context():
        service = AIService.from_app(2)
        with pytest.raises(AIServiceError) as exc_info:
            service._capability_config("text")
        assert exc_info.value.code == "AI_MODEL_UNAVAILABLE"


def test_user_ai_settings_table_has_expected_shape(ai_app):
    conn = sqlite3.connect(ai_app.config["DATABASE_PATH"])
    try:
        columns = conn.execute("PRAGMA table_info(user_ai_settings)").fetchall()
        foreign_keys = conn.execute("PRAGMA foreign_key_list(user_ai_settings)").fetchall()
    finally:
        conn.close()
    assert [row[1] for row in columns] == [
        "user_id",
        "text_model_id",
        "vision_model_id",
        "updated_at",
    ]
    assert any(row[2] == "users" and row[3] == "user_id" for row in foreign_keys)


def test_ai_route_constructs_features_for_current_user(ai_app, monkeypatch):
    from backend.routes import ai as ai_routes

    captured = {}

    class FakeFeatures:
        def __init__(self, user_id=None):
            captured["user_id"] = user_id

        def polish(self, **_kwargs):
            return {"improved": "ok"}, {"mode": "demo"}

    monkeypatch.setattr(ai_routes, "AIFeatures", FakeFeatures)
    alice = _client_for(ai_app, 1)
    response = alice.post("/api/ai/express/polish", json={"text": "hello"})
    assert response.status_code == 200
    assert captured["user_id"] == 1


def test_test_endpoint_uses_current_user_service(ai_app, monkeypatch):
    alice = _client_for(ai_app, 1)
    captured = {}

    def fake_probe(self, capability):
        captured["user_id"] = self.user_id
        captured["capability"] = capability
        return {
            "capability": capability,
            "provider": "deepseek",
            "configured_model": "deepseek-chat",
            "response_model": "deepseek-chat",
            "usage": {},
            "result": {"pong": True},
        }

    monkeypatch.setattr(AIService, "probe", fake_probe)
    response = alice.post("/api/settings/ai/test", json={"capability": "text"})
    assert response.status_code == 200
    assert captured == {"user_id": 1, "capability": "text"}
    assert response.get_json()["data"]["ok"] is True


def test_probe_vision_sends_text_only_request_without_image(ai_app):
    session = _FakeSession('{"pong": true}')
    with ai_app.app_context():
        service = AIService(
            ai_app.config,
            http_session=session,
            user_id=1,
            request_timeout=15,
            max_retries=0,
        )
        result = service.probe("vision")
    assert result["result"] == {"pong": True}
    assert result["provider"] == "qwen"
    assert session.calls
    assert session.calls[0]["timeout"] == 15
    assert session.calls[0]["json"]["messages"][1]["content"][0]["type"] == "text"


def test_test_endpoint_vision_calls_probe(ai_app, monkeypatch):
    alice = _client_for(ai_app, 1)
    captured = {}

    def fake_probe(self, capability):
        captured["capability"] = capability
        return {
            "capability": capability,
            "provider": "qwen",
            "configured_model": "qwen-vl-max",
            "response_model": "qwen-vl-max",
            "usage": {},
            "result": {"pong": True},
        }

    monkeypatch.setattr(AIService, "probe", fake_probe)
    response = alice.post("/api/settings/ai/test", json={"capability": "vision"})
    assert response.status_code == 200
    assert captured["capability"] == "vision"


def test_test_endpoint_rejects_unknown_vision_model(ai_app):
    alice = _client_for(ai_app, 1)
    response = alice.post(
        "/api/settings/ai/test",
        json={"capability": "vision", "model_id": "qwen:not-configured"},
    )
    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "AI_MODEL_UNAVAILABLE"


def test_test_endpoint_vision_without_key_is_clear(app_factory):
    app = app_factory(
        **{
            **AI_TEST_CONFIG,
            "AI_VISION_API_KEY": "",
        }
    )
    client = _client_for(app, 1)
    response = client.post("/api/settings/ai/test", json={"capability": "vision"})
    assert response.status_code == 503
    assert response.get_json()["error"]["code"] == "AI_NOT_CONFIGURED"


def test_test_endpoint_probe_failure_is_returned(ai_app, monkeypatch):
    alice = _client_for(ai_app, 1)

    def fail_probe(self, capability):
        raise AIServiceError(
            "upstream unavailable",
            code="AI_UPSTREAM_ERROR",
            status_code=502,
        )

    monkeypatch.setattr(AIService, "probe", fail_probe)
    response = alice.post("/api/settings/ai/test", json={"capability": "vision"})
    assert response.status_code == 502
    assert response.get_json()["error"]["code"] == "AI_UPSTREAM_ERROR"


def test_probe_uses_short_timeout_and_no_retry(ai_app):
    session = _FakeSession(status_code=500)
    with ai_app.app_context():
        service = AIService(
            ai_app.config,
            http_session=session,
            user_id=1,
            request_timeout=15,
            max_retries=0,
        )
        with pytest.raises(AIServiceError):
            service.probe("text")
    assert len(session.calls) == 1
    assert session.calls[0]["timeout"] == 15


def test_default_model_is_added_to_catalog_when_list_omits_it(app_factory):
    app = app_factory(
        **{
            **AI_TEST_CONFIG,
            "AI_TEXT_MODEL": "deepseek-default-only",
            "AI_TEXT_MODELS": "deepseek-other",
        }
    )
    with app.app_context():
        payload = AIModelCatalog(app.config).public_payload()
    text_ids = {
        model["id"]
        for provider in payload["providers"]
        for model in provider["models"]
        if "text" in model["capabilities"]
    }
    assert "deepseek:deepseek-default-only" in text_ids
    assert "deepseek:deepseek-other" in text_ids


def test_admin_default_change_applies_to_users_without_selection(app_factory):
    first = app_factory(
        **{
            **AI_TEST_CONFIG,
            "AI_TEXT_MODEL": "deepseek-chat",
            "AI_TEXT_MODELS": "deepseek-chat",
        }
    )
    second = app_factory(
        **{
            **AI_TEST_CONFIG,
            "AI_TEXT_MODEL": "deepseek-new-default",
            "AI_TEXT_MODELS": "deepseek-new-default",
        }
    )
    with first.app_context():
        assert AIService.from_app(1)._capability_config("text")["model"] == "deepseek-chat"
    with second.app_context():
        assert (
            AIService.from_app(1)._capability_config("text")["model"]
            == "deepseek-new-default"
        )


def test_model_down_settings_can_recover(ai_app):
    _add_second_user(ai_app)
    conn = sqlite3.connect(ai_app.config["DATABASE_PATH"])
    try:
        conn.execute(
            """INSERT INTO user_ai_settings
               (user_id, text_model_id, vision_model_id, updated_at)
               VALUES (1, 'kimi:removed-model', NULL, ?)""",
            ("2025-01-01T00:00:00+00:00",),
        )
        conn.commit()
    finally:
        conn.close()
    alice = _client_for(ai_app, 1)
    settings = alice.get("/api/settings").get_json()["data"]
    assert settings["ai"]["selection"]["text_model_id"] == "kimi:removed-model"
    assert settings["ai"]["text"]["selection_error"]["code"] == "AI_MODEL_UNAVAILABLE"

    recovered = alice.put(
        "/api/settings/ai",
        json={"text_model_id": None, "vision_model_id": None},
    )
    assert recovered.status_code == 200
    restored = alice.get("/api/settings").get_json()["data"]
    assert restored["ai"]["selection"]["text_model_id"] is None


def test_test_endpoint_can_test_unsaved_model_without_writing(ai_app, monkeypatch):
    alice = _client_for(ai_app, 1)
    captured = {}

    def fake_probe(self, capability):
        captured["user_id"] = self.user_id
        captured["model"] = self._capability_config(capability)["model"]
        return {
            "capability": capability,
            "provider": "glm",
            "configured_model": captured["model"],
            "response_model": captured["model"],
            "usage": {},
            "result": {"pong": True},
        }

    monkeypatch.setattr(AIService, "probe", fake_probe)
    response = alice.post(
        "/api/settings/ai/test",
        json={"capability": "text", "model_id": "glm:glm-4-flash"},
    )
    assert response.status_code == 200
    assert captured["user_id"] is None
    assert captured["model"] == "glm-4-flash"
    assert alice.get("/api/settings").get_json()["data"]["ai"]["selection"]["text_model_id"] is None


class _ErrorResponse:
    status_code = 401

    def json(self):
        return {"error": {"message": "invalid key kimi-test-key"}}


class _ErrorSession:
    def post(self, *_args, **_kwargs):
        return _ErrorResponse()


def test_upstream_error_and_logs_do_not_echo_api_key(ai_app, caplog):
    alice = _client_for(ai_app, 1)
    assert alice.put(
        "/api/settings/ai",
        json={"text_model_id": "kimi:moonshot-v1-8k", "vision_model_id": None},
    ).status_code == 200

    with ai_app.app_context():
        service = AIService(
            ai_app.config,
            http_session=_ErrorSession(),
            user_id=1,
            request_timeout=15,
            max_retries=0,
        )
        with caplog.at_level("INFO"):
            with pytest.raises(AIServiceError) as exc_info:
                service.complete_json(
                    capability="text",
                    system_prompt="Return JSON.",
                    user_prompt="Return JSON.",
                    validator=lambda value: value,
                    max_tokens=20,
                )
    assert "kimi-test-key" not in str(exc_info.value)
    assert "kimi-test-key" not in caplog.text
