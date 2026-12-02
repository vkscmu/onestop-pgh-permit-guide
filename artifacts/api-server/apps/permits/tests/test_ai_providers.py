import pytest

from apps.permits.services import ai


@pytest.fixture(autouse=True)
def _clean(monkeypatch, settings):
    ai.client.cache_clear()
    for var in ("OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY",
                "OPENROUTER_API_KEY", "AI_API_KEY", "AI_BASE_URL", "OPENAI_BASE_URL",
                "AI_INTEGRATIONS_OPENAI_BASE_URL", "AI_INTEGRATIONS_OPENAI_API_KEY"):
        monkeypatch.delenv(var, raising=False)
    settings.AI_MODEL = ""
    settings.OPENAI_MODEL = ""
    yield
    ai.client.cache_clear()


@pytest.mark.parametrize("name,key,host,model", [
    ("anthropic", "ANTHROPIC_API_KEY", "api.anthropic.com", "claude-sonnet-4-5"),
    ("gemini", "GEMINI_API_KEY", "generativelanguage.googleapis.com", "gemini-2.5-flash"),
    ("openrouter", "OPENROUTER_API_KEY", "openrouter.ai", "openai/gpt-5-mini"),
])
def test_provider_uses_its_endpoint_key_and_model(monkeypatch, settings, name, key, host, model):
    settings.AI_PROVIDER = name
    monkeypatch.setenv(key, "k")
    assert host in str(ai.client().base_url)
    assert ai.model_name() == model


def test_model_override_and_legacy_openai_model(settings):
    settings.AI_PROVIDER = "openai"
    settings.OPENAI_MODEL = "legacy"
    assert ai.model_name() == "legacy"
    settings.AI_MODEL = "explicit"
    assert ai.model_name() == "explicit"


def test_missing_key_or_unknown_provider_is_unavailable(settings):
    settings.AI_PROVIDER = "anthropic"
    with pytest.raises(ai.AIUnavailable):
        ai.client()
    settings.AI_PROVIDER = "nope"
    with pytest.raises(ai.AIUnavailable):
        ai.client()


def test_custom_needs_base_url(monkeypatch, settings):
    settings.AI_PROVIDER = "custom"
    with pytest.raises(ai.AIUnavailable):
        ai.client()
    monkeypatch.setenv("AI_BASE_URL", "http://localhost:11434/v1")
    assert "11434" in str(ai.client().base_url)


def test_replit_proxy_only_for_openai(monkeypatch, settings):
    monkeypatch.setenv("AI_INTEGRATIONS_OPENAI_BASE_URL", "http://proxy.local/v1")
    monkeypatch.setenv("AI_INTEGRATIONS_OPENAI_API_KEY", "k")
    settings.AI_PROVIDER = "openai"
    assert "proxy.local" in str(ai.client().base_url)
    ai.client.cache_clear()
    settings.AI_PROVIDER = "gemini"
    with pytest.raises(ai.AIUnavailable):
        ai.client()


def test_json_wrapped_in_code_fence_is_parsed(monkeypatch):
    monkeypatch.setattr(ai, "complete", lambda *a, **k: '```json\n{"a": 1}\n```')
    assert ai.complete_json([], max_tokens=10) == {"a": 1}
