"""Admin-managed AI provider/model catalog.

Only the server reads API keys and base URLs. Users select a stable
``provider:model`` identifier; this module resolves it to the actual
OpenAI-compatible request parameters.
"""

from __future__ import annotations

from dataclasses import dataclass

PROVIDER_LABELS = {
    "deepseek": "DeepSeek",
    "qwen": "Qwen",
    "kimi": "Kimi / Moonshot",
    "glm": "GLM / 智谱",
}


@dataclass(frozen=True)
class AIModel:
    id: str
    provider: str
    model: str
    capability: str
    base_url: str
    api_key: str
    label: str


def _split_models(raw: str, fallback: str) -> list[str]:
    values = [part.strip() for part in str(raw or "").split(",") if part.strip()]
    if not values and fallback:
        values = [fallback]
    return values


class AIModelCatalog:
    def __init__(self, config):
        self.config = config
        self._models: list[AIModel] = []
        self._add_capability(
            provider=self._clean(config.get("AI_TEXT_PROVIDER", "deepseek")) or "deepseek",
            capability="text",
            base_url=self._clean(config.get("AI_TEXT_BASE_URL", "")),
            api_key=self._clean(config.get("AI_TEXT_API_KEY", "")),
            models=_split_models(
                config.get("AI_TEXT_MODELS", ""),
                self._clean(config.get("AI_TEXT_MODEL", "")),
            ),
            default_model=self._clean(config.get("AI_TEXT_MODEL", "")),
        )
        self._add_capability(
            provider=self._clean(config.get("AI_VISION_PROVIDER", "qwen")) or "qwen",
            capability="vision",
            base_url=self._clean(config.get("AI_VISION_BASE_URL", "")),
            api_key=self._clean(config.get("AI_VISION_API_KEY", "")),
            models=_split_models(
                config.get("AI_VISION_MODELS", ""),
                self._clean(config.get("AI_VISION_MODEL", "")),
            ),
            default_model=self._clean(config.get("AI_VISION_MODEL", "")),
        )
        self._add_provider(
            provider="kimi",
            text_models=config.get("AI_KIMI_TEXT_MODELS", ""),
            vision_models=config.get("AI_KIMI_VISION_MODELS", ""),
            base_url=self._clean(config.get("AI_KIMI_BASE_URL", "")),
            api_key=self._clean(config.get("AI_KIMI_API_KEY", "")),
        )
        self._add_provider(
            provider="glm",
            text_models=config.get("AI_GLM_TEXT_MODELS", ""),
            vision_models=config.get("AI_GLM_VISION_MODELS", ""),
            base_url=self._clean(config.get("AI_GLM_BASE_URL", "")),
            api_key=self._clean(config.get("AI_GLM_API_KEY", "")),
        )

    @staticmethod
    def _clean(value) -> str:
        return str(value or "").strip().rstrip("/")

    def _add_provider(
        self,
        *,
        provider: str,
        text_models: str,
        vision_models: str,
        base_url: str,
        api_key: str,
    ) -> None:
        for capability, raw_models in (
            ("text", text_models),
            ("vision", vision_models),
        ):
            self._add_capability(
                provider=provider,
                capability=capability,
                base_url=base_url,
                api_key=api_key,
                models=_split_models(raw_models, ""),
            )

    def _add_capability(
        self,
        *,
        provider: str,
        capability: str,
        base_url: str,
        api_key: str,
        models: list[str],
        default_model: str = "",
    ) -> None:
        if not api_key or not base_url:
            return
        models = list(models)
        if default_model and default_model not in models:
            models.insert(0, default_model)
        if not models:
            return
        existing = {(item.id, item.capability) for item in self._models}
        for model in models:
            model_id = f"{provider}:{model}"
            if (model_id, capability) in existing:
                continue
            self._models.append(
                AIModel(
                    id=model_id,
                    provider=provider,
                    model=model,
                    capability=capability,
                    base_url=base_url.rstrip("/"),
                    api_key=api_key,
                    label=PROVIDER_LABELS.get(provider, provider),
                )
            )
            existing.add((model_id, capability))

    def resolve(self, model_id: str, capability: str) -> AIModel | None:
        if not isinstance(model_id, str) or ":" not in model_id:
            return None
        for item in self._models:
            if item.id == model_id and item.capability == capability:
                return item
        return None

    def selectable(self, capability: str) -> list[AIModel]:
        return [item for item in self._models if item.capability == capability]

    def default_info(self) -> dict:
        text_provider = self._clean(self.config.get("AI_TEXT_PROVIDER", "deepseek")) or "deepseek"
        vision_provider = self._clean(self.config.get("AI_VISION_PROVIDER", "qwen")) or "qwen"
        return {
            "text": {
                "provider": text_provider,
                "model": self._clean(self.config.get("AI_TEXT_MODEL", "")),
                "model_id": f"{text_provider}:{self._clean(self.config.get('AI_TEXT_MODEL', ''))}",
            },
            "vision": {
                "provider": vision_provider,
                "model": self._clean(self.config.get("AI_VISION_MODEL", "")),
                "model_id": f"{vision_provider}:{self._clean(self.config.get('AI_VISION_MODEL', ''))}",
            },
        }

    def public_payload(self) -> dict:
        grouped: dict[str, dict] = {}
        for item in self._models:
            provider = grouped.setdefault(
                item.provider,
                {
                    "id": item.provider,
                    "label": item.label,
                    "models": {},
                },
            )
            model_entry = provider["models"].setdefault(
                item.id,
                {
                    "id": item.id,
                    "label": item.model,
                    "model": item.model,
                    "capabilities": [],
                },
            )
            if item.capability not in model_entry["capabilities"]:
                model_entry["capabilities"].append(item.capability)
        providers = []
        for provider in grouped.values():
            provider["models"] = list(provider["models"].values())
            providers.append(provider)
        providers.sort(key=lambda item: item["label"])
        return {
            "providers": providers,
            "default": self.default_info(),
        }
