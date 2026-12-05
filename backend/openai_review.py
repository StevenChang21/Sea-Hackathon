"""OpenAI Responses adapter for the shared daily review proposal interface."""

import json

from openai import OpenAI


class OpenAIReviewModel:
    def __init__(self, model: str, *, client: OpenAI | None = None):
        self.model = model
        self.client = client if client is not None else OpenAI()

    def __call__(self, prompt: str, context: dict) -> dict:
        response = self.client.responses.create(
            model=self.model,
            instructions=prompt,
            input=json.dumps(context, allow_nan=False),
            text={"format": {"type": "json_object"}},
            store=False,
        )
        if response.status != "completed" or not response.output_text:
            raise ValueError("The review model did not return a completed JSON proposal.")
        proposal = json.loads(response.output_text)
        if not isinstance(proposal, dict):
            raise ValueError("The review model must return a JSON object.")
        return proposal
